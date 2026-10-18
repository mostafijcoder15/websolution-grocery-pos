<?php

namespace App\Http\Controllers;

use App\Http\Requests\Stock\StoreStockAdjustmentRequest;
use App\Http\Requests\Stock\UpdateStockAdjustmentRequest;
use App\Models\Batch;
use App\Models\Product;
use App\Models\StockAdjustment;
use App\Models\StockLevel;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\StockAdjustmentService;
use App\Support\FlashToast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StockAdjustmentController extends Controller
{
    public function __construct(private readonly StockAdjustmentService $adjustmentService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockAdjustment::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $type = $request->query('type');
        $warehouseId = $request->query('warehouse');

        $adjustments = StockAdjustment::query()
            ->with(['warehouse:id,name', 'branch:id,name', 'creator:id,name'])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_adjustments.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('stock_adjustments.adjustment_no', 'like', "%{$search}%")
                    ->orWhere('stock_adjustments.reference_number', 'like', "%{$search}%")
                    ->orWhere('stock_adjustments.reason', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['draft', 'approved', 'confirmed', 'cancelled'], true), fn ($query) => $query->where('stock_adjustments.status', $status))
            ->when(in_array($type, [...StockAdjustmentService::TYPES, ...StockAdjustmentService::LEGACY_TYPES, 'stock_take'], true), fn ($query) => $query->where('stock_adjustments.reference_type', $type))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('stock_adjustments.warehouse_id', (int) $warehouseId))
            ->orderByDesc('stock_adjustments.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('inventory/adjustments/index', [
            'adjustments' => $adjustments,
            'filters' => ['search' => $search, 'status' => $status, 'type' => $type, 'warehouse' => $warehouseId],
            'warehouseOptions' => $this->warehouseOptions($user),
            'reasonTypes' => StockAdjustmentService::TYPES,
            'canCreate' => $user->can('create', StockAdjustment::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', StockAdjustment::class);

        return Inertia::render('inventory/adjustments/create', [
            'warehouseOptions' => $this->warehouseOptions($request->user()),
            'productOptions' => $this->productOptions($request->user()),
            'reasonTypes' => StockAdjustmentService::TYPES,
        ]);
    }

    /** Company-scoped product lookup by name, SKU or barcode. */
    public function productSearch(Request $request): JsonResponse
    {
        Gate::authorize('create', StockAdjustment::class);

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
                'system_quantity' => is_numeric($warehouseId) ? $this->systemQuantity($user, (int) $product->id, (int) $warehouseId, null) : null,
            ])
            ->all();

        return response()->json(['data' => $products]);
    }

    /** FEFO-ordered batch options with live system quantities. */
    public function batchOptions(Request $request): JsonResponse
    {
        Gate::authorize('create', StockAdjustment::class);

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
            ->whereNotIn('status', ['written_off'])
            ->orderByRaw('expiry_date IS NULL, expiry_date ASC')
            ->limit(50)
            ->get(['id', 'batch_no', 'expiry_date', 'remaining_qty', 'unit_cost', 'status'])
            ->map(fn (Batch $batch) => [
                'id' => $batch->id,
                'batch_no' => $batch->batch_no,
                'expiry_date' => $batch->expiry_date?->toDateString(),
                'remaining_qty' => $batch->remaining_qty,
                'system_quantity' => $this->systemQuantity($user, $product->id, $warehouse->id, $batch->id),
                'unit_cost' => $batch->unit_cost,
            ])
            ->all();

        return response()->json([
            'data' => $batches,
            'system_quantity' => $this->systemQuantity($user, $product->id, $warehouse->id, null),
        ]);
    }

    /** Live system quantity for a product (optionally one batch) in a warehouse. */
    public function stockLookup(Request $request): JsonResponse
    {
        Gate::authorize('create', StockAdjustment::class);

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

        $resolvedBatchId = $batchId !== null && $batchId !== '' ? (int) $batchId : null;

        return response()->json([
            'system_quantity' => $this->systemQuantity($user, $product->id, $warehouse->id, $resolvedBatchId),
        ]);
    }

    public function store(StoreStockAdjustmentRequest $request): RedirectResponse
    {
        $adjustment = $this->adjustmentService->create($request->user(), $request->validated());
        FlashToast::success('Stock adjustment drafted successfully.');

        return to_route('inventory.adjustments.show', $adjustment);
    }

    public function show(Request $request, StockAdjustment $adjustment): Response
    {
        Gate::authorize('view', $adjustment);
        $this->ensureScoped($request, $adjustment);

        $adjustment->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'creator:id,name',
            'approver:id,name',
            'confirmer:id,name',
            'cancelledBy:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no,expiry_date',
            'items.unit:id,name,short_code',
        ]);

        $user = $request->user();

        return Inertia::render('inventory/adjustments/show', [
            'adjustment' => $adjustment,
            'canUpdate' => $user->can('update', $adjustment) && $adjustment->status === 'draft',
            'canConfirm' => $user->can('approve', $adjustment) && $adjustment->status === 'draft',
            'canCancel' => $user->can('cancel', $adjustment) && in_array($adjustment->status, ['draft', 'approved', 'confirmed'], true),
            'canDelete' => $user->can('delete', $adjustment) && $adjustment->status === 'draft',
        ]);
    }

    public function edit(Request $request, StockAdjustment $adjustment): Response
    {
        Gate::authorize('update', $adjustment);
        $this->ensureScoped($request, $adjustment);
        abort_unless($adjustment->status === 'draft', 422, 'Only draft adjustments can be edited.');

        $adjustment->load(['items.product:id,name,code,sku', 'items.batch:id,batch_no']);

        return Inertia::render('inventory/adjustments/edit', [
            'adjustment' => $adjustment,
            'warehouseOptions' => $this->warehouseOptions($request->user()),
            'productOptions' => $this->productOptions($request->user()),
            'reasonTypes' => StockAdjustmentService::TYPES,
        ]);
    }

    public function update(UpdateStockAdjustmentRequest $request, StockAdjustment $adjustment): RedirectResponse
    {
        $this->ensureScoped($request, $adjustment);

        $this->adjustmentService->update($request->user(), $adjustment, $request->validated());
        FlashToast::success('Stock adjustment updated with refreshed system quantities.');

        return to_route('inventory.adjustments.show', $adjustment);
    }

    public function confirm(Request $request, StockAdjustment $adjustment): RedirectResponse
    {
        Gate::authorize('approve', $adjustment);
        $this->ensureScoped($request, $adjustment);

        $this->adjustmentService->confirm($request->user(), $adjustment);
        FlashToast::success('Adjustment confirmed and applied to stock.');

        return back();
    }

    public function approve(Request $request, StockAdjustment $adjustment): RedirectResponse
    {
        Gate::authorize('approve', $adjustment);
        $this->ensureScoped($request, $adjustment);

        $this->adjustmentService->approve($request->user(), $adjustment);
        FlashToast::success('Adjustment approved and applied to stock.');

        return back();
    }

    public function cancel(Request $request, StockAdjustment $adjustment): RedirectResponse
    {
        Gate::authorize('cancel', $adjustment);
        $this->ensureScoped($request, $adjustment);

        $reason = $request->input('reason');
        $this->adjustmentService->cancel($request->user(), $adjustment, is_string($reason) ? trim($reason) : null);
        FlashToast::success('Stock adjustment cancelled with reversing movements.');

        return back();
    }

    public function destroy(Request $request, StockAdjustment $adjustment): RedirectResponse
    {
        Gate::authorize('delete', $adjustment);
        $this->ensureScoped($request, $adjustment);

        $this->adjustmentService->delete($request->user(), $adjustment);
        FlashToast::success('Draft adjustment deleted.');

        return to_route('inventory.adjustments.index');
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

    private function systemQuantity(User $user, int $productId, int $warehouseId, ?int $batchId): string
    {
        $warehouse = Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereKey($warehouseId)
            ->first();

        if ($warehouse === null) {
            return '0.000';
        }

        $level = StockLevel::query()
            ->where('company_id', $warehouse->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $productId)
            ->when($batchId === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $batchId))
            ->first(['quantity']);

        return $level === null ? '0.000' : bcadd((string) ($level->quantity ?? 0), '0', 3);
    }

    private function ensureScoped(Request $request, StockAdjustment $adjustment): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $adjustment->company_id, 404);
    }
}
