<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\User;
use App\Support\ReportScope;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Profit & loss, on a cash/management basis.
 *
 * This is NOT a general ledger. There are no ledger accounts, opening
 * balances, accruals, depreciation, fixed assets or tax provisions in this
 * schema, so the figures are a management view over sales, returns, frozen
 * line-item cost and approved expenses. `companies.fiscal_year_start_month`
 * exists but nothing consumes it, so a fiscal calendar is not available.
 *
 * The single most important rule — revenue scope:
 *
 *   `SalesReturnService` flips a fully returned sale to `status = 'returned'`
 *   but leaves `sales.total` at its original value. Revenue MUST therefore
 *   include both 'completed' and 'returned', and then subtract completed
 *   returns. Scoping revenue to 'completed' alone double-counts every fully
 *   returned sale: the revenue is dropped AND the return is subtracted,
 *   producing negative revenue for a sale that nets to exactly zero.
 *   `App\Http\Controllers\DashboardController` had this bug.
 *
 * Cost of goods sold uses `sale_items.cost_price` — the cost frozen onto the
 * line at the moment of sale. It is deliberately NOT `stock_levels.avg_cost`
 * (a current moving average) or `products.cost_price` (a catalog figure);
 * the two cost bases must never be mixed inside one statement.
 */
class ProfitLossReportService
{
    /** Sale states that represent real, non-voided revenue. */
    public const REVENUE_STATUSES = ['completed', 'returned'];

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters): array
    {
        return $this->build($actor, $filters, $filters['from'] ?? null, $filters['to'] ?? null);
    }

    /**
     * Same window, shifted back by its own length, for period-over-period
     * movement. A range of N days is compared against the N days before it.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>|null
     */
    public function previousPeriod(User $actor, array $filters): ?array
    {
        $from = $this->toDate($filters['from'] ?? null);
        $to = $this->toDate($filters['to'] ?? null);

        if ($from === null || $to === null) {
            return null;
        }

        $days = $from->diffInDays($to) + 1;

        return $this->build($actor, $filters, $from->copy()->subDays($days)->toDateString(), $from->copy()->subDay()->toDateString());
    }

    /**
     * Revenue, returns and COGS per period, so the statement can be read as
     * a series rather than a single number.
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

        return $this->revenueScope($actor, $filters)
            ->selectRaw("{$expression} as period, COUNT(*) as orders, COALESCE(SUM(sales.subtotal),0) as gross_sales, COALESCE(SUM(sales.total),0) as net_sales")
            ->groupByRaw($expression)
            ->orderByRaw($expression)
            ->limit(366)
            ->get()
            ->map(fn ($row): array => [
                'period' => (string) $row->period,
                'orders' => (int) $row->orders,
                'gross_sales' => (string) $row->gross_sales,
                'net_sales' => (string) $row->net_sales,
            ])
            ->all();
    }

    /**
     * Approved operating expenses by category. Only `approved` expenses count
     * toward profit; pending and rejected rows are not spend.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function expensesByCategory(User $actor, array $filters): array
    {
        return $this->expenseScope($actor, $filters)
            ->join('expense_categories', 'expense_categories.id', '=', 'expenses.category_id')
            ->selectRaw('expense_categories.name as category, COALESCE(SUM(expenses.amount),0) as amount, COUNT(*) as entries')
            ->groupBy('expense_categories.name')
            ->orderByDesc(DB::raw('SUM(expenses.amount)'))
            ->limit(50)
            ->get()
            ->map(fn ($row): array => [
                'category' => (string) $row->category,
                'amount' => (string) $row->amount,
                'entries' => (int) $row->entries,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function expensesByBranch(User $actor, array $filters): array
    {
        return $this->expenseScope($actor, $filters)
            ->join('branches', 'branches.id', '=', 'expenses.branch_id')
            ->selectRaw('branches.name as branch, COALESCE(SUM(expenses.amount),0) as amount')
            ->groupBy('branches.name')
            ->orderByDesc(DB::raw('SUM(expenses.amount)'))
            ->get()
            ->map(fn ($row): array => ['branch' => (string) $row->branch, 'amount' => (string) $row->amount])
            ->all();
    }

    /**
     * Gross profit by product, for the top movers.
     *
     * Margin is measured on the net-of-tax line: `line_total` includes tax
     * (`line_total = quantity * unit_price - discount + tax_amount`), so tax
     * collected on behalf of the tax authority is not profit.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byProduct(User $actor, array $filters): array
    {
        return $this->revenueScope($actor, $filters)
            ->join('sale_items', 'sale_items.sale_id', '=', 'sales.id')
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->selectRaw('products.id as product_id, products.name as product_name, products.sku as sku, COALESCE(SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)),0) as qty, COALESCE(SUM(sale_items.line_total - sale_items.tax_amount),0) as net_revenue, COALESCE(SUM(sale_items.cost_price * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))),0) as cost')
            ->groupBy('products.id', 'products.name', 'products.sku')
            ->orderByDesc(DB::raw('SUM(sale_items.line_total - sale_items.tax_amount)'))
            ->limit(50)
            ->get()
            ->map(function ($row): array {
                $revenue = (float) $row->net_revenue;
                $cost = (float) $row->cost;
                $profit = $revenue - $cost;

                return [
                    'product_id' => (int) $row->product_id,
                    'product_name' => (string) $row->product_name,
                    'sku' => $row->sku,
                    'qty' => (float) $row->qty,
                    'revenue' => (string) $row->net_revenue,
                    'cost' => (string) $row->cost,
                    'profit' => (string) number_format($profit, 2, '.', ''),
                    'margin' => $revenue > 0 ? round($profit / $revenue * 100, 1) : 0.0,
                ];
            })
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    private function build(User $actor, array $filters, ?string $from, ?string $to): array
    {
        $window = ['from' => $from, 'to' => $to];

        $sale = (clone $this->revenueScope($actor, array_merge($filters, $window)))
            ->selectRaw('COUNT(*) as orders, COALESCE(SUM(sales.subtotal),0) as gross_sales, COALESCE(SUM(sales.total_discount),0) as discount, COALESCE(SUM(sales.total_tax),0) as tax, COALESCE(SUM(sales.total),0) as net_sales, COALESCE(SUM(sales.paid_amount),0) as collected, COALESCE(SUM(sales.due_amount),0) as receivable')
            ->first();

        $returns = (clone $this->returnScope($actor, array_merge($filters, $window)))
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(sales_returns.total),0) as amount, COALESCE(SUM(sales_returns.refunded_amount),0) as refunded, COALESCE(SUM(sales_returns.due_reduction),0) as due_reduced')
            ->first();

        $cogs = (clone $this->revenueScope($actor, array_merge($filters, $window)))
            ->join('sale_items', 'sale_items.sale_id', '=', 'sales.id')
            ->sum(DB::raw('sale_items.cost_price * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))'));

        $expenses = (clone $this->expenseScope($actor, array_merge($filters, $window)))
            ->sum('expenses.amount');

        $netSales = (float) ($sale->net_sales ?? 0);
        $returnsAmount = (float) ($returns->amount ?? 0);
        $netRevenue = $netSales - $returnsAmount;
        $cogsAmount = (float) $cogs;
        $expensesAmount = (float) $expenses;
        $grossProfit = $netRevenue - $cogsAmount;

        return [
            'orders' => (int) ($sale->orders ?? 0),
            'gross_sales' => (string) $sale->gross_sales,
            'discount' => (string) $sale->discount,
            'tax' => (string) $sale->tax,
            'net_sales' => (string) $sale->net_sales,
            'returns_count' => (int) ($returns->count ?? 0),
            'returns' => (string) $returns->amount,
            'refunded' => (string) $returns->refunded,
            'due_reduced' => (string) $returns->due_reduced,
            'net_revenue' => $this->money($netRevenue),
            'collected' => (string) $sale->collected,
            'receivable' => (string) $sale->receivable,
            'cogs' => $this->money($cogsAmount),
            'gross_profit' => $this->money($grossProfit),
            'gross_margin' => $netRevenue > 0 ? round($grossProfit / $netRevenue * 100, 1) : 0.0,
            'expenses' => $this->money($expensesAmount),
            'net_profit' => $this->money($grossProfit - $expensesAmount),
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Sale>
     */
    private function revenueScope(User $actor, array $filters): Builder
    {
        $query = Sale::query()->from('sales');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sales.company_id', ReportScope::companyId($actor));
        }

        $query->whereIn('sales.status', self::REVENUE_STATUSES);

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('sales.branch_id', $branchId);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->where('sales.warehouse_id', (int) $filters['warehouse_id']);
        }

        if (! empty($filters['customer_id'])) {
            $query->where('sales.customer_id', (int) $filters['customer_id']);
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
     * @param  array<string, mixed>  $filters
     * @return Builder<SalesReturn>
     */
    private function returnScope(User $actor, array $filters): Builder
    {
        $query = SalesReturn::query()->from('sales_returns');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sales_returns.company_id', ReportScope::companyId($actor));
        }

        // Draft returns are not yet a fact; cancelled ones were reversed.
        $query->where('sales_returns.status', 'completed');

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('sales_returns.branch_id', $branchId);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('sales_returns.return_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('sales_returns.return_date', '<=', (string) $filters['to']);
        }

        return $query;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Expense>
     */
    private function expenseScope(User $actor, array $filters): Builder
    {
        $query = Expense::query()->from('expenses');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('expenses.company_id', ReportScope::companyId($actor));
        }

        $query->where('expenses.status', 'approved');

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('expenses.branch_id', $branchId);
        }

        if (! empty($filters['category_id'])) {
            $query->where('expenses.category_id', (int) $filters['category_id']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('expenses.expense_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('expenses.expense_date', '<=', (string) $filters['to']);
        }

        return $query;
    }

    private function money(float $value): string
    {
        return number_format($value, 2, '.', '');
    }

    private function toDate(?string $value): ?Carbon
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            return Carbon::parse($value)->startOfDay();
        } catch (\Throwable) {
            return null;
        }
    }
}
