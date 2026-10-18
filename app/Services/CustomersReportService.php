<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\User;
use App\Support\ReportScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\LazyCollection;

/**
 * Customer performance reporting.
 *
 * Sources and what each one can honestly answer:
 *
 * - `sales` — purchase history and revenue. Scoped with the shared revenue
 *   status so a customer figure ties back to the P&L.
 *
 * - `payments` (direction = in, status = completed) — money the customer
 *   actually paid. Allocated to sales FIFO by `CustomerPaymentService`, so a
 *   collection can be tied to the invoice it settled.
 *
 * - `sales_returns` — refunds. A return is a negative event for revenue but
 *   NOT a cash movement unless it was actually refunded, so refunds and
 *   collections are reported separately and never netted.
 *
 * - `customer_ledger` — the authoritative running balance. `customers.current_balance`
 *   is a CACHE of the last ledger row, maintained only by
 *   `CustomerDueService`; `php artisan customers:reconcile-balances` repairs
 *   drift. Outstanding balances are therefore read from the ledger, and the
 *   cached balance is reported alongside so any divergence is visible rather
 *   than hidden.
 */
class CustomersReportService
{
    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters): array
    {
        $sales = (clone $this->salesScope($actor, $filters))
            ->selectRaw('COUNT(DISTINCT sales.customer_id) as buyers, COUNT(*) as orders, COALESCE(SUM(sales.total),0) as revenue, COALESCE(SUM(sales.paid_amount),0) as paid, COALESCE(SUM(sales.due_amount),0) as due')
            ->first();

        $collections = (clone $this->collectionScope($actor, $filters))
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount')
            ->first();

        $returns = (clone $this->returnScope($actor, $filters))
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(sales_returns.total),0) as amount, COALESCE(SUM(sales_returns.refunded_amount),0) as refunded')
            ->first();

        $balances = $this->balanceTotals($actor, $filters);

        $revenue = (float) ($sales->revenue ?? 0);
        $returnAmount = (float) ($returns->amount ?? 0);
        $netRevenue = $revenue - $returnAmount;

        return [
            'buyers' => (int) ($sales->buyers ?? 0),
            'orders' => (int) ($sales->orders ?? 0),
            'revenue' => $this->money($revenue),
            'returns_count' => (int) ($returns->count ?? 0),
            'returns' => $this->money($returnAmount),
            'refunded' => (string) ($returns->refunded ?? '0.00'),
            'net_revenue' => $this->money($netRevenue),
            'collections_count' => (int) ($collections->count ?? 0),
            'collected' => (string) ($collections->amount ?? '0.00'),
            'receivable' => (string) ($balances->receivable ?? '0.00'),
            'advance' => $this->money((float) ($balances->advance ?? 0)),
            'customers_with_balance' => (int) ($balances->customers ?? 0),
            'average_order' => (int) ($sales->orders ?? 0) > 0
                ? $this->money($revenue / (int) $sales->orders)
                : '0.00',
        ];
    }

    /**
     * Customer-wise summary: what they bought, what they paid, what they
     * still owe.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byCustomer(User $actor, array $filters): array
    {
        $sales = $this->salesScope($actor, $filters, false)
            ->selectRaw('sales.customer_id as customer_id, COUNT(*) as orders, COALESCE(SUM(sales.total),0) as revenue, COALESCE(SUM(sales.paid_amount),0) as paid, COALESCE(SUM(sales.due_amount),0) as due, MAX(sales.sale_date) as last_sale')
            ->groupBy('sales.customer_id');

        $returns = $this->returnScope($actor, $filters)
            ->selectRaw('sales_returns.customer_id as customer_id, COUNT(*) as returns_count, COALESCE(SUM(sales_returns.total),0) as returns')
            ->groupBy('sales_returns.customer_id');

        $balances = $this->balanceScope($actor, $filters);

        return DB::table('customers')
            ->joinSub($sales, 'cs', fn ($join) => $join->on('customers.id', '=', 'cs.customer_id'))
            ->leftJoinSub($returns, 'cr', fn ($join) => $join->on('customers.id', '=', 'cr.customer_id'))
            ->leftJoinSub($balances, 'cb', fn ($join) => $join->on('customers.id', '=', 'cb.customer_id'))
            ->when(ReportScope::companyId($actor) !== null, fn ($query) => $query->where('customers.company_id', ReportScope::companyId($actor)))
            ->select([
                'customers.id',
                'customers.name',
                'customers.phone',
                'customers.current_balance',
                'customers.last_visit_at',
                'customers.total_spent',
            ])
            ->selectRaw('COALESCE(cs.orders, 0) as orders')
            ->selectRaw('COALESCE(cs.revenue, 0) as revenue')
            ->selectRaw('COALESCE(cs.paid, 0) as paid')
            ->selectRaw('COALESCE(cs.due, 0) as due')
            ->selectRaw('COALESCE(cr.returns_count, 0) as returns_count')
            ->selectRaw('COALESCE(cr.returns, 0) as returns')
            ->selectRaw('COALESCE(cb.balance, 0) as ledger_balance')
            ->orderByDesc('cs.revenue')
            ->limit(200)
            ->get()
            ->map(function ($row): array {
                $revenue = (float) $row->revenue;
                $returns = (float) $row->returns;
                $net = $revenue - $returns;

                return [
                    'id' => (int) $row->id,
                    'name' => (string) $row->name,
                    'phone' => $row->phone,
                    'orders' => (int) $row->orders,
                    'revenue' => $this->money($revenue),
                    'returns' => $this->money($returns),
                    'returns_count' => (int) $row->returns_count,
                    'net_revenue' => $this->money($net),
                    'paid' => $this->money((float) $row->paid),
                    'due' => $this->money((float) $row->due),
                    'balance' => $this->money((float) $row->ledger_balance),
                    'cached_balance' => $this->money((float) $row->current_balance),
                    'last_visit_at' => $row->last_visit_at,
                ];
            })
            ->all();
    }

    /**
     * How customers paid, split by method, so a manager can see whether the
     * business depends on cash or card.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byPaymentMethod(User $actor, array $filters): array
    {
        return $this->collectionScope($actor, $filters)
            ->selectRaw('payments.payment_method as method, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount')
            ->groupBy('payments.payment_method')
            ->orderByDesc(DB::raw('SUM(payments.amount)'))
            ->get()
            ->map(fn ($row): array => [
                'method' => (string) $row->method,
                'count' => (int) $row->count,
                'amount' => (string) $row->amount,
            ])
            ->all();
    }

    /**
     * Top customers by revenue and by outstanding balance.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, array<int, array<string, mixed>>>
     */
    public function leaders(User $actor, array $filters): array
    {
        $customers = $this->byCustomer($actor, $filters);

        return [
            'by_revenue' => array_slice($customers, 0, 10),
            'by_balance' => collect($customers)
                ->filter(fn (array $row): bool => (float) $row['balance'] > 0)
                ->sortByDesc(fn (array $row): float => (float) $row['balance'])
                ->take(10)
                ->values()
                ->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator
     */
    public function register(User $actor, array $filters, int $perPage = 25)
    {
        return $this->salesScope($actor, $filters)
            ->select([
                'sales.id',
                'sales.sale_no',
                'sales.sale_date',
                'sales.total',
                'sales.paid_amount',
                'sales.due_amount',
                'sales.payment_status',
                'customers.name as customer',
            ])
            ->orderByDesc('sales.sale_date')
            ->orderByDesc('sales.id')
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LazyCollection<int, object>
     */
    public function exportRows(User $actor, array $filters)
    {
        return $this->salesScope($actor, $filters)
            ->select([
                'sales.sale_no',
                'sales.sale_date',
                'customers.name as customer',
                'customers.phone',
                'sales.total',
                'sales.paid_amount',
                'sales.due_amount',
                'sales.payment_status',
            ])
            ->orderByDesc('sales.sale_date')
            ->orderByDesc('sales.id')
            ->cursor();
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    private function salesScope(User $actor, array $filters, bool $withCustomer = true): QueryBuilder
    {
        $query = DB::table('sales');

        if ($withCustomer) {
            $query->join('customers', 'customers.id', '=', 'sales.customer_id');
        }

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sales.company_id', ReportScope::companyId($actor));
        }

        $query->whereIn('sales.status', ProfitLossReportService::REVENUE_STATUSES);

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

        if (! empty($filters['search'])) {
            $search = '%'.$filters['search'].'%';
            $query->where(function ($inner) use ($search): void {
                $inner->where('customers.name', 'like', $search)
                    ->orWhere('customers.phone', 'like', $search);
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
     * Money actually received from customers.
     *
     * @param  array<string, mixed>  $filters
     */
    private function collectionScope(User $actor, array $filters): QueryBuilder
    {
        $query = DB::table('payments')
            ->where('payments.direction', 'in')
            ->where('payments.status', 'completed');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('payments.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('payments.branch_id', $branchId);
        }

        if (! empty($filters['method'])) {
            $query->where('payments.payment_method', (string) $filters['method']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('payments.paid_at', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('payments.paid_at', '<=', (string) $filters['to']);
        }

        return $query;
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    private function returnScope(User $actor, array $filters): QueryBuilder
    {
        $query = DB::table('sales_returns');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('sales_returns.company_id', ReportScope::companyId($actor));
        }

        $query->where('sales_returns.status', 'completed');

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('sales_returns.branch_id', $branchId);
        }

        if (! empty($filters['customer_id'])) {
            $query->where('sales_returns.customer_id', (int) $filters['customer_id']);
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
     * Aggregate outstanding balances. Aggregates the real column rather than
     * the `balance` alias, because a SELECT cannot reference an alias it is
     * itself defining.
     *
     * @param  array<string, mixed>  $filters
     * @return object
     */
    private function balanceTotals(User $actor, array $filters)
    {
        $latest = DB::table('customer_ledger')
            ->selectRaw('customer_ledger.customer_id as customer_id, MAX(customer_ledger.id) as ledger_id')
            ->groupBy('customer_ledger.customer_id');

        $query = DB::table('customer_ledger')
            ->joinSub($latest, 'latest', fn ($join) => $join->on('customer_ledger.id', '=', 'latest.ledger_id'));

        if (ReportScope::companyId($actor) !== null) {
            $query->where('customer_ledger.company_id', ReportScope::companyId($actor));
        }

        if (! empty($filters['customer_id'])) {
            $query->where('customer_ledger.customer_id', (int) $filters['customer_id']);
        }

        return $query
            ->selectRaw('COUNT(*) as customers, COALESCE(SUM(customer_ledger.balance_after),0) as receivable, COALESCE(SUM(CASE WHEN customer_ledger.balance_after < 0 THEN customer_ledger.balance_after ELSE 0 END),0) as advance')
            ->first();
    }

    /**
     * Outstanding balances taken from the customer ledger, which is the
     * authoritative chain. Only the LATEST balance per customer is counted;
     * summing every ledger row would total the entire history.
     *
     * @param  array<string, mixed>  $filters
     */
    private function balanceScope(User $actor, array $filters): QueryBuilder
    {
        $latest = DB::table('customer_ledger')
            ->selectRaw('customer_ledger.customer_id as customer_id, MAX(customer_ledger.id) as ledger_id')
            ->groupBy('customer_ledger.customer_id');

        $query = DB::table('customer_ledger')
            ->joinSub($latest, 'latest', fn ($join) => $join->on('customer_ledger.id', '=', 'latest.ledger_id'))
            ->select([
                'customer_ledger.customer_id as customer_id',
                'customer_ledger.balance_after as balance',
            ]);

        if (ReportScope::companyId($actor) !== null) {
            $query->where('customer_ledger.company_id', ReportScope::companyId($actor));
        }

        if (! empty($filters['customer_id'])) {
            $query->where('customer_ledger.customer_id', (int) $filters['customer_id']);
        }

        return $query;
    }

    private function money(float $value): string
    {
        return number_format($value, 2, '.', '');
    }
}
