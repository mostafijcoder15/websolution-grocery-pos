<?php

namespace App\Http\Controllers;

use App\Http\Requests\Stock\StoreStockInRequest;
use App\Http\Requests\Stock\UpdateStockInRequest;
use App\Models\Product;
use App\Models\StockIn;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\StockInService;
use App\Support\FlashToast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StockInController extends Controller
{
    public function __construct(private readonly StockInService $stockInService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockIn::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $source = $request->query('source');
        $warehouseId = $request->query('warehouse');
        $supplierId = $request->query('supplier');

        $entries = StockIn::query()
            ->with(['warehouse:id,name', 'branch:id,name', 'supplier:id,name', 'creator:id,name'])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_ins.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('stock_ins.stock_in_no', 'like', "%{$search}%")
                    ->orWhere('stock_ins.reference_number', 'like', "%{$search}%")
                    ->orWhere('stock_ins.note', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['draft', 'posted', 'cancelled'], true), fn ($query) => $query->where('stock_ins.status', $status))
            ->when(in_array($source, StockInService::SOURCES, true), fn ($query) => $query->where('stock_ins.source_type', $source))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('stock_ins.warehouse_id', (int) $warehouseId))
            ->when(is_numeric($supplierId), fn ($query) => $query->where('stock_ins.supplier_id', (int) $supplierId))
            ->orderByDesc('stock_ins.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('inventory/stock-in/index', [
            'entries' => $entries,
            'filters' => ['search' => $search, 'status' => $status, 'source' => $source, 'warehouse' => $warehouseId, 'supplier' => $supplierId],
            'warehouseOptions' => $this->warehouseOptions($user),
            'supplierOptions' => $this->supplierOptions($user),
            'canCreate' => $user->can('create', StockIn::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', StockIn::class);

        return Inertia::render('inventory/stock-in/create', [
            'warehouseOptions' => $this->warehouseOptions($request->user()),
            'supplierOptions' => $this->supplierOptions($request->user()),
            'productOptions' => $this->productOptions($request->user()),
        ]);
    }

    /** Company-scoped product lookup by name, SKU or barcode. */
    public function productSearch(Request $request): JsonResponse
    {
        Gate::authorize('create', StockIn::class);

        $user = $request->user();
        $search = trim((string) $request->query('q', ''));

        abort_unless(mb_strlen($search) >= 2, 422, 'Type at least 2 characters to search.');

        $products = Product::query()
            ->with(['unit:id,name,short_code', 'tax:id,name,rate', 'barcodes:product_id,code'])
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
            ->get(['products.id', 'products.name', 'products.code', 'products.sku', 'products.unit_id', 'products.tax_id', 'products.cost_price', 'products.price', 'products.has_expiry'])
            ->map(fn (Product $product) => [
                'id' => $product->id,
                'name' => $product->name,
                'code' => $product->code,
                'sku' => $product->sku,
                'unit' => $product->unit?->name,
                'cost_price' => $product->cost_price,
                'price' => $product->price,
                'tax_rate' => $product->tax?->rate,
                'has_expiry' => (bool) $product->has_expiry,
                'barcodes' => $product->barcodes->pluck('code')->all(),
            ])
            ->all();

        return response()->json(['data' => $products]);
    }

    public function store(StoreStockInRequest $request): RedirectResponse
    {
        $stockIn = $this->stockInService->create($request->user(), $request->validated());
        FlashToast::success('Stock in entry drafted successfully.');

        return to_route('inventory.stock-in.show', $stockIn);
    }

    public function show(Request $request, StockIn $stockIn): Response
    {
        Gate::authorize('view', $stockIn);
        $this->ensureScoped($request, $stockIn);

        $stockIn->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'supplier:id,name',
            'creator:id,name',
            'poster:id,name',
            'cancelledBy:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no',
        ]);

        $user = $request->user();

        return Inertia::render('inventory/stock-in/show', [
            'entry' => $stockIn,
            'canUpdate' => $user->can('update', $stockIn) && $stockIn->status === 'draft',
            'canPost' => $user->can('post', $stockIn) && $stockIn->status === 'draft',
            'canCancel' => $user->can('cancel', $stockIn) && $stockIn->status === 'posted',
            'canDelete' => $user->can('delete', $stockIn) && $stockIn->status === 'draft',
        ]);
    }

    public function edit(Request $request, StockIn $stockIn): Response
    {
        Gate::authorize('update', $stockIn);
        $this->ensureScoped($request, $stockIn);
        abort_unless($stockIn->status === 'draft', 422, 'Only draft entries can be edited.');

        $stockIn->load(['items.product:id,name,code,sku,has_expiry']);

        return Inertia::render('inventory/stock-in/edit', [
            'entry' => $stockIn,
            'warehouseOptions' => $this->warehouseOptions($request->user()),
            'supplierOptions' => $this->supplierOptions($request->user()),
            'productOptions' => $this->productOptions($request->user()),
        ]);
    }

    public function update(UpdateStockInRequest $request, StockIn $stockIn): RedirectResponse
    {
        $this->ensureScoped($request, $stockIn);

        $this->stockInService->update($request->user(), $stockIn, $request->validated());
        FlashToast::success('Stock in entry updated successfully.');

        return to_route('inventory.stock-in.show', $stockIn);
    }

    public function cancel(Request $request, StockIn $stockIn): RedirectResponse
    {
        Gate::authorize('cancel', $stockIn);
        $this->ensureScoped($request, $stockIn);

        $reason = $request->input('reason');
        $this->stockInService->cancel($request->user(), $stockIn, is_string($reason) ? trim($reason) : null);
        FlashToast::success('Stock in cancelled with reversing movements.');

        return back();
    }

    public function post(Request $request, StockIn $stockIn): RedirectResponse
    {
        Gate::authorize('post', $stockIn);
        $this->ensureScoped($request, $stockIn);

        $this->stockInService->post($request->user(), $stockIn);
        FlashToast::success('Stock in posted and applied to stock.');

        return back();
    }

    public function destroy(Request $request, StockIn $stockIn): RedirectResponse
    {
        Gate::authorize('delete', $stockIn);
        $this->ensureScoped($request, $stockIn);

        $this->stockInService->delete($request->user(), $stockIn);
        FlashToast::success('Draft stock in deleted.');

        return to_route('inventory.stock-in.index');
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

    /** @return array<int, array{id: int, name: string}> */
    private function supplierOptions(User $user): array
    {
        return Supplier::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name'])
            ->map(fn (Supplier $supplier) => ['id' => $supplier->id, 'name' => $supplier->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string, code: string, has_expiry: bool}> */
    private function productOptions(User $user): array
    {
        return Product::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'code', 'has_expiry'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name, 'code' => $product->code, 'has_expiry' => (bool) $product->has_expiry])
            ->all();
    }

    private function ensureScoped(Request $request, StockIn $stockIn): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $stockIn->company_id, 404);
    }
}
