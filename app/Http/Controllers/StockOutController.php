<?php

namespace App\Http\Controllers;

use App\Http\Requests\Stock\StoreStockOutRequest;
use App\Http\Requests\Stock\UpdateStockOutRequest;
use App\Models\Batch;
use App\Models\Product;
use App\Models\StockLevel;
use App\Models\StockOut;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\StockOutService;
use App\Support\FlashToast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StockOutController extends Controller
{
    public function __construct(private readonly StockOutService $stockOutService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockOut::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $reason = $request->query('reason');
        $warehouseId = $request->query('warehouse');

        $entries = StockOut::query()
            ->with(['warehouse:id,name', 'branch:id,name', 'creator:id,name'])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_outs.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('stock_outs.stock_out_no', 'like', "%{$search}%")
                    ->orWhere('stock_outs.reference_number', 'like', "%{$search}%")
                    ->orWhere('stock_outs.notes', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['draft', 'confirmed', 'cancelled'], true), fn ($query) => $query->where('stock_outs.status', $status))
            ->when(in_array($reason, StockOutService::REASONS, true), fn ($query) => $query->where('stock_outs.reason_type', $reason))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('stock_outs.warehouse_id', (int) $warehouseId))
            ->orderByDesc('stock_outs.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('inventory/stock-out/index', [
            'entries' => $entries,
            'filters' => ['search' => $search, 'status' => $status, 'reason' => $reason, 'warehouse' => $warehouseId],
            'warehouseOptions' => $this->warehouseOptions($user),
            'reasons' => StockOutService::REASONS,
            'canCreate' => $user->can('create', StockOut::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', StockOut::class);

        return Inertia::render('inventory/stock-out/create', [
            'warehouseOptions' => $this->warehouseOptions($request->user()),
            'productOptions' => $this->productOptions($request->user()),
            'reasons' => StockOutService::REASONS,
        ]);
    }

    /** Company-scoped product lookup by name, SKU or barcode. */
    public function productSearch(Request $request): JsonResponse
    {
        Gate::authorize('create', StockOut::class);

        $user = $request->user();
        $search = trim((string) $request->query('q', ''));

        abort_unless(mb_strlen($search) >= 2, 422, 'Type at least 2 characters to search.');

        $warehouseId = $request->query('warehouse_id');

        $products = Product::query()
            ->with(['unit:id,name,short_code', 'barcodes:product_id,code'])
            ->when($user->company_id !== null, fn ($query) => $query->where('products.company_id', $user->company_id))
            ->where('products.is_active', true)
            ->where(function ($query) use ($search): void {
                $query->where('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%")
                    ->orWhereHas('barcodes', fn ($barcodes) => $barcodes->where('code', 'like', "%{$search}%"));
            })
            ->orderBy('products.name')
            ->limit(20)
            ->get(['products.id', 'products.name', 'products.code', 'products.sku', 'products.unit_id', 'products.cost_price', 'products.track_batch', 'products.has_expiry'])
            ->map(fn (Product $product) => [
                'id' => $product->id,
                'name' => $product->name,
                'code' => $product->code,
                'sku' => $product->sku,
                'unit' => $product->unit?->name,
                'unit_id' => $product->unit_id,
                'track_batch' => (bool) $product->track_batch,
                'has_expiry' => (bool) $product->has_expiry,
                'barcodes' => $product->barcodes->pluck('code')->all(),
                'available' => is_numeric($warehouseId) ? $this->availableForProduct($user, (int) $product->id, (int) $warehouseId) : null,
            ])
            ->all();

        return response()->json(['data' => $products]);
    }

    /** FEFO-ordered batch options for one product in one warehouse. */
    public function batchOptions(Request $request): JsonResponse
    {
        Gate::authorize('create', StockOut::class);

        $user = $request->user();
        $productId = (int) $request->query('product_id', 0);
        $warehouseId = (int) $request->query('warehouse_id', 0);

        abort_unless($productId > 0 && $warehouseId > 0, 422, 'A product and warehouse are required.');

        $warehouse = Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereKey($warehouseId)
            ->first();

        abort_unless($warehouse !== null, 404);

        $product = Product::query()
            ->where('company_id', $warehouse->company_id)
            ->whereKey($productId)
            ->first();

        abort_unless($product !== null, 404);

        $batches = Batch::query()
            ->where('company_id', $warehouse->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->where('remaining_qty', '>', 0)
            ->whereNotIn('status', ['expired', 'written_off'])
            ->where('qc_status', '!=', 'failed')
            ->orderByRaw('expiry_date IS NULL, expiry_date ASC')
            ->orderBy('remaining_qty', 'desc')
            ->limit(50)
            ->get(['id', 'batch_no', 'expiry_date', 'remaining_qty', 'unit_cost', 'status'])
            ->map(fn (Batch $batch) => [
                'id' => $batch->id,
                'batch_no' => $batch->batch_no,
                'expiry_date' => $batch->expiry_date?->toDateString(),
                'remaining_qty' => $batch->remaining_qty,
                'available' => $this->availableForBatch($warehouse, $product->id, $batch->id, (string) ($batch->remaining_qty ?? 0)),
                'unit_cost' => $batch->unit_cost,
            ])
            ->all();

        return response()->json([
            'data' => $batches,
            'available' => $this->availableForProduct($user, $product->id, $warehouse->id),
        ]);
    }

    /** Live available quantity for a product (optionally one batch) in a warehouse. */
    public function stockLookup(Request $request): JsonResponse
    {
        Gate::authorize('create', StockOut::class);

        $user = $request->user();
        $productId = (int) $request->query('product_id', 0);
        $warehouseId = (int) $request->query('warehouse_id', 0);
        $batchId = $request->query('batch_id');

        abort_unless($productId > 0 && $warehouseId > 0, 422, 'A product and warehouse are required.');

        $warehouse = Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereKey($warehouseId)
            ->first();

        abort_unless($warehouse !== null, 404);

        $product = Product::query()
            ->where('company_id', $warehouse->company_id)
            ->whereKey($productId)
            ->first();

        abort_unless($product !== null, 404);

        if ($batchId !== null && $batchId !== '') {
            $batch = Batch::query()
                ->where('company_id', $warehouse->company_id)
                ->whereKey((int) $batchId)
                ->first();

            abort_unless($batch !== null, 404);

            return response()->json([
                'available' => $this->availableForBatch($warehouse, $product->id, $batch->id, (string) ($batch->remaining_qty ?? 0)),
                'unit_cost' => $this->levelCost($warehouse, $product->id, $batch->id, (string) ($batch->unit_cost ?? $product->cost_price ?? 0)),
            ]);
        }

        return response()->json([
            'available' => $this->availableForProduct($user, $product->id, $warehouse->id),
            'unit_cost' => $this->levelCost($warehouse, $product->id, null, (string) ($product->cost_price ?? 0)),
        ]);
    }

    public function store(StoreStockOutRequest $request): RedirectResponse
    {
        $stockOut = $this->stockOutService->create($request->user(), $request->validated());
        FlashToast::success('Stock out drafted successfully.');

        return to_route('inventory.stock-out.show', $stockOut);
    }

    public function show(Request $request, StockOut $stockOut): Response
    {
        Gate::authorize('view', $stockOut);
        $this->ensureScoped($request, $stockOut);

        $stockOut->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'creator:id,name',
            'confirmer:id,name',
            'cancelledBy:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no,expiry_date',
            'items.unit:id,name,short_code',
        ]);

        $user = $request->user();

        return Inertia::render('inventory/stock-out/show', [
            'entry' => $stockOut,
            'canUpdate' => $user->can('update', $stockOut) && $stockOut->status === 'draft',
            'canConfirm' => $user->can('confirm', $stockOut) && $stockOut->status === 'draft',
            'canCancel' => $user->can('cancel', $stockOut) && in_array($stockOut->status, ['draft', 'confirmed'], true),
            'canDelete' => $user->can('delete', $stockOut) && $stockOut->status === 'draft',
        ]);
    }

    public function edit(Request $request, StockOut $stockOut): Response
    {
        Gate::authorize('update', $stockOut);
        $this->ensureScoped($request, $stockOut);
        abort_unless($stockOut->status === 'draft', 422, 'Only draft stock outs can be edited.');

        $stockOut->load(['items.product:id,name,code,sku,track_batch,has_expiry', 'items.batch:id,batch_no']);

        return Inertia::render('inventory/stock-out/edit', [
            'entry' => $stockOut,
            'warehouseOptions' => $this->warehouseOptions($request->user()),
            'productOptions' => $this->productOptions($request->user()),
            'reasons' => StockOutService::REASONS,
        ]);
    }

    public function update(UpdateStockOutRequest $request, StockOut $stockOut): RedirectResponse
    {
        $this->ensureScoped($request, $stockOut);

        $this->stockOutService->update($request->user(), $stockOut, $request->validated());
        FlashToast::success('Stock out updated successfully.');

        return to_route('inventory.stock-out.show', $stockOut);
    }

    public function confirm(Request $request, StockOut $stockOut): RedirectResponse
    {
        Gate::authorize('confirm', $stockOut);
        $this->ensureScoped($request, $stockOut);

        $this->stockOutService->confirm($request->user(), $stockOut);
        FlashToast::success('Stock out confirmed and applied to stock.');

        return back();
    }

    public function cancel(Request $request, StockOut $stockOut): RedirectResponse
    {
        Gate::authorize('cancel', $stockOut);
        $this->ensureScoped($request, $stockOut);

        $reason = $request->input('reason');
        $this->stockOutService->cancel($request->user(), $stockOut, is_string($reason) ? trim($reason) : null);
        FlashToast::success('Stock out cancelled with reversing movements.');

        return back();
    }

    public function destroy(Request $request, StockOut $stockOut): RedirectResponse
    {
        Gate::authorize('delete', $stockOut);
        $this->ensureScoped($request, $stockOut);

        $this->stockOutService->delete($request->user(), $stockOut);
        FlashToast::success('Draft stock out deleted.');

        return to_route('inventory.stock-out.index');
    }

    /** @return array<int, array{id: int, name: string}> */
    private function warehouseOptions(User $user): array
    {
        return Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('warehouses.company_id', $user->company_id))
            ->where('warehouses.is_active', true)
            ->orderBy('warehouses.name')
            ->limit(200)
            ->get(['warehouses.id', 'warehouses.name'])
            ->map(fn (Warehouse $warehouse) => ['id' => $warehouse->id, 'name' => $warehouse->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string, code: string}> */
    private function productOptions(User $user): array
    {
        return Product::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'code'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name, 'code' => $product->code])
            ->all();
    }

    private function availableForProduct(User $user, int $productId, int $warehouseId): string
    {
        $warehouse = Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereKey($warehouseId)
            ->first();

        if ($warehouse === null) {
            return '0.000';
        }

        $levels = StockLevel::query()
            ->where('company_id', $warehouse->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $productId)
            ->get(['quantity', 'reserved_quantity']);

        $total = '0';

        foreach ($levels as $level) {
            $total = bcadd($total, bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3), 3);
        }

        return $total;
    }

    private function availableForBatch(Warehouse $warehouse, int $productId, int $batchId, string $batchRemaining): string
    {
        $level = StockLevel::query()
            ->where('company_id', $warehouse->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $productId)
            ->where('batch_id', $batchId)
            ->first(['quantity', 'reserved_quantity']);

        $levelAvailable = $level === null
            ? '0'
            : bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);

        return bccomp($levelAvailable, $batchRemaining, 3) === -1 ? $levelAvailable : $batchRemaining;
    }

    private function levelCost(Warehouse $warehouse, int $productId, ?int $batchId, string $fallback): string
    {
        $level = StockLevel::query()
            ->where('company_id', $warehouse->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $productId)
            ->when($batchId === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $batchId))
            ->first(['avg_cost']);

        if ($level !== null && bccomp((string) ($level->avg_cost ?? 0), '0', 4) === 1) {
            return (string) $level->avg_cost;
        }

        return $fallback;
    }

    private function ensureScoped(Request $request, StockOut $stockOut): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $stockOut->company_id, 404);
    }
}
