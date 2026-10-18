<?php

namespace App\Services;

use App\Models\Setting;
use App\Models\User;
use App\Support\DeadStockClassifier;
use App\Support\ReportScope;
use Carbon\Carbon;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

/**
 * Live dead stock reporting.
 *
 * WHY LIVE AND NOT FROM `dead_stock_reports`:
 * the snapshot table bakes a classification into `status` at generation time
 * using the thresholds in force that day. This report's core control is an
 * inactivity period the user chooses at read time, so a snapshot generated
 * with a 30 day threshold cannot answer a 90 day question. The snapshot
 * workflow (`/inventory/dead-stock`, `DeadStockService`) is a separate
 * point-in-time clearance/audit feature and is left untouched.
 *
 * SOURCES OF TRUTH:
 *
 * - Quantity and cost come from `stock_levels`, which is the maintained
 *   source of truth, one row per (warehouse, product, variant, batch).
 *
 * - Cost is `stock_levels.avg_cost`, the weighted moving average the stock
 *   services maintain on that exact row. Cost value is therefore
 *   `quantity * avg_cost` on the same scope, which is the application's
 *   approved valuation method.
 *
 * - Last qualifying sale is DERIVED from `sale_items` joined to `sales`.
 *   It is NOT read from `stock_levels.last_sold_at`, which is a cache
 *   written in exactly one place (`PosService::checkout`) and which
 *   disagrees with the sales ledger on the large majority of rows.
 *
 * - `products.cost_price` and `products.price` are NOT used for valuation.
 *   The former is not maintained by the stock ledger; the latter is retail
 *   and is only ever shown as a separately labelled potential value.
 */
class DeadStockReportService
{
    /** Inactivity periods offered in the UI. */
    public const PERIODS = [30, 60, 90, 120, 180];

    /** Fallbacks when a company has not configured its own. */
    public const DEFAULT_PERIOD = 90;

    public const DEFAULT_LOW_TURNOVER_QTY = 1;

