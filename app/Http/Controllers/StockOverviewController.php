<?php

namespace App\Http\Controllers;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\StockLevel;
use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StockOverviewController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockLevel::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $warehouseId = $request->query('warehouse');
        $branchId = $request->query('branch');

        $levels = StockLevel::query()
            ->with(['product:id,name,code,sku,reorder_level,min_stock,unit_id', 'product.unit:id,name,short_code', 'warehouse:id,name', 'branch:id,name', 'batch:id,batch_no,expiry_date'])
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_levels.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%");
            }))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('stock_levels.warehouse_id', (int) $warehouseId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('stock_levels.branch_id', (int) $branchId))
            ->when($status === 'out', fn ($query) => $query->where('stock_levels.quantity', '<=', 0))
            ->when($status === 'low', fn ($query) => $query->where('stock_levels.quantity', '>', 0)->whereRaw('stock_levels.quantity <= COALESCE(products.reorder_level, products.min_stock, 0)'))
            ->when($status === 'in_stock', fn ($query) => $query->where('stock_levels.quantity', '>', 0))
            ->orderBy('products.name')
            ->orderBy('stock_levels.warehouse_id')
            ->select('stock_levels.*')
            ->paginate(15)
            ->withQueryString();

        $summary = $this->summary($user, $warehouseId, $branchId);
        $expiring = $this->expiringBatches($user, $warehouseId, $branchId);

        return Inertia::render('inventory/index', [
            'levels' => $levels,
            'filters' => ['search' => $search, 'status' => $status, 'warehouse' => $warehouseId, 'branch' => $branchId],
            'summary' => $summary,
            'expiring' => $expiring,
            'warehouseOptions' => $this->warehouseOptions($user),
            'branchOptions' => $this->branchOptions($user),
        ]);
    }

    /**
     * Headline figures for the CURRENTLY FILTERED set.
     *
     * The tiles used to be computed from an unfiltered base, so filtering the
     * list to one warehouse still showed whole-company totals — the number on
     * screen silently disagreed with the rows underneath it.
     *
     * @return array<string, mixed>
     */
    private function summary(User $user, mixed $warehouseId = null, mixed $branchId = null): array
    {
        $base = fn () => StockLevel::query()
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_levels.company_id', $user->company_id))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('stock_levels.warehouse_id', (int) $warehouseId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('stock_levels.branch_id', (int) $branchId));

        return [
            'lines' => (clone $base())->count(),
            'products' => (clone $base())->distinct('stock_levels.product_id')->count('stock_levels.product_id'),
            'quantity' => (string) (clone $base())->sum('stock_levels.quantity'),
            'value' => (string) (clone $base())->sum(DB::raw('stock_levels.quantity * stock_levels.avg_cost')),
            'low' => (clone $base())->where('stock_levels.quantity', '>', 0)->whereRaw('stock_levels.quantity <= COALESCE(products.reorder_level, products.min_stock, 0)')->count(),
            'out' => (clone $base())->where('stock_levels.quantity', '<=', 0)->count(),
            'expiring' => $this->expiringBase($user)->count(),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private function expiringBatches(User $user, mixed $warehouseId, mixed $branchId): array
    {
        return $this->expiringBase($user)
            ->with(['product:id,name,code,sku', 'warehouse:id,name'])
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('batches.warehouse_id', (int) $warehouseId))
            ->when(is_numeric($branchId), fn ($query) => $query->whereIn('batches.warehouse_id', Warehouse::query()->where('branch_id', (int) $branchId)->select('id')))
            ->orderBy('batches.expiry_date')
            ->limit(10)
            ->get(['batches.id', 'batches.product_id', 'batches.warehouse_id', 'batches.batch_no', 'batches.expiry_date', 'batches.remaining_qty'])
            ->map(fn (Batch $batch) => [
                'id' => $batch->id,
                'batch_no' => $batch->batch_no,
                'expiry_date' => $batch->expiry_date?->toDateString(),
                'remaining_qty' => $batch->remaining_qty,
                'product' => $batch->product,
                'warehouse' => $batch->warehouse,
            ])
            ->all();
    }

    private function expiringBase(User $user): Builder
    {
        return Batch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('batches.company_id', $user->company_id))
            ->where('batches.remaining_qty', '>', 0)
            ->whereNotNull('batches.expiry_date')
            ->whereDate('batches.expiry_date', '<=', today()->addDays(30)->toDateString());
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(User $user): array
    {
        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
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
}
