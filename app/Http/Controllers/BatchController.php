<?php

namespace App\Http\Controllers;

use App\Http\Requests\Batch\UpdateBatchQcRequest;
use App\Http\Requests\Batch\UpdateBatchRequest;
use App\Http\Requests\Batch\UpdateBatchStatusRequest;
use App\Models\Batch;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\BatchService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class BatchController extends Controller
{
    public function __construct(private readonly BatchService $batchService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Batch::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $qcStatus = $request->query('qc');
        $productId = $request->query('product');
        $warehouseId = $request->query('warehouse');
        $expiry = $request->query('expiry');

        $batches = Batch::query()
            ->with([
                'product:id,name,code,sku',
                'warehouse:id,name,branch_id',
                'warehouse.branch:id,name',
                'supplier:id,name',
            ])
            ->join('products', 'products.id', '=', 'batches.product_id')
            ->when($user->company_id !== null, fn ($query) => $query->where('batches.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('batches.batch_no', 'like', "%{$search}%")
                    ->orWhere('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['active', 'exhausted', 'expired', 'written_off'], true), fn ($query) => $query->where('batches.status', $status))
            ->when(in_array($qcStatus, BatchService::QC_STATUSES, true), fn ($query) => $query->where('batches.qc_status', $qcStatus))
            ->when(is_numeric($productId), fn ($query) => $query->where('batches.product_id', (int) $productId))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('batches.warehouse_id', (int) $warehouseId))
            ->when($expiry === 'expiring_30', fn ($query) => $query->whereNotNull('batches.expiry_date')->whereDate('batches.expiry_date', '<=', today()->addDays(30)->toDateString())->where('batches.remaining_qty', '>', 0))
            ->when($expiry === 'expired', fn ($query) => $query->whereNotNull('batches.expiry_date')->whereDate('batches.expiry_date', '<', today()->toDateString()))
            ->when($expiry === 'no_expiry', fn ($query) => $query->whereNull('batches.expiry_date'))
            ->orderByRaw('batches.expiry_date IS NULL, batches.expiry_date ASC')
            ->orderBy('batches.id', 'desc')
            ->select('batches.*')
            ->paginate(15)
            ->withQueryString();

        $statsBase = Batch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('batches.company_id', $user->company_id));

        return Inertia::render('inventory/batches/index', [
            'batches' => $batches,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'qc' => $qcStatus,
                'product' => $productId,
                'warehouse' => $warehouseId,
                'expiry' => $expiry,
            ],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('status', 'active')->count(),
                'expiring' => (clone $statsBase)->where('remaining_qty', '>', 0)->whereNotNull('expiry_date')->whereDate('expiry_date', '<=', today()->addDays(30)->toDateString())->count(),
                'expired' => (clone $statsBase)->whereNotNull('expiry_date')->whereDate('expiry_date', '<', today()->toDateString())->count(),
                'failed_qc' => (clone $statsBase)->where('qc_status', 'failed')->count(),
            ],
            'productOptions' => $this->productOptions($user),
            'warehouseOptions' => $this->warehouseOptions($user),
            'canUpdate' => $this->canGenerally($user, 'batches.update'),
            'canQc' => $this->canGenerally($user, 'batches.qc'),
            'canStatus' => $this->canGenerally($user, 'batches.status'),
        ]);
    }

    public function show(Request $request, Batch $batch): Response
    {
        Gate::authorize('view', $batch);
        $this->ensureScoped($request, $batch);

        $batch->load([
            'product:id,name,code,sku,has_expiry,track_batch',
            'warehouse:id,name,branch_id',
            'warehouse.branch:id,name',
            'supplier:id,name',
            'qcCheckedBy:id,name',
        ]);

        $movements = StockMovement::query()
            ->with(['warehouse:id,name', 'creator:id,name'])
            ->where('company_id', $batch->company_id)
            ->where('batch_id', $batch->id)
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $user = $request->user();

        return Inertia::render('inventory/batches/show', [
            'batch' => $batch,
            'movements' => $movements,
            'canUpdate' => $user->can('update', $batch),
            'canQc' => $user->can('updateQc', $batch),
            'canStatus' => $user->can('updateStatus', $batch),
        ]);
    }

    public function edit(Request $request, Batch $batch): Response
    {
        Gate::authorize('update', $batch);
        $this->ensureScoped($request, $batch);

        $batch->load(['product:id,name,code,sku', 'warehouse:id,name']);

        return Inertia::render('inventory/batches/edit', [
            'batch' => $batch,
            'supplierOptions' => $this->supplierOptions($request->user()),
        ]);
    }

    public function update(UpdateBatchRequest $request, Batch $batch): RedirectResponse
    {
        $this->ensureScoped($request, $batch);

        $this->batchService->update($request->user(), $batch, $request->validated());
        FlashToast::success('Batch updated successfully.');

        return to_route('inventory.batches.show', $batch);
    }

    public function updateQc(UpdateBatchQcRequest $request, Batch $batch): RedirectResponse
    {
        $this->ensureScoped($request, $batch);

        $this->batchService->updateQc($request->user(), $batch, $request->validated()['qc_status']);
        FlashToast::success('Batch QC updated successfully.');

        return back();
    }

    public function updateStatus(UpdateBatchStatusRequest $request, Batch $batch): RedirectResponse
    {
        $this->ensureScoped($request, $batch);

        $this->batchService->updateStatus($request->user(), $batch, $request->validated()['status']);
        FlashToast::success('Batch status updated successfully.');

        return back();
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

    private function ensureScoped(Request $request, Batch $batch): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $batch->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
