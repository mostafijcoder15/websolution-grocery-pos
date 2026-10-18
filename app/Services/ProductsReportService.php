<?php

namespace App\Services;

use App\Models\Product;
use App\Models\User;
use App\Support\ReportScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\LazyCollection;

/**
 * Product performance reporting.
 *
 * Three rules make or break these figures, each of which is currently got
 * wrong somewhere else in the application:
 *
 * 1. RETURNS MUST BE NETTED FROM QUANTITY. `sale_items.returned_quantity`
 *    accumulates every unit given back. Summing `quantity` alone overstates
 *    both volume and profit. `mv_product_performance` and
 *    `DashboardController::topProducts()` both ignore it.
 *
 * 2. REVENUE MUST EXCLUDE TAX. `line_total = quantity * unit_price - discount
 *    + tax_amount` (verified across all 449 lines), so it is tax inclusive.
 *    Tax collected on behalf of the authority is not margin. `topProducts()`
 *    uses `unit_price` instead of `line_total`, which additionally ignores
 *    discount and tax, so it cannot reconcile to a P&L.
 *
 * 3. THE TWO COST BASES NEVER MIX. Sales side uses `sale_items.cost_price`,
 *    the cost frozen onto the line at the moment of sale. Purchase side uses
 *    `purchase_items.unit_cost`, what was actually invoiced. Neither is
 *    `stock_levels.avg_cost` (current moving average) or
 *    `products.cost_price` (catalog), and no figure here may be compared
 *    across bases.
 */
