<?php

namespace App\Http\Controllers;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\PaymentAllocation;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SalesReturn;
use App\Models\StockLevel;
use App\Models\StockTransfer;
use App\Models\Supplier;
use App\Services\ProfitLossReportService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Production grocery POS dashboard.
 *
 * All figures are aggregated in the database (no N+1), scoped to the
 * authenticated user's company with an optional branch filter so the
 * dashboard is multi-branch ready.
 *
 * Financial model:
 *   Net Revenue  = completed sales − completed sales returns
 *   COGS         = Σ sale_items.cost_price × (quantity − returned_quantity)
 *   Gross Profit = Net Revenue − COGS
 *   Net Profit   = Gross Profit − approved operating expenses
 */
class DashboardController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $companyId = (int) $user->company_id;

        $branchId = $request->integer('branch_id') ?: null;
        if ($branchId !== null && ! Branch::where('id', $branchId)->where('company_id', $companyId)->exists()) {
            $branchId = null;
        }

        $today = Carbon::today();
        $weekStart = (clone $today)->startOfWeek();
        $monthStart = (clone $today)->startOfMonth();
        $last30Start = (clone $today)->subDays(29);

        [$period, $from, $to, $prevFrom, $prevTo, $periodLabel] = $this->resolvePeriod($request, $today);

        $scope = fn ($query) => $query
            ->where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId));

        // ------------------------------------------------------------------
        // KPI cards: selected period vs previous equivalent period
        // ------------------------------------------------------------------
        $periodSales = $this->saleTotals($companyId, $branchId, $from, $to);
        $prevSales = $this->saleTotals($companyId, $branchId, $prevFrom, $prevTo);

        $periodPurchases = $this->purchaseTotals($companyId, $branchId, $from, $to);
        $prevPurchases = $this->purchaseTotals($companyId, $branchId, $prevFrom, $prevTo);

        $periodExpenses = $this->expenseTotal($companyId, $branchId, $from, $to);
        $prevExpenses = $this->expenseTotal($companyId, $branchId, $prevFrom, $prevTo);

        $periodProfit = $this->profitBreakdown($companyId, $branchId, $from, $to);
        $prevProfit = $this->profitBreakdown($companyId, $branchId, $prevFrom, $prevTo);

        $customersToday = (clone $scope)(Customer::query())
            ->whereBetween('created_at', [(clone $from)->startOfDay()->toDateTimeString(), (clone $to)->endOfDay()->toDateTimeString()])
            ->count();
        $customersTotal = (clone $scope)(Customer::query())
            ->where('is_active', true)
            ->count();

        $productsTotal = (clone $scope)(Product::query())
            ->where('is_active', true)
            ->count();
        $lowStockAll = $this->lowStockQuery($companyId, $branchId);
        $lowStockCount = $lowStockAll->count();
        $outOfStockAll = $this->outOfStockQuery($companyId, $branchId);

        // ------------------------------------------------------------------
        // Charts
        // ------------------------------------------------------------------
        $salesTrend = $this->dailySeries($companyId, $branchId, $last30Start, $today);
        $salesVsPurchases = $this->monthlyComparison($companyId, $branchId, $today);
        $customerGrowth = $this->customerGrowth($companyId, $branchId, (clone $today)->subDays(13), $today);

        // ------------------------------------------------------------------
        // Lists & summaries
        // ------------------------------------------------------------------
        $paymentSummary = $this->paymentSummary($companyId, $branchId, $today);
        $topProducts = $this->topProducts($companyId, $branchId, $last30Start, $today);
        $lowStock = $lowStockAll->take(8)->values()->all();
        $outOfStock = $outOfStockAll->take(6)->values()->all();
        $recentSales = $this->recentSales($companyId, $branchId);
        $recentPurchases = $this->recentPurchases($companyId, $branchId);
        $inventory = $this->inventorySummary($companyId, $branchId, $today, $outOfStockAll->count());
        $customerOverview = $this->customerOverview($companyId, $branchId, $today, $monthStart);
        $supplierOverview = $this->supplierOverview($companyId, $branchId, $today, $monthStart);
        $profit = [
            'today' => $this->profitBreakdown($companyId, $branchId, $today, $today),
            'week' => $this->profitBreakdown($companyId, $branchId, $weekStart, $today),
            'month' => $this->profitBreakdown($companyId, $branchId, $monthStart, $today),
        ];
        $expenseSummary = $this->expenseSummary($companyId, $branchId, $today, $monthStart);

        $branches = Branch::where('company_id', $companyId)
            ->where('is_active', true)
            ->orderBy('is_main', 'desc')
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'is_main']);

        return Inertia::render('dashboard', [
            'filters' => [
                'branch_id' => $branchId,
                'branches' => $branches,
                'date' => $today->toDateString(),
                'period' => $period,
                'period_label' => $periodLabel,
                'start_date' => $from->toDateString(),
                'end_date' => $to->toDateString(),
            ],
            'stats' => [
                'sales' => [
                    'today' => $periodSales['total'],
                    'invoices' => $periodSales['count'],
                    'previous' => $prevSales['total'],
                    'change' => $this->percentChange($periodSales['total'], $prevSales['total']),
                ],
                'purchases' => [
                    'today' => $periodPurchases['total'],
                    'invoices' => $periodPurchases['count'],
                    'previous' => $prevPurchases['total'],
                    'change' => $this->percentChange($periodPurchases['total'], $prevPurchases['total']),
                ],
                'profit' => [
                    'today' => $periodProfit['gross_profit'],
                    'margin' => $periodProfit['gross_margin'],
                    'previous' => $prevProfit['gross_profit'],
                    'change' => $this->percentChange($periodProfit['gross_profit'], $prevProfit['gross_profit']),
                ],
                'expenses' => [
                    'today' => $periodExpenses,
                    'previous' => $prevExpenses,
                    'change' => $this->percentChange($periodExpenses, $prevExpenses),
                ],
                'customers' => [
                    'total' => $customersTotal,
                    'new_today' => $customersToday,
                ],
                'products' => [
                    'total' => $productsTotal,
                    'low_stock' => $lowStockCount,
                ],
            ],
            'salesTrend' => $salesTrend,
            'salesVsPurchases' => $salesVsPurchases,
            'paymentSummary' => $paymentSummary,
            'topProducts' => $topProducts,
            'lowStock' => $lowStock,
            'outOfStock' => $outOfStock,
            'recentSales' => $recentSales,
            'recentPurchases' => $recentPurchases,
            'inventory' => $inventory,
            'customerOverview' => $customerOverview,
            'supplierOverview' => $supplierOverview,
            'profitOverview' => $profit,
            'expenseSummary' => $expenseSummary,
            'customerGrowth' => $customerGrowth,
        ]);
    }

    /**
     * Resolve the dashboard period from the request.
     *
     * Returns [period, from, to, prevFrom, prevTo, label] where the prev
     * range is the immediately preceding equivalent range used for the
     * "vs previous period" comparison on KPI cards.
     *
     * @return array{string, Carbon, Carbon, Carbon, Carbon, string}
     */
    private function resolvePeriod(Request $request, Carbon $today): array
    {
        $period = (string) $request->query('period', 'today');

        $yesterday = (clone $today)->subDay();
        $monthStart = (clone $today)->startOfMonth();
        $yearStart = (clone $today)->startOfYear();

        switch ($period) {
            case 'yesterday':
                return ['yesterday', $yesterday, (clone $yesterday), (clone $yesterday)->subDay(), (clone $yesterday)->subDay(), 'Yesterday'];
            case 'last_7_days':
                $from = (clone $today)->subDays(6);
                $prevTo = (clone $from)->subDay();
                $prevFrom = (clone $prevTo)->subDays(6);

                return ['last_7_days', $from, (clone $today), $prevFrom, $prevTo, 'Last 7 Days'];
            case 'last_30_days':
                $from = (clone $today)->subDays(29);
                $prevTo = (clone $from)->subDay();
                $prevFrom = (clone $prevTo)->subDays(29);

                return ['last_30_days', $from, (clone $today), $prevFrom, $prevTo, 'Last 30 Days'];
            case 'this_month':
                $prevTo = (clone $monthStart)->subDay();
                $prevFrom = (clone $prevTo)->startOfMonth();

                return ['this_month', $monthStart, (clone $today), $prevFrom, $prevTo, 'This Month'];
            case 'last_month':
                $from = (clone $today)->subMonth()->startOfMonth();
                $to = (clone $from)->endOfMonth();
                $prevTo = (clone $from)->subDay();
                $prevFrom = (clone $prevTo)->startOfMonth();

                return ['last_month', $from, $to, $prevFrom, $prevTo, 'Last Month'];
            case 'this_year':
                $prevFrom = (clone $yearStart)->subYear();
                $prevTo = (clone $today)->subYear();

                return ['this_year', $yearStart, (clone $today), $prevFrom, $prevTo, 'This Year'];
            case 'custom':
                $from = $this->parseDate($request->query('start_date')) ?? (clone $today);
                $to = $this->parseDate($request->query('end_date')) ?? (clone $today);
                if ($from->gt($to)) {
                    [$from, $to] = [$to, $from];
                }
                // Cap custom ranges at 366 days to keep aggregations cheap.
                if ($from->diffInDays($to) > 365) {
                    $from = (clone $to)->subDays(365);
                }
                $length = $from->diffInDays($to);
                $prevTo = (clone $from)->subDay();
                $prevFrom = (clone $prevTo)->subDays($length);

                return ['custom', $from, $to, $prevFrom, $prevTo, 'Custom Range'];
            case 'today':
            default:
                return ['today', (clone $today), (clone $today), $yesterday, (clone $yesterday), 'Today'];
        }
    }

    private function parseDate(mixed $value): ?Carbon
    {
        if (! is_string($value) || $value === '') {
            return null;
        }

        try {
            return Carbon::parse($value)->startOfDay();
        } catch (\Throwable) {
            return null;
        }
    }

    /** Completed (non-cancelled) sales totals for a date range. */
    private function saleTotals(int $companyId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $row = Sale::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereBetween('sale_date', [$from->toDateString(), $to->toDateString()])
            ->selectRaw('COALESCE(SUM(total), 0) as total, COUNT(*) as count')
            ->first();

        return ['total' => (float) $row->total, 'count' => (int) $row->count];
    }

    /** Purchase totals for a date range. */
    private function purchaseTotals(int $companyId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $row = Purchase::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->whereBetween('purchase_date', [$from->toDateString(), $to->toDateString()])
            ->selectRaw('COALESCE(SUM(total), 0) as total, COUNT(*) as count')
            ->first();

        return ['total' => (float) $row->total, 'count' => (int) $row->count];
    }

    /** Approved operating expenses for a date range. */
    private function expenseTotal(int $companyId, ?int $branchId, Carbon $from, Carbon $to): float
    {
        return (float) Expense::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'approved')
            ->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()])
            ->sum('amount');
    }

    /**
     * Revenue − returns − COGS = gross profit; minus expenses = net profit.
     */
    private function profitBreakdown(int $companyId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $fromDate = $from->toDateString();
        $toDate = $to->toDateString();

        // Scope note: a fully returned sale keeps `status = 'returned'` and
        // its original `total`. Revenue must therefore include it and then
        // subtract the completed return, otherwise revenue is dropped AND the
        // return subtracted, netting to a spurious loss on a sale that is
        // worth exactly zero. Kept identical to ProfitLossReportService so
        // the dashboard and the P&L statement can never disagree.
        $revenue = (float) Sale::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ProfitLossReportService::REVENUE_STATUSES)
            ->whereBetween('sale_date', [$fromDate, $toDate])
            ->sum('total');

        $returns = (float) SalesReturn::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereBetween('return_date', [$fromDate, $toDate])
            ->sum('total');

        $cogs = (float) SaleItem::where('sale_items.company_id', $companyId)
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->when($branchId !== null, fn ($q) => $q->where('sales.branch_id', $branchId))
            ->whereIn('sales.status', ProfitLossReportService::REVENUE_STATUSES)
            ->whereBetween('sales.sale_date', [$fromDate, $toDate])
            ->whereNull('sales.deleted_at')
            ->sum(DB::raw('sale_items.cost_price * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))'));

        $expenses = $this->expenseTotal($companyId, $branchId, $from, $to);

        $netRevenue = $revenue - $returns;
        $grossProfit = $netRevenue - $cogs;

        return [
            'revenue' => round($revenue, 2),
            'returns' => round($returns, 2),
            'net_revenue' => round($netRevenue, 2),
            'cogs' => round($cogs, 2),
            'gross_profit' => round($grossProfit, 2),
            'gross_margin' => $netRevenue > 0 ? round($grossProfit / $netRevenue * 100, 1) : 0,
            'expenses' => round($expenses, 2),
            'net_profit' => round($grossProfit - $expenses, 2),
        ];
    }

    /** Daily sales / purchase / expense series (zero-filled in PHP). */
    private function dailySeries(int $companyId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $fromDate = $from->toDateString();
        $toDate = $to->toDateString();

        $sales = Sale::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereBetween('sale_date', [$fromDate, $toDate])
            ->groupBy('sale_date')
            ->selectRaw('sale_date as d, SUM(total) as total, COUNT(*) as transactions')
            ->pluck('total', 'd')
            ->map(fn ($v) => (float) $v)
            ->all();

        $saleCounts = Sale::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereBetween('sale_date', [$fromDate, $toDate])
            ->groupBy('sale_date')
            ->selectRaw('sale_date as d, COUNT(*) as transactions')
            ->pluck('transactions', 'd')
            ->map(fn ($v) => (int) $v)
            ->all();

        $purchases = Purchase::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->whereBetween('purchase_date', [$fromDate, $toDate])
            ->groupBy('purchase_date')
            ->selectRaw('purchase_date as d, SUM(total) as total')
            ->pluck('total', 'd')
            ->map(fn ($v) => (float) $v)
            ->all();

        $expenses = Expense::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'approved')
            ->whereBetween('expense_date', [$fromDate, $toDate])
            ->groupBy('expense_date')
            ->selectRaw('expense_date as d, SUM(amount) as total')
            ->pluck('total', 'd')
            ->map(fn ($v) => (float) $v)
            ->all();

        $series = [];
        for ($date = (clone $from); $date->lte($to); $date->addDay()) {
            $key = $date->toDateString();
            $series[] = [
                'date' => $key,
                'label' => $date->format('d M'),
                'sales' => round($sales[$key] ?? 0, 2),
                'transactions' => $saleCounts[$key] ?? 0,
                'purchases' => round($purchases[$key] ?? 0, 2),
                'expenses' => round($expenses[$key] ?? 0, 2),
            ];
        }

        return $series;
    }

    /** Monthly sales vs purchases for the current year. */
    private function monthlyComparison(int $companyId, ?int $branchId, Carbon $today): array
    {
        $year = $today->year;

        $sales = Sale::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereYear('sale_date', $year)
            ->groupByRaw('MONTH(sale_date)')
            ->selectRaw('MONTH(sale_date) as m, SUM(total) as total')
            ->pluck('total', 'm')
            ->map(fn ($v) => (float) $v)
            ->all();

        $purchases = Purchase::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->whereYear('purchase_date', $year)
            ->groupByRaw('MONTH(purchase_date)')
            ->selectRaw('MONTH(purchase_date) as m, SUM(total) as total')
            ->pluck('total', 'm')
            ->map(fn ($v) => (float) $v)
            ->all();

        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        $series = [];
        $maxMonth = (int) $today->month;
        for ($m = 1; $m <= $maxMonth; $m++) {
            $s = round($sales[$m] ?? 0, 2);
            $p = round($purchases[$m] ?? 0, 2);
            $series[] = [
                'month' => $months[$m - 1],
                'sales' => $s,
                'purchases' => $p,
                'margin' => round($s - $p, 2),
            ];
        }

        return $series;
    }

    /** Today's collection split by payment method + credit sales + refunds. */
    private function paymentSummary(int $companyId, ?int $branchId, Carbon $day): array
    {
        $date = $day->toDateString();
        $saleMorph = Sale::class;

        $rows = PaymentAllocation::where('payment_allocations.company_id', $companyId)
            ->join('payments', 'payments.id', '=', 'payment_allocations.payment_id')
            ->join('sales', 'sales.id', '=', 'payment_allocations.allocatable_id')
            ->when($branchId !== null, fn ($q) => $q->where('sales.branch_id', $branchId))
            ->where('payment_allocations.allocatable_type', $saleMorph)
            ->where('sales.status', 'completed')
            ->whereDate('sales.sale_date', $date)
            ->where('payments.status', 'completed')
            ->whereNull('payments.deleted_at')
            ->whereNull('sales.deleted_at')
            ->groupBy('payments.payment_method')
            ->selectRaw('payments.payment_method as method, SUM(payment_allocations.amount) as total')
            ->get();

        $byMethod = [];
        foreach ($rows as $row) {
            $byMethod[$row->method ?? 'other'] = (float) $row->total;
        }

        $credit = (float) Sale::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereDate('sale_date', $date)
            ->where('due_amount', '>', 0)
            ->sum('due_amount');

        $refunds = (float) SalesReturn::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereDate('return_date', $date)
            ->sum('refund_amount');

        $invoices = (int) Sale::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'completed')
            ->whereDate('sale_date', $date)
            ->count();

        return [
            'invoices' => $invoices,
            'cash' => round($byMethod['cash'] ?? 0, 2),
            'card' => round($byMethod['card'] ?? 0, 2),
            'bank' => round($byMethod['bank'] ?? 0, 2),
            'mobile' => round($byMethod['mobile'] ?? 0, 2),
            'gift_card' => round($byMethod['gift_card'] ?? 0, 2),
            'store_credit' => round($byMethod['store_credit'] ?? 0, 2),
            'other' => round($byMethod['other'] ?? 0, 2),
            'credit' => round($credit, 2),
            'refunds' => round($refunds, 2),
        ];
    }

    /** Top products by revenue with current vs previous period trend (single query). */
    private function topProducts(int $companyId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $fromDate = $from->toDateString();
        $toDate = $to->toDateString();
        $midpoint = (clone $from)->addDays((int) ($from->diffInDays($to) / 2))->toDateString();

        return SaleItem::where('sale_items.company_id', $companyId)
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->when($branchId !== null, fn ($q) => $q->where('sales.branch_id', $branchId))
            ->where('sales.status', 'completed')
            ->whereBetween('sales.sale_date', [$fromDate, $toDate])
            ->whereNull('sales.deleted_at')
            ->groupBy('products.id', 'products.name', 'products.sku', 'products.image', 'categories.name')
            ->selectRaw('products.id, products.name, products.sku, products.image, categories.name as category')
            ->selectRaw('SUM(sale_items.quantity - COALESCE(sale_items.returned_quantity, 0)) as qty')
            ->selectRaw('SUM(sale_items.line_total) as revenue')
            ->selectRaw('SUM((sale_items.unit_price - sale_items.cost_price) * (sale_items.quantity - COALESCE(sale_items.returned_quantity, 0))) as profit')
            ->selectRaw('SUM(CASE WHEN sales.sale_date >= ? THEN sale_items.line_total ELSE 0 END) as recent_revenue', [$midpoint])
            ->selectRaw('SUM(CASE WHEN sales.sale_date < ? THEN sale_items.line_total ELSE 0 END) as prev_revenue', [$midpoint])
            ->orderByDesc('revenue')
            ->limit(8)
            ->get()
            ->map(fn ($row) => [
                'id' => $row->id,
                'name' => $row->name,
                'sku' => $row->sku,
                'image' => $row->image,
                'category' => $row->category,
                'qty' => (float) $row->qty,
                'revenue' => round((float) $row->revenue, 2),
                'profit' => round((float) $row->profit, 2),
                'trend' => $this->percentChange((float) $row->recent_revenue, (float) $row->prev_revenue),
            ])
            ->all();
    }

    /** Active products with aggregated stock at or below reorder level (but > 0). */
    private function lowStockQuery(int $companyId, ?int $branchId)
    {
        return Product::where('products.company_id', $companyId)
            ->where('products.is_active', true)
            ->leftJoin('stock_levels', function ($join) use ($companyId, $branchId) {
                $join->on('stock_levels.product_id', '=', 'products.id')
                    ->where('stock_levels.company_id', $companyId);
                if ($branchId !== null) {
                    $join->where('stock_levels.branch_id', $branchId);
                }
            })
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->groupBy('products.id', 'products.name', 'products.sku', 'products.reorder_level', 'products.min_stock', 'categories.name')
            ->selectRaw('products.id, products.name, products.sku, products.reorder_level, products.min_stock, categories.name as category')
            ->selectRaw('COALESCE(SUM(stock_levels.quantity), 0) as stock')
            ->havingRaw('COALESCE(SUM(stock_levels.quantity), 0) > 0')
            ->havingRaw('COALESCE(SUM(stock_levels.quantity), 0) <= products.reorder_level')
            ->orderBy('stock')
            ->get()
            ->map(fn ($row) => [
                'id' => $row->id,
                'name' => $row->name,
                'sku' => $row->sku,
                'category' => $row->category,
                'stock' => (float) $row->stock,
                'min_stock' => (float) $row->min_stock,
                'reorder_level' => (float) $row->reorder_level,
                'status' => ((float) $row->stock <= (float) $row->min_stock) ? 'critical' : 'low',
            ]);
    }

    /** Active products with zero aggregated stock. */
    private function outOfStockQuery(int $companyId, ?int $branchId)
    {
        return Product::where('products.company_id', $companyId)
            ->where('products.is_active', true)
            ->leftJoin('stock_levels', function ($join) use ($companyId, $branchId) {
                $join->on('stock_levels.product_id', '=', 'products.id')
                    ->where('stock_levels.company_id', $companyId);
                if ($branchId !== null) {
                    $join->where('stock_levels.branch_id', $branchId);
                }
            })
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->leftJoin('purchases as last_po', function ($join) use ($companyId) {
                $join->on('last_po.id', '=', DB::raw('(SELECT MAX(p2.id) FROM purchases p2 JOIN purchase_items pi2 ON pi2.purchase_id = p2.id WHERE pi2.product_id = products.id AND p2.company_id = '.$companyId.' AND p2.deleted_at IS NULL)'));
            })
            ->groupBy('products.id', 'products.name', 'products.sku', 'categories.name', 'last_po.purchase_date')
            ->selectRaw('products.id, products.name, products.sku, categories.name as category, MAX(last_po.purchase_date) as last_purchase_date')
            ->selectRaw('COALESCE(SUM(stock_levels.quantity), 0) as stock')
            ->havingRaw('COALESCE(SUM(stock_levels.quantity), 0) <= 0')
            ->orderBy('products.name')
            ->get()
            ->map(fn ($row) => [
                'id' => $row->id,
                'name' => $row->name,
                'sku' => $row->sku,
                'category' => $row->category,
                'last_purchase_date' => $row->last_purchase_date,
            ]);
    }

    /** Latest sales with customer + cashier, plus primary payment method (2 queries). */
    private function recentSales(int $companyId, ?int $branchId): array
    {
        $sales = Sale::where('sales.company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('sales.branch_id', $branchId))
            ->where('sales.status', '!=', 'cancelled')
            ->with(['customer:id,name', 'cashier:id,name'])
            ->orderByDesc('sales.created_at')
            ->limit(8)
            ->get(['sales.id', 'sales.sale_no', 'sales.sale_date', 'sales.created_at', 'sales.status', 'sales.payment_status', 'sales.total', 'sales.total_items_count', 'sales.customer_id', 'sales.cashier_id']);

        $methods = PaymentAllocation::where('payment_allocations.company_id', $companyId)
            ->where('payment_allocations.allocatable_type', Sale::class)
            ->whereIn('payment_allocations.allocatable_id', $sales->pluck('id'))
            ->join('payments', 'payments.id', '=', 'payment_allocations.payment_id')
            ->whereNull('payments.deleted_at')
            ->selectRaw('payment_allocations.allocatable_id as sale_id, payments.payment_method as method, SUM(payment_allocations.amount) as total')
            ->groupBy('payment_allocations.allocatable_id', 'payments.payment_method')
            ->get()
            ->groupBy('sale_id');

        return $sales->map(function ($sale) use ($methods) {
            $saleMethods = $methods->get($sale->id, collect());
            $primary = $saleMethods->sortByDesc('total')->first();

            return [
                'id' => $sale->id,
                'invoice_no' => $sale->sale_no,
                'customer' => $sale->customer?->name ?? 'Walk-in',
                'cashier' => $sale->cashier?->name ?? '—',
                'items' => (int) $sale->total_items_count,
                'total' => (float) $sale->total,
                'payment_method' => $primary ? $this->paymentLabel($primary->method) : '—',
                'status' => $this->saleStatus($sale),
                'date' => $sale->created_at?->format('Y-m-d H:i'),
            ];
        })->all();
    }

    private function recentPurchases(int $companyId, ?int $branchId): array
    {
        return Purchase::where('purchases.company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('purchases.branch_id', $branchId))
            ->with(['supplier:id,name'])
            ->withCount('items')
            ->orderByDesc('purchases.created_at')
            ->limit(8)
            ->get(['purchases.id', 'purchases.purchase_no', 'purchases.purchase_date', 'purchases.total', 'purchases.paid_amount', 'purchases.supplier_id'])
            ->map(fn ($purchase) => [
                'id' => $purchase->id,
                'invoice_no' => $purchase->purchase_no,
                'supplier' => $purchase->supplier?->name ?? '—',
                'date' => $purchase->purchase_date?->format('Y-m-d'),
                'items' => $purchase->items_count,
                'total' => (float) $purchase->total,
                'payment_status' => $this->purchasePaymentStatus((float) $purchase->total, (float) $purchase->paid_amount),
            ])
            ->all();
    }

    private function inventorySummary(int $companyId, ?int $branchId, Carbon $today, int $outOfStockCount): array
    {
        $levels = StockLevel::where('stock_levels.company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('stock_levels.branch_id', $branchId))
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->where('products.is_active', true)
            ->whereNull('products.deleted_at')
            ->groupBy('stock_levels.product_id', 'products.price', 'products.reorder_level')
            ->selectRaw('stock_levels.product_id')
            ->selectRaw('SUM(stock_levels.quantity) as qty, SUM(stock_levels.quantity * stock_levels.avg_cost) as cost_value')
            ->selectRaw('SUM(stock_levels.quantity) * products.price as selling_value')
            ->selectRaw('SUM(stock_levels.quantity) <= products.reorder_level as is_low')
            ->selectRaw('SUM(stock_levels.quantity) <= 0 as is_out')
            ->get();

        $expiring = (int) Batch::where('company_id', $companyId)
            ->when($branchId !== null, function ($q) use ($branchId) {
                $q->whereHas('warehouse', fn ($w) => $w->where('branch_id', $branchId));
            })
            ->where('status', 'active')
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '<=', (clone $today)->addDays(30)->toDateString())
            ->where('remaining_qty', '>', 0)
            ->count();

        return [
            'total_products' => (int) Product::where('company_id', $companyId)->where('is_active', true)->count(),
            'total_qty' => round((float) $levels->sum('qty'), 2),
            'cost_value' => round((float) $levels->sum('cost_value'), 2),
            'selling_value' => round((float) $levels->sum('selling_value'), 2),
            'low_stock' => (int) $levels->where('is_low', true)->where('is_out', false)->count(),
            'out_of_stock' => $outOfStockCount,
            'expiring_soon' => $expiring,
            'in_transit_transfers' => (int) StockTransfer::where('company_id', $companyId)
                ->whereIn('status', ['in_transit', 'partial'])
                ->when($branchId !== null, fn ($q) => $q->where(fn ($q) => $q->where('from_branch_id', $branchId)->orWhere('to_branch_id', $branchId)))
                ->count(),
        ];
    }

    private function customerOverview(int $companyId, ?int $branchId, Carbon $today, Carbon $monthStart): array
    {
        $base = fn () => Customer::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId));

        return [
            'total' => (clone $base())->where('is_active', true)->count(),
            'new_month' => (clone $base())->whereDate('created_at', '>=', $monthStart->toDateString())->count(),
            'active' => (clone $base())->where('is_active', true)->whereNotNull('last_visit_at')->whereDate('last_visit_at', '>=', (clone $today)->subDays(30)->toDateString())->count(),
            'credit_customers' => (clone $base())->where('current_balance', '>', 0)->count(),
            'receivable' => round((float) (clone $base())->where('current_balance', '>', 0)->sum('current_balance'), 2),
        ];
    }

    private function supplierOverview(int $companyId, ?int $branchId, Carbon $today, Carbon $monthStart): array
    {
        $base = fn () => Supplier::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId));

        return [
            'total' => (clone $base())->count(),
            'active' => (clone $base())->where('is_active', true)->count(),
            'payable' => round((float) (clone $base())->where('current_balance', '>', 0)->sum('current_balance'), 2),
            'purchase_month' => round((float) Purchase::where('company_id', $companyId)
                ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
                ->whereDate('purchase_date', '>=', $monthStart->toDateString())
                ->sum('total'), 2),
        ];
    }

    private function expenseSummary(int $companyId, ?int $branchId, Carbon $today, Carbon $monthStart): array
    {
        $byCategory = Expense::where('expenses.company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('expenses.branch_id', $branchId))
            ->where('expenses.status', 'approved')
            ->whereDate('expenses.expense_date', '>=', $monthStart->toDateString())
            ->join('expense_categories', 'expense_categories.id', '=', 'expenses.category_id')
            ->groupBy('expense_categories.id', 'expense_categories.name')
            ->selectRaw('expense_categories.name as name, SUM(expenses.amount) as total')
            ->orderByDesc('total')
            ->limit(6)
            ->get()
            ->map(fn ($row) => ['name' => $row->name, 'total' => round((float) $row->total, 2)])
            ->all();

        return [
            'today' => round($this->expenseTotal($companyId, $branchId, $today, $today), 2),
            'month' => round($this->expenseTotal($companyId, $branchId, $monthStart, $today), 2),
            'by_category' => $byCategory,
        ];
    }

    private function customerGrowth(int $companyId, ?int $branchId, Carbon $from, Carbon $to): array
    {
        $counts = Customer::where('company_id', $companyId)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->whereDate('created_at', '>=', $from->toDateString())
            ->groupBy(DB::raw('DATE(created_at)'))
            ->selectRaw('DATE(created_at) as d, COUNT(*) as c')
            ->pluck('c', 'd')
            ->map(fn ($v) => (int) $v)
            ->all();

        $series = [];
        for ($date = (clone $from); $date->lte($to); $date->addDay()) {
            $key = $date->toDateString();
            $series[] = ['date' => $key, 'label' => $date->format('d M'), 'new' => $counts[$key] ?? 0];
        }

        return $series;
    }

    private function saleStatus(Sale $sale): string
    {
        return match ($sale->status) {
            'cancelled' => 'cancelled',
            'returned' => 'returned',
            'hold' => 'hold',
            default => match ($sale->payment_status) {
                'paid' => 'paid',
                'partial' => 'partial',
                'overpaid' => 'paid',
                default => 'credit',
            },
        };
    }

    private function purchasePaymentStatus(float $total, float $paid): string
    {
        if ($paid <= 0) {
            return 'unpaid';
        }

        return $paid >= $total ? 'paid' : 'partial';
    }

    private function paymentLabel(?string $method): string
    {
        return match ($method) {
            'cash' => 'Cash',
            'card' => 'Card',
            'bank' => 'Bank',
            'mobile' => 'Mobile',
            'gift_card' => 'Gift Card',
            'store_credit' => 'Store Credit',
            default => 'Other',
        };
    }

    private function percentChange(float $current, float $previous): float
    {
        if ($previous == 0) {
            return $current > 0 ? 100.0 : 0.0;
        }

        return round(($current - $previous) / abs($previous) * 100, 1);
    }
}
