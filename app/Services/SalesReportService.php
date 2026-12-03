<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\Quotation;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\User;
use App\Support\ReportScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Sales reporting — every aggregate runs in the database, never in React.
 * Cancelled sales and cancelled returns are always excluded; fully and
 * partially returned sales stay in gross figures with returns netted
 * separately so "gross vs net" stays reconcilable.
 */
class SalesReportService
{
    /** @param array<string, mixed> $filters */
    public function summary(User $actor, array $filters): array
    {
        $sales = $this->scopedSales($actor, $filters);
        $returns = $this->scopedReturns($actor, $filters);

        $saleRow = (clone $sales)
            ->selectRaw('COUNT(*) as orders, COALESCE(SUM(subtotal),0) as gross, COALESCE(SUM(total_discount),0) as discount, COALESCE(SUM(total_tax),0) as tax, COALESCE(SUM(total),0) as net, COALESCE(SUM(paid_amount),0) as paid, COALESCE(SUM(due_amount),0) as due, COALESCE(SUM(total_items_count),0) as line_count')
            ->first();

        $returnRow = (clone $returns)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(total),0) as amount, COALESCE(SUM(refund_amount),0) as refunded')
            ->first();

        $itemsSold = (clone $sales)
            ->join('sale_items', 'sale_items.sale_id', '=', 'sales.id')
            ->sum('sale_items.quantity');