class ProductsReportService
{
    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters): array
    {
        $sold = (clone $this->soldScope($actor, $filters))
            ->selectRaw('COUNT(DISTINCT sale_items.product_id) as products, COALESCE(SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)),0) as qty, COALESCE(SUM(sale_items.line_total),0) as gross_revenue, COALESCE(SUM(sale_items.tax_amount),0) as tax, COALESCE(SUM(sale_items.discount),0) as discount, COALESCE(SUM(sale_items.cost_price * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))),0) as cost')
            ->first();

        $purchased = (clone $this->purchasedScope($actor, $filters))
            ->selectRaw('COUNT(DISTINCT purchase_items.product_id) as products, COALESCE(SUM(purchase_items.quantity),0) as qty, COALESCE(SUM(purchase_items.quantity * purchase_items.unit_cost),0) as cost')
            ->first();

        $returns = $this->returnsByProduct($actor, $filters);
        $returnsValue = (float) array_sum(array_map(static fn (array $row): float => (float) $row['amount'], $returns));

        $revenue = (float) ($sold->gross_revenue ?? 0) - (float) ($sold->tax ?? 0) - $returnsValue;
        $cost = (float) ($sold->cost ?? 0);
        $profit = $revenue - $cost;

        return [
            'products_sold' => (int) ($sold->products ?? 0),
            'qty_sold' => round((float) ($sold->qty ?? 0), 3),
            'gross_revenue' => (string) ($sold->gross_revenue ?? '0.00'),
            'discount' => (string) ($sold->discount ?? '0.00'),
            'tax' => (string) ($sold->tax ?? '0.00'),
            'returns' => $this->money($returnsValue),
            'revenue' => $this->money($revenue),
            'cost' => $this->money($cost),
            'profit' => $this->money($profit),
            'margin' => $revenue > 0 ? round($profit / $revenue * 100, 1) : 0.0,
            'products_purchased' => (int) ($purchased->products ?? 0),
            'qty_purchased' => round((float) ($purchased->qty ?? 0), 3),
            'purchase_cost' => (string) ($purchased->cost ?? '0.00'),
        ];
    }

    /**
     * Completed return value per product.
     *
     * Returned value is computed in its own query rather than joined onto the
     * sale lines: joining it would fan out every sale line and inflate every
     * SUM on the row. Returns are dated by `return_date`, not `sale_date`, so
     * they are also genuinely a different window and must not be folded into
     * the sale-side aggregate.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array{product_id: int, amount: string}>
     */
    private function returnsByProduct(User $actor, array $filters): array
    {
        $query = DB::table('sales_return_items')
            ->join('sales_returns', 'sales_returns.id', '=', 'sales_return_items.sales_return_id')
            ->where('sales_returns.status', 'completed');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sales_returns.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('sales_returns.branch_id', $branchId);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->whereIn('sales_returns.warehouse_id', (int) $filters['warehouse_id']);
        }

        if (! empty($filters['product_id'])) {
            $query->where('sales_return_items.product_id', (int) $filters['product_id']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('sales_returns.return_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('sales_returns.return_date', '<=', (string) $filters['to']);
        }

        return $query
            ->selectRaw('sales_return_items.product_id as product_id, COALESCE(SUM(sales_return_items.line_total),0) as amount')
            ->groupBy('sales_return_items.product_id')
            ->get()
            ->map(fn ($row): array => [
                'product_id' => (int) $row->product_id,
                'amount' => $this->money((float) $row->amount),
            ])
            ->all();
    }

    /**
     * Product performance, ranked by net revenue.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byProduct(User $actor, array $filters): array
    {
        $returns = collect($this->returnsByProduct($actor, $filters))->keyBy('product_id');

        return $this->soldScope($actor, $filters)
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->leftJoin('brands', 'brands.id', '=', 'products.brand_id')
            ->selectRaw("products.id as product_id, products.name as product_name, products.sku as sku, COALESCE(categories.name, 'Uncategorised') as category, COALESCE(brands.name, 'Unbranded') as brand, COALESCE(SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)),0) as qty, COALESCE(SUM(sale_items.line_total),0) as gross_revenue, COALESCE(SUM(sale_items.tax_amount),0) as tax, COALESCE(SUM(sale_items.discount),0) as discount, COALESCE(SUM(sale_items.cost_price * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))),0) as cost, COUNT(DISTINCT sales.id) as orders")
            ->groupBy('products.id', 'products.name', 'products.sku', 'categories.name', 'brands.name')
            ->orderByDesc(DB::raw('SUM(sale_items.line_total - sale_items.tax_amount)'))
            ->limit(200)
            ->get()
            ->map(function ($row) use ($returns): array {
                $returned = (float) ($returns->get((int) $row->product_id)['amount'] ?? 0);
                $revenue = (float) $row->gross_revenue - (float) $row->tax - $returned;
                $cost = (float) $row->cost;
                $profit = $revenue - $cost;

                return [
                    'product_id' => (int) $row->product_id,
                    'product_name' => (string) $row->product_name,
                    'sku' => $row->sku,
                    'category' => (string) $row->category,
                    'brand' => (string) $row->brand,
                    'orders' => (int) $row->orders,
                    'qty' => (float) $row->qty,
                    'gross_revenue' => (string) $row->gross_revenue,
                    'discount' => (string) $row->discount,
                    'tax' => (string) $row->tax,
                    'returns' => $this->money($returned),
                    'revenue' => $this->money($revenue),
                    'cost' => $this->money($cost),
                    'profit' => $this->money($profit),
                    'margin' => $revenue > 0 ? round($profit / $revenue * 100, 1) : 0.0,
                ];
            })
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byCategory(User $actor, array $filters): array
    {
        return $this->soldScope($actor, $filters)
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->selectRaw("COALESCE(categories.name, 'Uncategorised') as label, COUNT(DISTINCT sale_items.product_id) as products, COALESCE(SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)),0) as qty, COALESCE(SUM(sale_items.line_total - sale_items.tax_amount),0) as revenue, COALESCE(SUM(sale_items.cost_price * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))),0) as cost")
            ->groupByRaw("COALESCE(categories.name, 'Uncategorised')")
            ->orderByDesc(DB::raw('SUM(sale_items.line_total - sale_items.tax_amount)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => [
                'label' => (string) $row->label,
                'products' => (int) $row->products,
                'qty' => (float) $row->qty,
                'revenue' => (string) $row->revenue,
                'cost' => (string) $row->cost,
                'profit' => $this->money((float) $row->revenue - (float) $row->cost),
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byBrand(User $actor, array $filters): array
    {
        return $this->soldScope($actor, $filters)
            ->leftJoin('brands', 'brands.id', '=', 'products.brand_id')
            ->selectRaw("COALESCE(brands.name, 'Unbranded') as label, COUNT(DISTINCT sale_items.product_id) as products, COALESCE(SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)),0) as qty, COALESCE(SUM(sale_items.line_total - sale_items.tax_amount),0) as revenue, COALESCE(SUM(sale_items.cost_price * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))),0) as cost")
            ->groupByRaw("COALESCE(brands.name, 'Unbranded')")
            ->orderByDesc(DB::raw('SUM(sale_items.line_total - sale_items.tax_amount)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => [
                'label' => (string) $row->label,
                'products' => (int) $row->products,
                'qty' => (float) $row->qty,
                'revenue' => (string) $row->revenue,
                'cost' => (string) $row->cost,
                'profit' => $this->money((float) $row->revenue - (float) $row->cost),
            ])
            ->all();
    }

    /**
     * Units sold and net revenue per period.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function trend(User $actor, array $filters, string $grain = 'day'): array
    {
        $expression = match ($grain) {
            'month' => "DATE_FORMAT(sales.sale_date, '%Y-%m')",
            'week' => "DATE_FORMAT(DATE_SUB(sales.sale_date, INTERVAL (DAYOFWEEK(sales.sale_date)-1) DAY), '%Y-%m-%d')",
            default => 'sales.sale_date',
        };

        return $this->soldScope($actor, $filters)
            ->selectRaw("{$expression} as period, COALESCE(SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)),0) as qty, COALESCE(SUM(sale_items.line_total - sale_items.tax_amount),0) as revenue")
            ->groupByRaw($expression)
            ->orderByRaw($expression)
            ->limit(366)
            ->get()
            ->map(fn ($row): array => [
                'period' => (string) $row->period,
                'qty' => (float) $row->qty,
                'revenue' => (string) $row->revenue,
            ])
            ->all();
    }

    /**
     * Server-paginated product leaderboard.
     *
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator
     */
    public function leaderboard(User $actor, array $filters, int $perPage = 25)
    {
        return $this->soldScope($actor, $filters)
            ->select([
                'products.id',
                'products.name as product_name',
                'products.sku',
                'sale_items.quantity',
                'sale_items.returned_quantity',
                'sale_items.unit_price',
                'sale_items.line_total',
            ])
            ->orderByDesc(DB::raw('sale_items.line_total - sale_items.tax_amount'))
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LazyCollection<int, object>
     */
    public function exportRows(User $actor, array $filters)
    {
        return $this->soldScope($actor, $filters)
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->leftJoin('brands', 'brands.id', '=', 'products.brand_id')
            ->select([
                'products.sku',
                'products.name as product_name',
                'categories.name as category',
                'brands.name as brand',
                'sale_items.quantity',
                'sale_items.returned_quantity',
                'sale_items.unit_price',
                'sale_items.cost_price',
                'sale_items.discount',
                'sale_items.tax_amount',
                'sale_items.line_total',
            ])
            ->orderByDesc(DB::raw('sale_items.line_total - sale_items.tax_amount'))
            ->cursor();
    }

    /**
     * Sale lines in scope. `status` and revenue scope are shared with the P&L
     * so a product figure always ties back to the statement.
     *
     * @param  array<string, mixed>  $filters
     */
    private function soldScope(User $actor, array $filters): QueryBuilder
    {
        $query = DB::table('sale_items')
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->join('products', 'products.id', '=', 'sale_items.product_id');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sale_items.company_id', ReportScope::companyId($actor));
        }

        $query->whereIn('sales.status', ProfitLossReportService::REVENUE_STATUSES);

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('sales.branch_id', $branchId);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->where('sales.warehouse_id', (int) $filters['warehouse_id']);
        }

        if (! empty($filters['category_id'])) {
            $query->where('products.category_id', (int) $filters['category_id']);
        }

        if (! empty($filters['brand_id'])) {
            $query->where('products.brand_id', (int) $filters['brand_id']);
        }

        if (! empty($filters['product_id'])) {
            $query->where('sale_items.product_id', (int) $filters['product_id']);
        }

        if (! empty($filters['search'])) {
            $search = '%'.$filters['search'].'%';
            $query->where(function ($inner) use ($search): void {
                $inner->where('products.name', 'like', $search)
                    ->orWhere('products.sku', 'like', $search)
                    ->orWhere('products.code', 'like', $search);
            });
        }

        if (! empty($filters['from'])) {
            $query->whereDate('sales.sale_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('sales.sale_date', '<=', (string) $filters['to']);
        }

        return $query;
    }

    /**
     * Purchase lines in scope. Uses the invoice cost, never the catalog cost.
     *
     * @param  array<string, mixed>  $filters
     */
    private function purchasedScope(User $actor, array $filters): QueryBuilder
    {
        $query = DB::table('purchase_items')
            ->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')
            ->join('products', 'products.id', '=', 'purchase_items.product_id');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('purchase_items.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('purchases.branch_id', $branchId);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->where('purchases.warehouse_id', (int) $filters['warehouse_id']);
        }

        if (! empty($filters['category_id'])) {
            $query->where('products.category_id', (int) $filters['category_id']);
        }

        if (! empty($filters['brand_id'])) {
            $query->where('products.brand_id', (int) $filters['brand_id']);
        }

        if (! empty($filters['product_id'])) {
            $query->where('purchase_items.product_id', (int) $filters['product_id']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('purchases.purchase_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('purchases.purchase_date', '<=', (string) $filters['to']);
        }

        return $query;
    }

    private function money(float $value): string
    {
        return number_format($value, 2, '.', '');
    }
}
