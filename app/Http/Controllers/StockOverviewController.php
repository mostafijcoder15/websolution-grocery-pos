<?php

namespace App\Http\Controllers;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\StockLevel;
use App\Models\StockMovement;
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

        $levels = $this->groupedLevels($user, $warehouseId, $branchId)
            ->with(['product:id,name,code,sku,reorder_level,min_stock,unit_id', 'product.unit:id,name,short_code', 'warehouse:id,name', 'branch:id,name'])
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%");
            }))
            ->when($status === 'out', fn ($query) => $query->havingRaw('SUM(stock_levels.quantity) <= 0'))
            ->when($status === 'low', fn ($query) => $query->havingRaw('SUM(stock_levels.quantity) > 0 AND SUM(stock_levels.quantity) <= COALESCE(products.reorder_level, products.min_stock, 0)'))
            ->when($status === 'in_stock', fn ($query) => $query->havingRaw('SUM(stock_levels.quantity) > 0'))
            ->orderBy('products.name')
            ->orderBy('stock_levels.warehouse_id')
            ->paginate(15)
            ->withQueryString();

        $batchLines = $this->batchLinesFor($user, $levels->items());
        $levels = $levels->through(fn (StockLevel $group): array => $this->presentGroup($group, $batchLines));

        $summary = $this->summary($user, $warehouseId, $branchId);
        $expiring = $this->expiringBatches($user, $warehouseId, $branchId);

        return Inertia::render('inventory/index', [
            'levels' => $levels,
            'filters' => ['search' => $search, 'status' => $status, 'warehouse' => $warehouseId, 'branch' => $branchId],
            'summary' => $summary,
            'expiring' => $expiring,
            'warehouseOptions' => $this->warehouseOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'canViewMovements' => $user->can('viewAny', StockMovement::class),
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

        $groups = fn () => DB::query()->fromSub($this->groupedLevels($user, $warehouseId, $branchId), 'stock_groups');

        return [
            'lines' => $groups()->count(),
            'products' => (clone $base())->distinct('stock_levels.product_id')->count('stock_levels.product_id'),
            'quantity' => (string) (clone $base())->sum('stock_levels.quantity'),
            'value' => (string) (clone $base())->sum(DB::raw('stock_levels.quantity * stock_levels.avg_cost')),
            'low' => $groups()->where('quantity', '>', 0)->whereRaw('quantity <= COALESCE(reorder_level, min_stock, 0)')->count(),
            'out' => $groups()->where('quantity', '<=', 0)->count(),
            'expiring' => $this->expiringBase($user)->count(),
        ];
    }

    /**
     * One row per product per warehouse, quantities summed across batches.
     */
    private function groupedLevels(User $user, mixed $warehouseId = null, mixed $branchId = null): Builder
    {
        return StockLevel::query()
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_levels.company_id', $user->company_id))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('stock_levels.warehouse_id', (int) $warehouseId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('stock_levels.branch_id', (int) $branchId))
            ->groupBy('stock_levels.product_id', 'stock_levels.warehouse_id', 'stock_levels.branch_id', 'products.name', 'products.reorder_level', 'products.min_stock')
            ->select([
                'stock_levels.product_id',
                'stock_levels.warehouse_id',
                'stock_levels.branch_id',
                'products.reorder_level',
                'products.min_stock',
                DB::raw('SUM(stock_levels.quantity) as quantity'),
                DB::raw('SUM(stock_levels.reserved_quantity) as reserved_quantity'),
                DB::raw('CASE WHEN SUM(stock_levels.quantity) > 0 THEN SUM(stock_levels.quantity * stock_levels.avg_cost) / SUM(stock_levels.quantity) ELSE 0 END as avg_cost'),
                DB::raw('COUNT(stock_levels.id) as line_count'),
            ]);
    }

    /**
     * Batch lines for the product/warehouse groups on the current page, keyed by "product:warehouse".
     *
     * @param  array<int, StockLevel>  $groups
     * @return array<string, array<int, array<string, mixed>>>
     */
    private function batchLinesFor(User $user, array $groups): array
    {
        if ($groups === []) {
            return [];
        }

        return StockLevel::query()
            ->with('batch:id,batch_no,expiry_date')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_levels.company_id', $user->company_id))
            ->whereIn('stock_levels.product_id', collect($groups)->pluck('product_id')->unique()->all())
            ->whereIn('stock_levels.warehouse_id', collect($groups)->pluck('warehouse_id')->unique()->all())
            ->orderBy('stock_levels.batch_id')
            ->get()
            ->groupBy(fn (StockLevel $line): string => $line->product_id.':'.$line->warehouse_id)
            ->map(fn ($lines): array => $lines->map(fn (StockLevel $line): array => [
                'id' => $line->id,
                'batch_no' => $line->batch?->batch_no,
                'expiry_date' => $line->batch?->expiry_date,
                'quantity' => $line->quantity,
                'reserved_quantity' => $line->reserved_quantity,
                'avg_cost' => $line->avg_cost,
            ])->values()->all())
            ->all();
    }

    /**
     * @param  array<string, array<int, array<string, mixed>>>  $batchLines
     * @return array<string, mixed>
     */
    private function presentGroup(StockLevel $group, array $batchLines): array
    {
        $key = $group->product_id.':'.$group->warehouse_id;

        return [
            'key' => $key,
            'product_id' => $group->product_id,
            'warehouse_id' => $group->warehouse_id,
            'product' => $group->product,
            'warehouse' => $group->warehouse,
            'branch' => $group->branch,
            'quantity' => $group->quantity,
            'reserved_quantity' => $group->reserved_quantity,
            'avg_cost' => $group->avg_cost,
            'line_count' => (int) $group->line_count,
            'batches' => $batchLines[$key] ?? [],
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