        return [
            'orders' => (int) ($saleRow->orders ?? 0),
            'lines' => (int) ($saleRow->line_count ?? 0),
            'items_sold' => (float) ($itemsSold ?? 0),
            'gross_sales' => (string) ($saleRow->gross ?? '0.00'),
            'discount' => (string) ($saleRow->discount ?? '0.00'),
            'tax' => (string) ($saleRow->tax ?? '0.00'),
            'net_sales' => (string) ($saleRow->net ?? '0.00'),
            'paid' => (string) ($saleRow->paid ?? '0.00'),
            'due' => (string) ($saleRow->due ?? '0.00'),
            'returns_count' => (int) ($returnRow->count ?? 0),
            'returns_amount' => (string) ($returnRow->amount ?? '0.00'),
            'refunded' => (string) ($returnRow->refunded ?? '0.00'),
            'net_revenue' => bcsub((string) ($saleRow->net ?? 0), (string) ($returnRow->amount ?? 0), 2),
        ];
    }

    /**
     * The immediately preceding period of the same length, so the page can
     * show "vs previous period" deltas without the client guessing the range.
     *
     * @param  array<string, mixed>  $filters
     * @return array{from:string,to:string,length:int,summary:array<string,mixed>}|null
     */
    public function comparison(User $actor, array $filters): ?array
    {
        if (empty($filters['from']) || empty($filters['to'])) {
            return null;
        }

        $from = Carbon::parse((string) $filters['from'])->startOfDay();
        $to = Carbon::parse((string) $filters['to'])->startOfDay();

        if ($to->lessThan($from)) {
            return null;
        }

        $length = (int) $from->diffInDays($to) + 1;
        $previousTo = $from->copy()->subDay();
        $previousFrom = $previousTo->copy()->subDays($length - 1);

        return [
            'from' => $previousFrom->toDateString(),
            'to' => $previousTo->toDateString(),
            'length' => $length,
            'summary' => $this->summary($actor, array_merge($filters, [
                'from' => $previousFrom->toDateString(),
                'to' => $previousTo->toDateString(),
            ])),
        ];
    }

    /** @param array<string, mixed> $filters */
    public function byDate(User $actor, array $filters, string $grain = 'day'): array
    {
        $expression = match ($grain) {
            'month' => "DATE_FORMAT(sales.sale_date, '%Y-%m')",
            'week' => "DATE_FORMAT(DATE_SUB(sales.sale_date, INTERVAL (DAYOFWEEK(sales.sale_date)-1) DAY), '%Y-%m-%d')",
            default => 'sales.sale_date',
        };

        return $this->scopedSales($actor, $filters)
            ->selectRaw("{$expression} as period, COUNT(*) as orders, COALESCE(SUM(sales.total),0) as net, COALESCE(SUM(sales.paid_amount),0) as paid, COALESCE(SUM(sales.due_amount),0) as due")
            ->groupByRaw($expression)
            ->orderByRaw($expression)
            ->limit(366)
            ->get()
            ->map(fn ($row): array => [
                'period' => (string) $row->period,
                'orders' => (int) $row->orders,
                'net' => (string) $row->net,
                'paid' => (string) $row->paid,
                'due' => (string) $row->due,
            ])
            ->all();
    }

    /** @param array<string, mixed> $filters */
    public function byProduct(User $actor, array $filters, int $limit = 50): array
    {
        return $this->scopedSales($actor, $filters)
            ->join('sale_items', 'sale_items.sale_id', '=', 'sales.id')
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->selectRaw('products.id as product_id, products.name as product_name, products.sku as sku, COALESCE(SUM(sale_items.quantity),0) as qty, COALESCE(SUM(sale_items.line_total),0) as net, COALESCE(SUM(sale_items.discount),0) as discount, COALESCE(SUM(sale_items.tax_amount),0) as tax')
            ->groupBy('products.id', 'products.name', 'products.sku')
            ->orderByDesc(DB::raw('SUM(sale_items.line_total)'))
            ->limit($limit)
            ->get()
            ->map(fn ($row): array => [
                'product_id' => (int) $row->product_id,
                'product_name' => (string) $row->product_name,
                'sku' => $row->sku,
                'qty' => (float) $row->qty,
                'net' => (string) $row->net,
                'discount' => (string) $row->discount,
                'tax' => (string) $row->tax,
            ])
            ->all();
    }

    /** @param array<string, mixed> $filters */
    public function byCategory(User $actor, array $filters): array
    {
        return $this->scopedSales($actor, $filters)
            ->join('sale_items', 'sale_items.sale_id', '=', 'sales.id')
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->selectRaw("COALESCE(categories.name, 'Uncategorized') as category, COALESCE(SUM(sale_items.quantity),0) as qty, COALESCE(SUM(sale_items.line_total),0) as net")
            ->groupByRaw("COALESCE(categories.name, 'Uncategorized')")
            ->orderByDesc(DB::raw('SUM(sale_items.line_total)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => ['category' => (string) $row->category, 'qty' => (float) $row->qty, 'net' => (string) $row->net])
            ->all();
    }

    /** @param array<string, mixed> $filters */
    public function byCustomer(User $actor, array $filters, int $limit = 50): array
    {
        return $this->scopedSales($actor, $filters)
            ->leftJoin('customers', 'customers.id', '=', 'sales.customer_id')
            ->selectRaw("COALESCE(customers.name, 'Walk-in') as customer, COUNT(*) as orders, COALESCE(SUM(sales.total),0) as net, COALESCE(SUM(sales.paid_amount),0) as paid, COALESCE(SUM(sales.due_amount),0) as due")
            ->groupBy('sales.customer_id', 'customers.name')
            ->orderByDesc(DB::raw('SUM(sales.total)'))
            ->limit($limit)
            ->get()
            ->map(fn ($row): array => [
                'customer' => (string) $row->customer,
                'orders' => (int) $row->orders,
                'net' => (string) $row->net,
                'paid' => (string) $row->paid,
                'due' => (string) $row->due,
            ])
            ->all();
    }

    /** @param array<string, mixed> $filters */
    public function byCashier(User $actor, array $filters): array
    {
        return $this->scopedSales($actor, $filters)
            ->leftJoin('users', 'users.id', '=', 'sales.cashier_id')
            ->selectRaw("COALESCE(users.name, 'Unknown') as cashier, COUNT(*) as orders, COALESCE(SUM(sales.total),0) as net, COALESCE(SUM(sales.total_discount),0) as discount")
            ->groupBy('sales.cashier_id', 'users.name')
            ->orderByDesc(DB::raw('SUM(sales.total)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => ['cashier' => (string) $row->cashier, 'orders' => (int) $row->orders, 'net' => (string) $row->net, 'discount' => (string) $row->discount])
            ->all();
    }

    /** @param array<string, mixed> $filters */
    public function byBranch(User $actor, array $filters): array
    {
        return $this->scopedSales($actor, $filters)
            ->join('branches', 'branches.id', '=', 'sales.branch_id')
            ->selectRaw('branches.name as branch, COUNT(*) as orders, COALESCE(SUM(sales.total),0) as net, COALESCE(SUM(sales.paid_amount),0) as paid, COALESCE(SUM(sales.due_amount),0) as due')
            ->groupBy('sales.branch_id', 'branches.name')
            ->orderByDesc(DB::raw('SUM(sales.total)'))
            ->get()
            ->map(fn ($row): array => ['branch' => (string) $row->branch, 'orders' => (int) $row->orders, 'net' => (string) $row->net, 'paid' => (string) $row->paid, 'due' => (string) $row->due])
            ->all();
    }

    /** @param array<string, mixed> $filters */
    public function byPaymentMethod(User $actor, array $filters): array
    {
        $payments = Payment::query()->where('direction', 'in');

        if (ReportScope::companyId($actor) !== null) {
            $payments->where('company_id', ReportScope::companyId($actor));
        }

        return $payments
            ->where('status', 'completed')
            ->whereExists(function (QueryBuilder $exists) use ($actor, $filters): void {
                $exists->select(DB::raw(1))
                    ->from('payment_allocations')
                    ->whereColumn('payment_allocations.payment_id', 'payments.id')
                    ->where('payment_allocations.allocatable_type', Sale::class)
                    ->whereIn(
                        'payment_allocations.allocatable_id',
                        $this->scopedSales($actor, $filters)->select('sales.id')
                    );
            })
            ->selectRaw('payment_method, COUNT(*) as payments, COALESCE(SUM(amount),0) as amount')
            ->groupBy('payment_method')
            ->orderByDesc(DB::raw('SUM(amount)'))
            ->get()
            ->map(fn ($row): array => ['method' => (string) $row->payment_method, 'payments' => (int) $row->payments, 'amount' => (string) $row->amount])
            ->all();
    }

    /** @param array<string, mixed> $filters */
    public function returnsReport(User $actor, array $filters): array
    {
        $base = $this->scopedReturns($actor, $filters);

        $summary = (clone $base)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(quantity_summary.qty),0) as qty, COALESCE(SUM(sales_returns.total),0) as amount, COALESCE(SUM(sales_returns.refund_amount),0) as refunded')
            ->leftJoin(DB::raw('(SELECT sales_return_id, SUM(quantity) as qty FROM sales_return_items GROUP BY sales_return_id) as quantity_summary'), 'quantity_summary.sales_return_id', '=', 'sales_returns.id')
            ->first();

        $byReason = (clone $base)
            ->leftJoin('return_reasons', 'return_reasons.id', '=', 'sales_returns.return_reason_id')
            ->selectRaw("COALESCE(return_reasons.name, sales_returns.reason, 'Unspecified') as reason, COUNT(*) as count, COALESCE(SUM(sales_returns.total),0) as amount")
            ->groupByRaw("COALESCE(return_reasons.name, sales_returns.reason, 'Unspecified')")
            ->orderByDesc(DB::raw('COUNT(*)'))
            ->get()
            ->map(fn ($row): array => ['reason' => (string) $row->reason, 'count' => (int) $row->count, 'amount' => (string) $row->amount])
            ->all();

        return [
            'count' => (int) ($summary->count ?? 0),
            'qty' => (float) ($summary->qty ?? 0),
            'amount' => (string) ($summary->amount ?? '0.00'),
            'refunded' => (string) ($summary->refunded ?? '0.00'),
            'by_reason' => $byReason,
        ];
    }

    /** @param array<string, mixed> $filters */
    public function returnsDetail(User $actor, array $filters): array
    {
        $base = $this->scopedReturns($actor, $filters);

        $summary = (clone $base)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(sales_returns.total),0) as amount, COALESCE(SUM(sales_returns.refund_amount),0) as refundable, COALESCE(SUM(sales_returns.refunded_amount),0) as refunded, COALESCE(SUM(sales_returns.due_reduction),0) as due_reduced')
            ->leftJoin(DB::raw('(SELECT sales_return_id, SUM(quantity) as qty FROM sales_return_items GROUP BY sales_return_id) as quantity_summary'), 'quantity_summary.sales_return_id', '=', 'sales_returns.id')
            ->first();

        $qty = (clone $base)
            ->leftJoin('sales_return_items', 'sales_return_items.sales_return_id', '=', 'sales_returns.id')
            ->sum('sales_return_items.quantity');

        $group = function (Builder $query, string $select, string $groupBy, string $orderBy = 'SUM(sales_returns.total)'): array {
            return $query
                ->selectRaw($select)
                ->groupByRaw($groupBy)
                ->orderByDesc(DB::raw($orderBy))
                ->limit(50)
                ->get()
                ->map(fn ($row): array => [
                    'label' => (string) ($row->label ?? '—'),
                    'count' => (int) ($row->count ?? 0),
                    'qty' => (float) ($row->qty ?? 0),
                    'amount' => (string) ($row->amount ?? '0.00'),
                    'refunded' => (string) ($row->refunded ?? '0.00'),
                ])
                ->all();
        };

        $metrics = 'COUNT(*) as count, COALESCE(SUM(quantity_summary.qty),0) as qty, COALESCE(SUM(sales_returns.total),0) as amount, COALESCE(SUM(sales_returns.refunded_amount),0) as refunded';
        $joinQty = function (Builder $query): Builder {
            return $query->leftJoin(DB::raw('(SELECT sales_return_id, SUM(quantity) as qty FROM sales_return_items GROUP BY sales_return_id) as quantity_summary'), 'quantity_summary.sales_return_id', '=', 'sales_returns.id');
        };

        return [
            'count' => (int) ($summary->count ?? 0),
            'qty' => (float) ($qty ?? 0),
            'amount' => (string) ($summary->amount ?? '0.00'),
            'refundable' => (string) ($summary->refundable ?? '0.00'),
            'refunded' => (string) ($summary->refunded ?? '0.00'),
            'due_reduced' => (string) ($summary->due_reduced ?? '0.00'),
            'credit' => bcsub(bcsub((string) ($summary->refundable ?? 0), (string) ($summary->due_reduced ?? 0), 2), (string) ($summary->refunded ?? 0), 2),
            'by_product' => $group(
                (clone $base)->join('sales_return_items', 'sales_return_items.sales_return_id', '=', 'sales_returns.id')->join('products', 'products.id', '=', 'sales_return_items.product_id'),
                'products.name as label, COUNT(DISTINCT sales_returns.id) as count, COALESCE(SUM(sales_return_items.quantity),0) as qty, COALESCE(SUM(sales_return_items.line_total),0) as amount, COALESCE(SUM(sales_returns.refunded_amount * sales_return_items.line_total / NULLIF(sales_returns.total, 0)),0) as refunded',
                'products.name',
                'SUM(sales_return_items.line_total)'
            ),
            'by_reason' => $group(
                $joinQty(clone $base)->leftJoin('return_reasons', 'return_reasons.id', '=', 'sales_returns.return_reason_id'),
                "COALESCE(return_reasons.name, sales_returns.reason, 'Unspecified') as label, {$metrics}",
                "COALESCE(return_reasons.name, sales_returns.reason, 'Unspecified')"
            ),
            'by_customer' => $group(
                $joinQty(clone $base)->leftJoin('customers', 'customers.id', '=', 'sales_returns.customer_id'),
                "COALESCE(customers.name, 'Walk-in') as label, {$metrics}",
                "COALESCE(customers.name, 'Walk-in')"
            ),
            'by_branch' => $group(
                $joinQty(clone $base)->join('branches', 'branches.id', '=', 'sales_returns.branch_id'),
                "branches.name as label, {$metrics}",
                'branches.name'
            ),
            'by_cashier' => $group(
                $joinQty(clone $base)->leftJoin('users', 'users.id', '=', 'sales_returns.created_by'),
                "COALESCE(users.name, 'Unknown') as label, {$metrics}",
                "COALESCE(users.name, 'Unknown')"
            ),
        ];
    }

    /** @param array<string, mixed> $filters */
    public function quotationReport(User $actor, array $filters): array
    {
        $base = $this->scopedQuotations($actor, $filters);

        $statuses = ['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted', 'cancelled'];
        $byStatus = [];

        foreach ($statuses as $status) {
            $row = (clone $base)->where('quotations.status', $status)
                ->selectRaw('COUNT(*) as count, COALESCE(SUM(quotations.total),0) as value')
                ->first();
            $byStatus[$status] = [
                'count' => (int) ($row->count ?? 0),
                'value' => (string) ($row->value ?? '0.00'),
            ];
        }

        $totalCount = array_sum(array_column($byStatus, 'count'));
        $eligible = $byStatus['converted']['count'] + $byStatus['accepted']['count'] + $byStatus['sent']['count'] + $byStatus['expired']['count'] + $byStatus['rejected']['count'];
        $conversionRate = $eligible > 0 ? round($byStatus['converted']['count'] / $eligible * 100, 1) : 0.0;

        $group = function (Builder $query, string $select, string $groupBy): array {
            return $query
                ->selectRaw($select)
                ->groupByRaw($groupBy)
                ->orderByDesc(DB::raw('SUM(quotations.total)'))
                ->limit(25)
                ->get()
                ->map(fn ($row): array => [
                    'label' => (string) ($row->label ?? '—'),
                    'count' => (int) ($row->count ?? 0),
                    'quoted' => (string) ($row->quoted ?? '0.00'),
                    'converted' => (string) ($row->converted ?? '0.00'),
                ])
                ->all();
        };

        $convertedValue = fn (string $alias): string => "COALESCE(SUM(CASE WHEN quotations.status = 'converted' THEN quotations.total ELSE 0 END),0) as {$alias}";

        $expiring = (clone $base)
            ->with(['customer:id,name'])
            ->whereIn('quotations.status', ['draft', 'sent', 'accepted'])
            ->whereNotNull('quotations.valid_until')
            ->whereDate('quotations.valid_until', '<=', today()->addDays(7)->toDateString())
            ->orderBy('quotations.valid_until')
            ->limit(25)
            ->get(['id', 'quote_no', 'customer_id', 'valid_until', 'total', 'status'])
            ->map(fn ($q): array => [
                'id' => $q->id,
                'quote_no' => $q->quote_no,
                'customer' => $q->customer?->name ?? 'Walk-in',
                'valid_until' => (string) $q->valid_until,
                'total' => (string) $q->total,
                'status' => $q->status,
            ])
            ->all();

        return [
            'total_count' => $totalCount,
            'total_value' => (string) ((clone $base)->sum('quotations.total') ?? '0.00'),
            'by_status' => $byStatus,
            'conversion_rate' => $conversionRate,
            'by_customer' => $group(
                (clone $base)->leftJoin('customers', 'customers.id', '=', 'quotations.customer_id'),
                "COALESCE(customers.name, 'Walk-in') as label, COUNT(*) as count, COALESCE(SUM(quotations.total),0) as quoted, {$convertedValue('converted')}",
                "COALESCE(customers.name, 'Walk-in')"
            ),
            'by_salesperson' => $group(
                (clone $base)->leftJoin('users', 'users.id', '=', 'quotations.created_by'),
                "COALESCE(users.name, 'Unknown') as label, COUNT(*) as count, COALESCE(SUM(quotations.total),0) as quoted, {$convertedValue('converted')}",
                "COALESCE(users.name, 'Unknown')"
            ),
            'expiring_soon' => $expiring,
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Quotation>
     */
    private function scopedQuotations(User $actor, array $filters): Builder
    {
        $query = Quotation::query()->from('quotations');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('quotations.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('quotations.branch_id', $branchId);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('quotations.quote_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('quotations.quote_date', '<=', (string) $filters['to']);
        }

        return $query;
    }

    /**
     * Shared scope: company isolation, optional branch/warehouse/customer/
     * cashier/payment filters, date range. Cancelled + hold sales are
     * management noise — reports only cover completed/returned sales.
     *
     * Branch isolation is delegated to {@see ReportScope::branchId()} so a
     * submitted `branch_id` can never widen a branch-scoped actor's view.
     *
     * @param  array<string, mixed>  $filters
     * @return Builder<Sale>
     */
    private function scopedSales(User $actor, array $filters): Builder
    {
        $query = Sale::query()->from('sales');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sales.company_id', ReportScope::companyId($actor));
        }

        $query->whereIn('sales.status', ['completed', 'returned']);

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

        if (! empty($filters['cashier_id'])) {
            $query->where('sales.cashier_id', (int) $filters['cashier_id']);
        }

        if (! empty($filters['channel'])) {
            $query->where('sales.channel', (string) $filters['channel']);
        }

        if (! empty($filters['payment_status'])) {
            $query->where('sales.payment_status', (string) $filters['payment_status']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('sales.sale_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('sales.sale_date', '<=', (string) $filters['to']);
        }

        if (! empty($filters['product_id'])) {
            $query->whereExists(function ($exists) use ($filters): void {
                $exists->select(DB::raw(1))->from('sale_items')
                    ->whereColumn('sale_items.sale_id', 'sales.id')
                    ->where('sale_items.product_id', (int) $filters['product_id']);
            });
        }

        return $query;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<SalesReturn>
     */
    private function scopedReturns(User $actor, array $filters): Builder
    {
        $query = SalesReturn::query()->from('sales_returns');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sales_returns.company_id', ReportScope::companyId($actor));
        }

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

        if (! empty($filters['customer_id'])) {
            $query->where('sales_returns.customer_id', (int) $filters['customer_id']);
        }

        if (! empty($filters['return_reason_id'])) {
            $query->where('sales_returns.return_reason_id', (int) $filters['return_reason_id']);
        }

        if (! empty($filters['created_by'])) {
            $query->where('sales_returns.created_by', (int) $filters['created_by']);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->whereHas('sale', fn ($q) => $q->where('sales.warehouse_id', (int) $filters['warehouse_id']));
        }

        if (! empty($filters['product_id'])) {
            $query->whereHas('items', fn ($q) => $q->where('sales_return_items.product_id', (int) $filters['product_id']));
        }

        return $query;
    }
}