    /** Settings key for the per-company defaults. */
    public const SETTINGS_KEY = 'dead_stock';

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters): array
    {
        $rows = $this->classifiedRows($actor, $filters, 'count');

        $dead = array_filter($rows, fn (array $row): bool => in_array($row['class'], DeadStockClassifier::DEAD_CLASSES, true));

        $count = fn (string $class): int => count(array_filter($dead, fn (array $row): bool => $row['class'] === $class));

        $sum = function (array $set, string $key): string {
            return bcadd((string) array_sum(array_map(fn (array $row): float => (float) $row[$key], $set)), '0', 2);
        };

        $costValue = $sum($dead, 'cost_value');
        $retailValue = $sum($dead, 'retail_value');

        return [
            'company_name' => $actor->company?->name,
            'products' => count(array_unique(array_map(fn (array $row): int => $row['product_id'], $dead))),
            'locations' => count($dead),
            'units' => bcadd((string) array_sum(array_map(fn (array $row): float => (float) $row['quantity'], $dead)), '0', 3),
            'cost_value' => $costValue,
            'retail_value' => $retailValue,
            'potential_margin' => bcsub($retailValue, $costValue, 2),
            'never_sold' => $count('never_sold'),
            'inactive' => $count('inactive'),
            'low_turnover' => $count('low_turnover'),
            'expired' => $count('expired'),
            'inactive_product' => $count('inactive_product'),
            'insufficient_history' => count(array_filter($rows, fn (array $row): bool => $row['class'] === 'insufficient_history')),
            'zero_stock' => count(array_filter($rows, fn (array $row): bool => $row['class'] === 'zero_stock')),
            'active' => count(array_filter($rows, fn (array $row): bool => $row['class'] === 'active')),
        ];
    }

    /**
     * The classified rows, filtered, sorted and paginated.
     *
     * @param  array<string, mixed>  $filters
     * @return \Illuminate\Contracts\Pagination\LengthAwarePaginator
     */
    public function report(User $actor, array $filters, int $perPage = 25)
    {
        $rows = $this->classifiedRows($actor, $filters, 'table');

        $sorted = $this->sort($rows, (string) ($filters['sort'] ?? 'value_desc'));

        $page = max(1, (int) ($filters['page'] ?? 1));
        $offset = ($page - 1) * $perPage;
        $slice = array_slice($sorted, $offset, $perPage);

        return new LengthAwarePaginator(
            $slice,
            count($sorted),
            $perPage,
            $page,
            ['path' => request()->url(), 'query' => request()->query()],
        );
    }

    /**
     * Every row for the export, sharing the screen's filters and rules.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function exportRows(User $actor, array $filters): array
    {
        $rows = $this->classifiedRows($actor, $filters, 'table');

        return $this->sort($rows, (string) ($filters['sort'] ?? 'value_desc'));
    }

    /**
     * Dead stock value by category, over the same authorised dataset.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byCategory(User $actor, array $filters): array
    {
        return $this->groupBy($actor, $filters, 'category');
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byBranch(User $actor, array $filters): array
    {
        return $this->groupBy($actor, $filters, 'branch');
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byWarehouse(User $actor, array $filters): array
    {
        return $this->groupBy($actor, $filters, 'warehouse');
    }

    /**
     * Per-company defaults for the inactivity period and turnover threshold.
     *
     * The `settings` table already exists and is company scoped, so no
     * migration is needed. A company with no settings row uses the class
     * defaults.
     *
     * @return array{inactivity_days: int, low_turnover_qty: int}
     */
    public function defaults(User $actor): array
    {
        $defaults = [
            'inactivity_days' => self::DEFAULT_PERIOD,
            'low_turnover_qty' => self::DEFAULT_LOW_TURNOVER_QTY,
        ];

        if ($actor->company_id === null) {
            return $defaults;
        }

        $setting = Setting::query()
            ->where('company_id', $actor->company_id)
            ->where('key', self::SETTINGS_KEY)
            ->first();

        $value = $setting?->value;

        if (! is_array($value)) {
            return $defaults;
        }

        if (is_numeric($value['inactivity_days'] ?? null)) {
            $defaults['inactivity_days'] = max(1, (int) $value['inactivity_days']);
        }

        if (is_numeric($value['low_turnover_qty'] ?? null)) {
            $defaults['low_turnover_qty'] = max(0, (int) $value['low_turnover_qty']);
        }

        return $defaults;
    }

    /**
     * The classified, filtered dataset.
     *
     * @param  array<string, mixed>  $filters
     * @param  string  $mode  'dead' keeps only dead stock; 'count' keeps
     *                        everything so the excluded classes can be
     *                        counted; 'table' keeps dead stock plus
     *                        anything an explicit filter selected.
     * @return array<int, array<string, mixed>>
     */
    private function classifiedRows(User $actor, array $filters, string $mode = 'dead'): array
    {
        $inactivityDays = (int) ($filters['inactivity_days'] ?? self::DEFAULT_PERIOD);
        $lowTurnoverQty = (int) ($filters['low_turnover_qty'] ?? self::DEFAULT_LOW_TURNOVER_QTY);
        $today = today();

        $cutoff = $today->copy()->subDays($inactivityDays)->toDateString();

        $rows = $this->baseRows($actor, $filters);

        $classified = [];

        foreach ($rows as $row) {
            $class = DeadStockClassifier::classify([
                'quantity' => (float) $row['quantity'],
                'has_sale_ever' => (bool) $row['has_sale_ever'],
                'last_sale' => $row['last_sale'],
                'qty_sold_in_window' => (float) $row['qty_sold_in_window'],
                'visible_since' => $row['visible_since'],
                'batch_expired' => (bool) $row['batch_expired'],
                'product_inactive' => (bool) $row['product_inactive'],
            ], $inactivityDays, $lowTurnoverQty, $today);

            $row['class'] = $class;
            $row['class_label'] = DeadStockClassifier::label($class);
            $row['is_dead'] = in_array($class, DeadStockClassifier::DEAD_CLASSES, true);
            $row['days_since_sale'] = $row['last_sale'] !== null
                ? (int) $today->diffInDays(Carbon::parse($row['last_sale'])->startOfDay())
                : null;

            $classified[] = $row;
        }

        $classified = array_values(array_filter($classified, function (array $row) use ($filters, $mode): bool {
            // An explicit selection filter can pull in rows that are not
            // dead stock — for example filtering to "insufficient history"
            // or "never sold" — so those are honoured first.
            $selection = ! empty($filters['class'])
                || (bool) ($filters['never_sold'] ?? false)
                || (bool) ($filters['no_movement'] ?? false);

            if (! empty($filters['class']) && $row['class'] !== $filters['class']) {
                return false;
            }

            if (($filters['never_sold'] ?? false) && $row['class'] !== 'never_sold') {
                return false;
            }

            if (($filters['no_movement'] ?? false) && ! $row['no_movement']) {
                return false;
            }

            if (! empty($filters['min_stock']) && (float) $row['quantity'] < (float) $filters['min_stock']) {
                return false;
            }

            if (! empty($filters['min_value']) && (float) $row['cost_value'] < (float) $filters['min_value']) {
                return false;
            }

            if (! empty($filters['max_value']) && (float) $row['cost_value'] > (float) $filters['max_value']) {
                return false;
            }

            if ($row['is_dead']) {
                return true;
            }

            if ($mode === 'count') {
                return true;
            }

            // Non-dead rows only survive in the table when the user
            // explicitly asked for a class that can include them.
            return $mode === 'table' && $selection;
        }));

        return $classified;
    }

    /**
     * The raw joined dataset with the derived history columns.
     *
     * Every aggregate is computed in SQL as a grouped derived table and
     * joined once, so there is no N+1 and no row fan-out into the sums.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, object>
     */
    private function baseRows(User $actor, array $filters): array
    {
        $companyId = ReportScope::companyId($actor);
        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        $inactivityDays = (int) ($filters['inactivity_days'] ?? self::DEFAULT_PERIOD);
        $windowStart = today()->copy()->subDays($inactivityDays)->toDateString();

        // Qualifying sales: completed or returned. Cancelled, held, and
        // every non-sale movement (purchase, receipt, transfer, adjustment,
        // stock take) are excluded by construction.
        $sales = DB::table('sale_items')
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->whereIn('sales.status', ProfitLossReportService::REVENUE_STATUSES)
            ->when($companyId !== null, fn ($query) => $query->where('sales.company_id', $companyId))
            ->when($branchId !== null, fn ($query) => $query->where('sales.branch_id', $branchId))
            ->when(! empty($filters['warehouse_id']), fn ($query) => $query->where('sales.warehouse_id', (int) $filters['warehouse_id']))
            ->groupBy('sale_items.product_id')
            ->selectRaw('sale_items.product_id as product_id')
            ->selectRaw('MAX(sales.sale_date) as last_sale')
            ->selectRaw('MIN(sales.sale_date) as first_sale')
            ->selectRaw('COUNT(DISTINCT sales.id) as orders')
            ->selectRaw('COALESCE(SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)),0) as qty_all_time')
            ->selectRaw('COALESCE(SUM(CASE WHEN sales.sale_date > ? THEN sale_items.quantity - COALESCE(sale_items.returned_quantity, 0) ELSE 0 END),0) as qty_sold_in_window', [$windowStart]);

        $movements = DB::table('stock_movements')
            ->when($companyId !== null, fn ($query) => $query->where('stock_movements.company_id', $companyId))
            ->groupBy('stock_movements.product_id')
            ->selectRaw('stock_movements.product_id as product_id')
            ->selectRaw('MIN(stock_movements.created_at) as first_movement')
            ->selectRaw('MAX(stock_movements.created_at) as last_movement')
            ->selectRaw('COUNT(*) as movement_count');

        $purchases = DB::table('purchase_items')
            ->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')
            ->when($companyId !== null, fn ($query) => $query->where('purchases.company_id', $companyId))
            ->groupBy('purchase_items.product_id')
            ->selectRaw('purchase_items.product_id as product_id')
            ->selectRaw('MIN(purchases.purchase_date) as first_purchase')
            ->selectRaw('MAX(purchases.purchase_date) as last_purchase')
            ->selectRaw('COALESCE(SUM(purchase_items.quantity),0) as qty_purchased');

        $query = DB::table('stock_levels')
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->leftJoin('warehouses', 'warehouses.id', '=', 'stock_levels.warehouse_id')
            ->leftJoin('branches', 'branches.id', '=', 'stock_levels.branch_id')
            ->leftJoin('units', 'units.id', '=', 'products.unit_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->leftJoin('brands', 'brands.id', '=', 'products.brand_id')
            ->leftJoin('batches', 'batches.id', '=', 'stock_levels.batch_id')
            ->leftJoinSub($sales, 'sales_agg', fn ($join) => $join->on('sales_agg.product_id', '=', 'stock_levels.product_id'))
            ->leftJoinSub($movements, 'mv_agg', fn ($join) => $join->on('mv_agg.product_id', '=', 'stock_levels.product_id'))
            ->leftJoinSub($purchases, 'po_agg', fn ($join) => $join->on('po_agg.product_id', '=', 'stock_levels.product_id'))
            ->when($companyId !== null, fn ($q) => $q->where('stock_levels.company_id', $companyId))
            ->when($branchId !== null, fn ($q) => $q->where('stock_levels.branch_id', $branchId))
            ->when(! empty($filters['warehouse_id']), fn ($q) => $q->where('stock_levels.warehouse_id', (int) $filters['warehouse_id']))
            ->when(! empty($filters['category_id']), fn ($q) => $q->where('products.category_id', (int) $filters['category_id']))
            ->when(! empty($filters['brand_id']), fn ($q) => $q->where('products.brand_id', (int) $filters['brand_id']))
            ->when(! empty($filters['product_id']), fn ($q) => $q->where('stock_levels.product_id', (int) $filters['product_id']))
            ->when(($filters['product_status'] ?? '') === 'active', fn ($q) => $q->where('products.is_active', true)->whereNull('products.deleted_at'))
            ->when(($filters['product_status'] ?? '') === 'inactive', fn ($q) => $q->where('products.is_active', false)->whereNull('products.deleted_at'))
            ->when(($filters['product_status'] ?? '') === 'archived', fn ($q) => $q->whereNotNull('products.deleted_at'))
            ->when(! empty($filters['search']), function ($q) use ($filters): void {
                $search = '%'.$filters['search'].'%';
                $q->where(function ($inner) use ($search): void {
                    $inner->where('products.name', 'like', $search)
                        ->orWhere('products.sku', 'like', $search)
                        ->orWhere('products.code', 'like', $search)
                        ->orWhereExists(function ($barcode) use ($search): void {
                            $barcode->select(DB::raw(1))
                                ->from('product_barcodes')
                                ->whereColumn('product_barcodes.product_id', 'products.id')
                                ->where('product_barcodes.code', 'like', $search);
                        });
                });
            });

        $rows = $query->get([
            'stock_levels.id as stock_level_id',
            'stock_levels.product_id',
            'stock_levels.warehouse_id',
            'stock_levels.branch_id',
            'stock_levels.batch_id',
            'stock_levels.quantity',
            'stock_levels.reserved_quantity',
            'stock_levels.avg_cost',
            'products.name as product_name',
            'products.sku',
            'products.code',
            'products.price as selling_price',
            'products.is_active as product_is_active',
            'products.deleted_at as product_deleted_at',
            'products.created_at as product_created_at',
            'categories.name as category',
            'brands.name as brand',
            'units.short_code as unit',
            'warehouses.name as warehouse',
            'branches.name as branch',
            'batches.expiry_date as expiry_date',
            'sales_agg.last_sale',
            'sales_agg.first_sale',
            'sales_agg.orders',
            'sales_agg.qty_sold_in_window',
            'mv_agg.first_movement',
            'mv_agg.last_movement',
            'mv_agg.movement_count',
            'po_agg.first_purchase',
            'po_agg.last_purchase',
            'po_agg.qty_purchased',
        ]);

        $results = [];

        foreach ($rows as $row) {
            $quantity = (float) $row->quantity;
            $avgCost = (float) $row->avg_cost;
            $sellingPrice = (float) $row->selling_price;

            // Visibility: the earliest evidence we have that the product was
            // in the business. Using the EARLIEST of these proves the
            // product existed from that point; if that is still inside the
            // window we cannot assert a full period of inactivity.
            $visibleSince = $this->earliestDate([
                $row->product_created_at,
                $row->first_sale,
                $row->first_movement,
                $row->first_purchase,
            ]);

            $results[] = [
                'stock_level_id' => (int) $row->stock_level_id,
                'product_id' => (int) $row->product_id,
                'product_name' => (string) $row->product_name,
                'sku' => $row->sku,
                'code' => $row->code,
                'category' => $row->category ?? 'Uncategorised',
                'brand' => $row->brand ?? 'Unbranded',
                'unit' => $row->unit,
                'branch' => $row->branch,
                'warehouse' => $row->warehouse,
                'batch_id' => $row->batch_id,
                'expiry_date' => $row->expiry_date,
                'quantity' => $quantity,
                'reserved_quantity' => (float) $row->reserved_quantity,
                'available' => $quantity - (float) $row->reserved_quantity,
                'unit_cost' => $avgCost,
                'cost_value' => $quantity * $avgCost,
                'selling_price' => $sellingPrice,
                'retail_value' => $quantity * $sellingPrice,
                'last_sale' => $row->last_sale,
                'orders' => (int) ($row->orders ?? 0),
                'qty_sold_in_window' => (float) ($row->qty_sold_in_window ?? 0),
                'last_purchase' => $row->last_purchase,
                'qty_purchased' => (float) ($row->qty_purchased ?? 0),
                'last_movement' => $row->last_movement,
                'movement_count' => (int) ($row->movement_count ?? 0),
                'no_movement' => (int) ($row->movement_count ?? 0) === 0,
                'visible_since' => $visibleSince,
                'batch_expired' => $row->expiry_date !== null
                    && Carbon::parse($row->expiry_date)->startOfDay()->lessThan(today()),
                'product_inactive' => ! (bool) $row->product_is_active || $row->product_deleted_at !== null,
                'has_sale_ever' => $row->last_sale !== null,
            ];
        }

        return $results;
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, array<string, mixed>>
     */
    private function sort(array $rows, string $sort): array
    {
        usort($rows, function (array $a, array $b) use ($sort): int {
            return match ($sort) {
                'value_asc' => $a['cost_value'] <=> $b['cost_value'],
                'inactive_desc' => ($b['days_since_sale'] ?? PHP_INT_MAX) <=> ($a['days_since_sale'] ?? PHP_INT_MAX),
                'inactive_asc' => ($a['days_since_sale'] ?? PHP_INT_MAX) <=> ($b['days_since_sale'] ?? PHP_INT_MAX),
                'stock_desc' => $b['quantity'] <=> $a['quantity'],
                'product' => strcasecmp($a['product_name'], $b['product_name']),
                default => $b['cost_value'] <=> $a['cost_value'],
            };
        });

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    private function groupBy(User $actor, array $filters, string $dimension): array
    {
        $rows = array_filter(
            $this->classifiedRows($actor, $filters),
            fn (array $row): bool => $row['is_dead']
        );

        $grouped = [];

        foreach ($rows as $row) {
            $key = (string) ($row[$dimension] ?? 'Unassigned');
            $grouped[$key] ??= ['label' => $key, 'products' => [], 'locations' => 0, 'units' => 0.0, 'cost_value' => 0.0, 'retail_value' => 0.0];
            $grouped[$key]['products'][] = $row['product_id'];
            $grouped[$key]['locations']++;
            $grouped[$key]['units'] += (float) $row['quantity'];
            $grouped[$key]['cost_value'] += (float) $row['cost_value'];
            $grouped[$key]['retail_value'] += (float) $row['retail_value'];
        }

        $result = [];

        foreach ($grouped as $group) {
            $result[] = [
                'label' => $group['label'],
                'products' => count(array_unique($group['products'])),
                'locations' => $group['locations'],
                'units' => round($group['units'], 3),
                'cost_value' => round($group['cost_value'], 2),
                'retail_value' => round($group['retail_value'], 2),
            ];
        }

        usort($result, fn (array $a, array $b): int => $b['cost_value'] <=> $a['cost_value']);

        return $result;
    }

    /**
     * The earliest of the given dates, as a Y-m-d string.
     *
     * @param  array<int, string|null>  $dates
     */
    private function earliestDate(array $dates): ?string
    {
        $earliest = null;

        foreach ($dates as $date) {
            if ($date === null || $date === '') {
                continue;
            }

            try {
                $value = Carbon::parse($date)->startOfDay();
            } catch (\Throwable) {
                continue;
            }

            if ($earliest === null || $value->lessThan($earliest)) {
                $earliest = $value;
            }
        }

        return $earliest?->toDateString();
    }
}
