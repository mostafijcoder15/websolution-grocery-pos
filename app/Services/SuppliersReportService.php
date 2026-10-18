<?php

namespace App\Services;

use App\Models\Purchase;
use App\Models\Supplier;
use App\Models\User;
use App\Support\ReportScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\LazyCollection;

/**
 * Supplier reporting.
 *
 * The payable side of the business, and the mirror image of the customer
 * report. Three rules keep it honest:
 *
 * 1. THE LEDGER IS AUTHORITATIVE. `suppliers.current_balance` is a CACHE of
 *    the last `supplier_ledger` row, maintained only by
 *    `PurchaseService::appendLedger()`. Outstanding amounts are read from
 *    the ledger's latest row per supplier, and the cached balance is shown
 *    beside it so drift is visible rather than hidden.
 *
 * 2. SIGNS ARE DIRECTION MARKERS. The ledger stores a positive amount for a
 *    purchase and a negative one for a payment or a credit, so
 *    `ABS()` is used wherever a magnitude is wanted. Summing a signed column
 *    and calling the result "payable" would net off what we owe against
 *    what we have already paid.
 *
 * 3. RETURNS ARE ALREADY NETTED. `PurchaseService::createReturn()` reduces
 *    `purchases.total` in place, so a summed purchase total is NET spend.
 *    Returns are surfaced as a memo and must never be subtracted again.
 */
