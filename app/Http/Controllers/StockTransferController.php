<?php

namespace App\Http\Controllers;

use App\Http\Requests\Stock\ReceiveStockTransferRequest;
use App\Http\Requests\Stock\StoreStockTransferRequest;
use App\Http\Requests\Stock\UpdateStockTransferRequest;
use App\Models\Batch;
use App\Models\Product;
use App\Models\StockLevel;
use App\Models\StockTransfer;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\StockTransferService;
use App\Support\FlashToast;
use App\Support\Idempotency;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StockTransferController extends Controller
{
    public function __construct(private readonly StockTransferService $transferService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockTransfer::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $fromWarehouseId = $request->query('from_warehouse');
        $toWarehouseId = $request->query('to_warehouse');
        $dateFrom = $request->query('date_from');
        $dateTo = $request->query('date_to');
        $productId = $request->query('product');

        $transfers = StockTransfer::query()
            ->with(['fromWarehouse:id,name', 'toWarehouse:id,name', 'creator:id,name'])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_transfers.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('stock_transfers.transfer_no', 'like', "%{$search}%")
                    ->orWhere('stock_transfers.note', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['draft', 'in_transit', 'partial', 'received', 'cancelled'], true), fn ($query) => $query->where('stock_transfers.status', $status))
            ->when(is_numeric($fromWarehouseId), fn ($query) => $query->where('stock_transfers.from_warehouse_id', (int) $fromWarehouseId))
            ->when(is_numeric($toWarehouseId), fn ($query) => $query->where('stock_transfers.to_warehouse_id', (int) $toWarehouseId))
            ->when($dateFrom !== null && $dateFrom !== '', fn ($query) => $query->whereDate('stock_transfers.transfer_date', '>=', $dateFrom))
            ->when($dateTo !== null && $dateTo !== '', fn ($query) => $query->whereDate('stock_transfers.transfer_date', '<=', $dateTo))
            ->when(is_numeric($productId), fn ($query) => $query->whereHas('items', fn ($items) => $items->where('stock_transfer_items.product_id', (int) $productId)))
            ->orderByDesc('stock_transfers.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('inventory/transfers/index', [
            'transfers' => $transfers,
            'filters' => ['search' => $search, 'status' => $status, 'from_warehouse' => $fromWarehouseId, 'to_warehouse' => $toWarehouseId, 'date_from' => $dateFrom, 'date_to' => $dateTo, 'product' => $productId],
            'warehouseOptions' => $this->warehouseOptions($user),
            'canCreate' => $user->can('create', StockTransfer::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', StockTransfer::class);

        return Inertia::render('inventory/transfers/create', $this->formOptions($request));
    }

    public function store(StoreStockTransferRequest $request): RedirectResponse
    {
        $transfer = $this->transferService->create($request->user(), $request->validated());
        FlashToast::success('Transfer request created successfully.');

        return to_route('inventory.transfers.show', $transfer);
    }

    /** Company-scoped product lookup by name, SKU or barcode, with source availability. */
    public function productSearch(Request $request): JsonResponse
    {
        Gate::authorize('create', StockTransfer::class);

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

    /** FEFO-ordered source-warehouse batch options with live availability. */
    public function batchOptions(Request $request): JsonResponse
    {
        Gate::authorize('create', StockTransfer::class);

        $user = $request->user();
        $productId = (int) $request->query('product_id', 0);
        $warehouseId = (int) $request->query('warehouse_id', 0);

        abort_unless($productId > 0 && $warehouseId > 0, 422, 'A product and source warehouse are required.');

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

    /** Live source-warehouse availability for a product (optionally one batch). */
    public function stockLookup(Request $request): JsonResponse
    {
        Gate::authorize('create', StockTransfer::class);

        $user = $request->user();
        $productId = (int) $request->query('product_id', 0);
        $warehouseId = (int) $request->query('warehouse_id', 0);
        $batchId = $request->query('batch_id');

        abort_unless($productId > 0 && $warehouseId > 0, 422, 'A product and source warehouse are required.');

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
            ]);
        }

        return response()->json([
            'available' => $this->availableForProduct($user, $product->id, $warehouse->id),
        ]);
    }

    public function show(Request $request, StockTransfer $transfer): Response
    {
        Gate::authorize('view', $transfer);
        $this->ensureScoped($request, $transfer);

        $transfer->load([
            'company:id,name',
            'fromBranch:id,name',
            'fromWarehouse:id,name',
            'toBranch:id,name',
            'toWarehouse:id,name',
            'creator:id,name',
            'dispatcher:id,name',
            'receivedBy:id,name',
            'cancelledBy:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no,expiry_date',
        ]);

        $user = $request->user();

        return Inertia::render('inventory/transfers/show', [
            'transfer' => $transfer,
            'canUpdate' => $user->can('update', $transfer) && $transfer->status === 'draft',
            'canDelete' => $user->can('delete', $transfer) && $transfer->status === 'draft',
            'canDispatch' => $user->can('dispatch', $transfer) && $transfer->status === 'draft',
            'canReceive' => $user->can('receive', $transfer) && in_array($transfer->status, ['in_transit', 'partial'], true),
            'canCancel' => $user->can('cancel', $transfer) && in_array($transfer->status, ['draft', 'in_transit', 'partial'], true),
        ]);
    }

    public function edit(Request $request, StockTransfer $transfer): Response
    {
        Gate::authorize('update', $transfer);
        $this->ensureScoped($request, $transfer);
        abort_unless($transfer->status === 'draft', 422, 'Only draft transfers can be edited.');

        $transfer->load(['items.product:id,name,code', 'items.batch:id,batch_no']);

        return Inertia::render('inventory/transfers/edit', [
            'transfer' => $transfer,
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdateStockTransferRequest $request, StockTransfer $transfer): RedirectResponse
    {
        $this->ensureScoped($request, $transfer);

        $this->transferService->update($request->user(), $transfer, $request->validated());
        FlashToast::success('Transfer updated successfully.');

        return to_route('inventory.transfers.show', $transfer);
    }

    public function dispatch(Request $request, StockTransfer $transfer): RedirectResponse
    {
        Gate::authorize('dispatch', $transfer);
        $this->ensureScoped($request, $transfer);

        Idempotency::once(
            $request->user(),
            'stock_transfer.dispatch',
            $request->header('X-Idempotency-Key'),
            fn () => $this->transferService->dispatch($request->user(), $transfer)
        );
        FlashToast::success('Transfer dispatched. Source stock deducted.');

        return back();
    }

    public function receive(ReceiveStockTransferRequest $request, StockTransfer $transfer): RedirectResponse
    {
        $this->ensureScoped($request, $transfer);

        // Double-clicking "Confirm Receiving" (or a network retry) used to add
        // the same quantity twice as long as the line still had quantity
        // remaining. Receiving now honours the same idempotency key as
        // dispatch.
        $received = Idempotency::once(
            $request->user(),
            'stock_transfer.receive',
            $request->header('X-Idempotency-Key'),
            fn (): StockTransfer => $this->transferService->receive($request->user(), $transfer, $request->validated())
        );
        FlashToast::success($received->status === 'received' ? 'Transfer fully received.' : 'Partial receiving recorded.');

        return back();
    }

    public function receivePage(Request $request, StockTransfer $transfer): Response
    {
        Gate::authorize('receive', $transfer);
        $this->ensureScoped($request, $transfer);
        abort_unless(in_array($transfer->status, ['in_transit', 'partial'], true), 422, 'Only in-transit transfers can be received.');

        $transfer->load([
            'company:id,name',
            'fromWarehouse:id,name',
            'toWarehouse:id,name',
            'dispatcher:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no,expiry_date',
        ]);

        return Inertia::render('inventory/transfers/receive', [
            'transfer' => $transfer,
        ]);
    }

    public function cancel(Request $request, StockTransfer $transfer): RedirectResponse
    {
        Gate::authorize('cancel', $transfer);
        $this->ensureScoped($request, $transfer);

        $reason = $request->input('reason');
        $this->transferService->cancel($request->user(), $transfer, is_string($reason) ? trim($reason) : null);
        FlashToast::success('Transfer cancelled.');

        return back();
    }

    public function destroy(Request $request, StockTransfer $transfer): RedirectResponse
    {
        Gate::authorize('delete', $transfer);
        $this->ensureScoped($request, $transfer);

        $this->transferService->delete($request->user(), $transfer);
        FlashToast::success('Draft transfer deleted.');

        return to_route('inventory.transfers.index');
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'warehouseOptions' => $this->warehouseOptions($user),
            'productOptions' => $this->productOptions($user),
        ];
    }

    /** @return array<int, array{id: int, name: string, branch_id: int}> */
    private function warehouseOptions(User $user): array
    {
        return Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('warehouses.company_id', $user->company_id))
            ->where('warehouses.is_active', true)
            ->orderBy('warehouses.name')
            ->limit(200)
            ->get(['warehouses.id', 'warehouses.name', 'warehouses.branch_id'])
            ->map(fn (Warehouse $warehouse) => ['id' => $warehouse->id, 'name' => $warehouse->name, 'branch_id' => $warehouse->branch_id])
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

        $total = '0';

        foreach (StockLevel::query()
            ->where('company_id', $warehouse->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $productId)
            ->get(['quantity', 'reserved_quantity']) as $level) {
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

    private function ensureScoped(Request $request, StockTransfer $transfer): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $transfer->company_id, 404);
    }
}