class SuppliersReportService
{
    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters): array
    {
        $purchases = (clone $this->purchaseScope($actor, $filters))
            ->selectRaw('COUNT(*) as invoices, COUNT(DISTINCT purchases.supplier_id) as suppliers, COALESCE(SUM(purchases.total),0) as spend, COALESCE(SUM(purchases.paid_amount),0) as paid, COALESCE(SUM(purchases.due_amount),0) as due')
            ->first();

        $returns = (clone $this->returnScope($actor, $filters))
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(purchase_returns.total),0) as amount, COALESCE(SUM(purchase_returns.refund_amount),0) as refunded')
            ->first();

        $balances = $this->balanceTotals($actor, $filters);

        return [
            'suppliers' => (int) ($purchases->suppliers ?? 0),
            'invoices' => (int) ($purchases->invoices ?? 0),
            'spend' => (string) ($purchases->spend ?? '0.00'),
            'paid' => (string) ($purchases->paid ?? '0.00'),
            'due' => (string) ($purchases->due ?? '0.00'),
            'returns_count' => (int) ($returns->count ?? 0),
            'returns' => (string) ($returns->amount ?? '0.00'),
            'refunded' => (string) ($returns->refunded ?? '0.00'),
            'payable' => (string) ($balances->payable ?? '0.00'),
            'advance' => $this->money((float) ($balances->advance ?? 0)),
            'suppliers_with_balance' => (int) ($balances->suppliers ?? 0),
        ];
    }

    /**
     * Payable ageing, bucketed by how long a purchase has been unpaid.
     *
     * `purchases.due_date` is nullable, so the bucket is measured from the
     * purchase date when no due date was agreed — an invoice with no terms
     * is treated as due immediately rather than never ageing.
     *
     * IMPORTANT: ageing deliberately ignores the date range. Ageing answers
     * "what do we still owe, and how overdue is it", so an invoice raised
     * years ago and still unpaid must appear. Restricting it to the
     * selected period would hide the very debts a manager is looking for.
     * The date range still applies to spend, returns and the trend. This
     * matches the customer ageing, which is also a current-obligation view.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function aging(User $actor, array $filters): array
    {
        $base = $this->payableScope($actor, $filters);

        $age = fn (string $condition): string => (string) (clone $base)->whereRaw($condition)->sum('purchases.due_amount');

        return [
            'bucket_30' => $age('DATEDIFF(CURDATE(), COALESCE(purchases.due_date, purchases.purchase_date)) <= 30'),
            'bucket_60' => $age('DATEDIFF(CURDATE(), COALESCE(purchases.due_date, purchases.purchase_date)) BETWEEN 31 AND 60'),
            'bucket_90' => $age('DATEDIFF(CURDATE(), COALESCE(purchases.due_date, purchases.purchase_date)) BETWEEN 61 AND 90'),
            'bucket_over_90' => $age('DATEDIFF(CURDATE(), COALESCE(purchases.due_date, purchases.purchase_date)) > 90'),
            'total' => (string) (clone $base)->sum('purchases.due_amount'),
        ];
    }

    /**
     * Supplier-wise summary: what we buy, what we paid, what we still owe.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function bySupplier(User $actor, array $filters): array
    {
        $purchases = $this->purchaseScope($actor, $filters, false)
            ->selectRaw('purchases.supplier_id as supplier_id, COUNT(*) as invoices, COALESCE(SUM(purchases.total),0) as spend, COALESCE(SUM(purchases.paid_amount),0) as paid, COALESCE(SUM(purchases.due_amount),0) as due, MAX(purchases.purchase_date) as last_purchase')
            ->groupBy('purchases.supplier_id');

        $returns = $this->returnScope($actor, $filters)
            ->selectRaw('purchase_returns.supplier_id as supplier_id, COUNT(*) as returns_count, COALESCE(SUM(purchase_returns.total),0) as returns')
            ->groupBy('purchase_returns.supplier_id');

        $balances = $this->balanceScope($actor, $filters);

        return DB::table('suppliers')
            ->joinSub($purchases, 'ps', fn ($join) => $join->on('suppliers.id', '=', 'ps.supplier_id'))
            ->leftJoinSub($returns, 'pr', fn ($join) => $join->on('suppliers.id', '=', 'pr.supplier_id'))
            ->leftJoinSub($balances, 'sb', fn ($join) => $join->on('suppliers.id', '=', 'sb.supplier_id'))
            ->when(ReportScope::companyId($actor) !== null, fn ($query) => $query->where('suppliers.company_id', ReportScope::companyId($actor)))
            ->select([
                'suppliers.id',
                'suppliers.name',
                'suppliers.phone',
                'suppliers.current_balance',
                'suppliers.is_active',
            ])
            ->selectRaw('COALESCE(ps.invoices, 0) as invoices')
            ->selectRaw('COALESCE(ps.spend, 0) as spend')
            ->selectRaw('COALESCE(ps.paid, 0) as paid')
            ->selectRaw('COALESCE(ps.due, 0) as due')
            ->selectRaw('COALESCE(pr.returns_count, 0) as returns_count')
            ->selectRaw('COALESCE(pr.returns, 0) as returns')
            ->selectRaw('COALESCE(sb.balance, 0) as ledger_balance')
            ->selectRaw('ps.last_purchase as last_purchase')
            ->orderByDesc('ps.spend')
            ->limit(200)
            ->get()
            ->map(fn ($row): array => [
                'id' => (int) $row->id,
                'name' => (string) $row->name,
                'phone' => $row->phone,
                'is_active' => (bool) $row->is_active,
                'invoices' => (int) $row->invoices,
                'spend' => $this->money((float) $row->spend),
                'returns' => $this->money((float) $row->returns),
                'returns_count' => (int) $row->returns_count,
                'paid' => $this->money((float) $row->paid),
                'due' => $this->money((float) $row->due),
                'balance' => $this->money((float) $row->ledger_balance),
                'cached_balance' => $this->money((float) $row->current_balance),
                'last_purchase' => $row->last_purchase,
            ])
            ->all();
    }

    /**
     * What we buy, by product, with the invoiced cost.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byProduct(User $actor, array $filters): array
    {
        return $this->purchaseScope($actor, $filters, false)
            ->join('purchase_items', 'purchase_items.purchase_id', '=', 'purchases.id')
            ->join('products', 'products.id', '=', 'purchase_items.product_id')
            ->selectRaw('products.id as product_id, products.name as product_name, products.sku as sku, COUNT(DISTINCT purchases.id) as invoices, COALESCE(SUM(purchase_items.quantity),0) as qty, COALESCE(SUM(purchase_items.quantity * purchase_items.unit_cost),0) as cost, COALESCE(SUM(purchase_items.tax_amount),0) as tax')
            ->groupBy('products.id', 'products.name', 'products.sku')
            ->orderByDesc(DB::raw('SUM(purchase_items.quantity * purchase_items.unit_cost)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => [
                'product_id' => (int) $row->product_id,
                'product_name' => (string) $row->product_name,
                'sku' => $row->sku,
                'invoices' => (int) $row->invoices,
                'qty' => (float) $row->qty,
                'cost' => (string) $row->cost,
                'tax' => (string) $row->tax,
            ])
            ->all();
    }

    /**
     * Purchase totals per period.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function trend(User $actor, array $filters, string $grain = 'day'): array
    {
        $expression = match ($grain) {
            'month' => "DATE_FORMAT(purchases.purchase_date, '%Y-%m')",
            'week' => "DATE_FORMAT(DATE_SUB(purchases.purchase_date, INTERVAL (DAYOFWEEK(purchases.purchase_date)-1) DAY), '%Y-%m-%d')",
            default => 'purchases.purchase_date',
        };

        return $this->purchaseScope($actor, $filters)
            ->selectRaw("{$expression} as period, COUNT(*) as invoices, COALESCE(SUM(purchases.total),0) as spend, COALESCE(SUM(purchases.paid_amount),0) as paid, COALESCE(SUM(purchases.due_amount),0) as due")
            ->groupByRaw($expression)
            ->orderByRaw($expression)
            ->limit(366)
            ->get()
            ->map(fn ($row): array => [
                'period' => (string) $row->period,
                'invoices' => (int) $row->invoices,
                'spend' => (string) $row->spend,
                'paid' => (string) $row->paid,
                'due' => (string) $row->due,
            ])
            ->all();
    }

    /**
     * Server-paginated purchase register.
     *
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator
     */
    public function register(User $actor, array $filters, int $perPage = 25)
    {
        return $this->purchaseScope($actor, $filters)
            ->select([
                'purchases.id',
                'purchases.purchase_no',
                'purchases.purchase_date',
                'purchases.due_date',
                'purchases.total',
                'purchases.paid_amount',
                'purchases.due_amount',
                'suppliers.name as supplier',
            ])
            ->orderByDesc('purchases.purchase_date')
            ->orderByDesc('purchases.id')
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * Server-paginated supplier ledger.
     *
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator
     */
    public function ledger(User $actor, array $filters, int $perPage = 25)
    {
        return $this->ledgerScope($actor, $filters)
            ->join('suppliers', 'suppliers.id', '=', 'supplier_ledger.supplier_id')
            ->select([
                'supplier_ledger.id',
                'supplier_ledger.created_at',
                'supplier_ledger.type',
                'supplier_ledger.amount',
                'supplier_ledger.balance_after',
                'supplier_ledger.note',
                'suppliers.name as supplier',
            ])
            ->orderByDesc('supplier_ledger.created_at')
            ->orderByDesc('supplier_ledger.id')
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LazyCollection<int, object>
     */
    public function exportRows(User $actor, array $filters)
    {
        return $this->purchaseScope($actor, $filters)
            ->join('branches', 'branches.id', '=', 'purchases.branch_id')
            ->select([
                'purchases.purchase_no',
                'purchases.purchase_date',
                'suppliers.name as supplier',
                'branches.name as branch',
                'purchases.subtotal',
                'purchases.discount',
                'purchases.tax',
                'purchases.total',
                'purchases.paid_amount',
                'purchases.due_amount',
                'purchases.currency_code',
            ])
            ->orderByDesc('purchases.purchase_date')
            ->orderByDesc('purchases.id')
            ->cursor();
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    private function purchaseScope(User $actor, array $filters, bool $withSupplier = true): QueryBuilder
    {
        $query = DB::table('purchases');

        if ($withSupplier) {
            $query->join('suppliers', 'suppliers.id', '=', 'purchases.supplier_id');
        }

        if (ReportScope::companyId($actor) !== null) {
            $query->where('purchases.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('purchases.branch_id', $branchId);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->where('purchases.warehouse_id', (int) $filters['warehouse_id']);
        }

        if (! empty($filters['supplier_id'])) {
            $query->where('purchases.supplier_id', (int) $filters['supplier_id']);
        }

        if (! empty($filters['search'])) {
            $search = '%'.$filters['search'].'%';
            $query->where(function ($inner) use ($search): void {
                $inner->where('purchases.purchase_no', 'like', $search)
                    ->orWhere('purchases.reference_no', 'like', $search);
            });
        }

        if (! empty($filters['from'])) {
            $query->whereDate('purchases.purchase_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('purchases.purchase_date', '<=', (string) $filters['to']);
        }

        return $query;
    }

    /**
     * Open payables only, used for ageing.
     *
     * @param  array<string, mixed>  $filters
     */
    private function payableScope(User $actor, array $filters): QueryBuilder
    {
        $query = DB::table('purchases')
            ->where('purchases.due_amount', '>', 0);

        if (ReportScope::companyId($actor) !== null) {
            $query->where('purchases.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('purchases.branch_id', $branchId);
        }

        if (! empty($filters['supplier_id'])) {
            $query->where('purchases.supplier_id', (int) $filters['supplier_id']);
        }

        return $query;
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    private function returnScope(User $actor, array $filters): QueryBuilder
    {
        $query = DB::table('purchase_returns')
            ->where('purchase_returns.status', 'completed');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('purchase_returns.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('purchase_returns.branch_id', $branchId);
        }

        if (! empty($filters['supplier_id'])) {
            $query->where('purchase_returns.supplier_id', (int) $filters['supplier_id']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('purchase_returns.return_date', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('purchase_returns.return_date', '<=', (string) $filters['to']);
        }

        return $query;
    }

    /**
     * Latest ledger position per supplier.
     *
     * @param  array<string, mixed>  $filters
     */
    private function balanceScope(User $actor, array $filters): QueryBuilder
    {
        $latest = DB::table('supplier_ledger')
            ->selectRaw('supplier_ledger.supplier_id as supplier_id, MAX(supplier_ledger.id) as ledger_id')
            ->groupBy('supplier_ledger.supplier_id');

        $query = DB::table('supplier_ledger')
            ->joinSub($latest, 'latest', fn ($join) => $join->on('supplier_ledger.id', '=', 'latest.ledger_id'))
            ->select([
                'supplier_ledger.supplier_id as supplier_id',
                'supplier_ledger.balance_after as balance',
            ]);

        if (ReportScope::companyId($actor) !== null) {
            $query->where('supplier_ledger.company_id', ReportScope::companyId($actor));
        }

        if (! empty($filters['supplier_id'])) {
            $query->where('supplier_ledger.supplier_id', (int) $filters['supplier_id']);
        }

        return $query;
    }

    /**
     * Payable and advance totals, aggregated on the real column because a
     * SELECT cannot reference an alias it is itself defining.
     *
     * @param  array<string, mixed>  $filters
     * @return object
     */
    private function balanceTotals(User $actor, array $filters)
    {
        $latest = DB::table('supplier_ledger')
            ->selectRaw('supplier_ledger.supplier_id as supplier_id, MAX(supplier_ledger.id) as ledger_id')
            ->groupBy('supplier_ledger.supplier_id');

        $query = DB::table('supplier_ledger')
            ->joinSub($latest, 'latest', fn ($join) => $join->on('supplier_ledger.id', '=', 'latest.ledger_id'));

        if (ReportScope::companyId($actor) !== null) {
            $query->where('supplier_ledger.company_id', ReportScope::companyId($actor));
        }

        if (! empty($filters['supplier_id'])) {
            $query->where('supplier_ledger.supplier_id', (int) $filters['supplier_id']);
        }

        return $query
            ->selectRaw('COUNT(*) as suppliers, COALESCE(SUM(CASE WHEN supplier_ledger.balance_after > 0 THEN supplier_ledger.balance_after ELSE 0 END),0) as payable, COALESCE(SUM(CASE WHEN supplier_ledger.balance_after < 0 THEN supplier_ledger.balance_after ELSE 0 END),0) as advance')
            ->first();
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    private function ledgerScope(User $actor, array $filters): QueryBuilder
    {
        $query = DB::table('supplier_ledger');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('supplier_ledger.company_id', ReportScope::companyId($actor));
        }

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->whereIn('supplier_ledger.supplier_id', function ($sub) use ($branchId): void {
                $sub->select('id')->from('purchases')->where('branch_id', $branchId);
            });
        }

        if (! empty($filters['supplier_id'])) {
            $query->where('supplier_ledger.supplier_id', (int) $filters['supplier_id']);
        }

        if (! empty($filters['type'])) {
            $query->where('supplier_ledger.type', (string) $filters['type']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('supplier_ledger.created_at', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('supplier_ledger.created_at', '<=', (string) $filters['to']);
        }

        return $query;
    }

    private function money(float $value): string
    {
        return number_format($value, 2, '.', '');
    }
}
