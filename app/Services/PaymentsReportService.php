<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\SupplierLedger;
use App\Models\User;
use App\Support\ReportScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\LazyCollection;

/**
 * Payments report.
 *
 * There is no single payments table. Money moves through two unrelated
 * ledgers, and conflating them is the single biggest reporting risk here:
 *
 * 1. `payments` — the till / AR register. Always `party_type = 'customer'`
 *    or `'sale'`, always `status = 'completed'` in practice.
 *
 * 2. `supplier_ledger` — the AP register. Supplier cash NEVER touches
 *    `payments`; `PurchaseService::recordPayment()` writes a ledger row of
 *    type `payment` and updates `purchases.paid_amount`. Reading supplier
 *    payments from `payments` would silently return nothing.
 *
 * Three classifications are load-bearing and are derived from structured
 * columns, never from free-text notes:
 *
 * - REDEMPTION vs RECEIPT. A `gift_card` or `store_credit` row in `payments`
 *   is a *redemption*: stored value being spent against a sale. The cash
 *   arrived earlier, when the card was recharged. Critically, recharges are
 *   NOT recorded in `payments` at all — they live only in
 *   `gift_card_transactions` / `store_credit_transactions`. Counting a
 *   redemption as "money received today" would overstate today's cash, so
 *   redemptions are reported on their own line and excluded from receipts.
 *
 * - DIRECTION. `in` is money received, `out` is money paid back out
 *   (sales-return refunds and sale-cancellation refunds).
 *
 * - SOURCE. Supplier payments come from a different table entirely and are
 *   labelled as such, never merged into a single "payments" total.
 *
 * KNOWN GAP (not inventable away): because POS tender and customer due
 * collection write identical rows — same `party_type`, same direction, same
 * methods, both allocated to a sale — this report combines them as
 * "Customer receipt". Separating them requires a discriminator the schema
 * does not carry. See Deliverable 4 in the analysis.
 */
class PaymentsReportService
{
    /** Payment methods that spend stored value rather than bring in new money. */
    public const REDEMPTION_METHODS = ['gift_card', 'store_credit'];

    /** @return list<string> */
    public static function methods(): array
    {
        return ['cash', 'card', 'bank', 'mobile_wallet', 'cheque', 'gift_card', 'store_credit'];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters): array
    {
        $received = $this->receiptsScope($actor, $filters);
        $refunds = $this->refundsScope($actor, $filters);
        $supplier = $this->supplierPaymentsScope($actor, $filters);

        $receivedRow = (clone $received)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount')
            ->first();

        $redemptionRow = (clone $this->redemptionsScope($actor, $filters))
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount')
            ->first();

        $refundRow = (clone $refunds)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount')
            ->first();

        $supplierRow = (clone $supplier)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(ABS(supplier_ledger.amount)),0) as amount')
            ->first();

        $receivedAmount = (float) ($receivedRow->amount ?? 0);
        $refundAmount = (float) ($refundRow->amount ?? 0);

        return [
            'received_count' => (int) ($receivedRow->count ?? 0),
            'received' => $this->money($receivedAmount),
            'redemption_count' => (int) ($redemptionRow->count ?? 0),
            'redemption' => $this->money((float) ($redemptionRow->amount ?? 0)),
            'refund_count' => (int) ($refundRow->count ?? 0),
            'refunded' => $this->money($refundAmount),
            'supplier_count' => (int) ($supplierRow->count ?? 0),
            'supplier_paid' => $this->money((float) ($supplierRow->amount ?? 0)),
            // Cash retained by the till: money in, less money handed back.
            'net_cash' => $this->money($receivedAmount - $refundAmount),
        ];
    }

    /**
     * Every payment grouped into an explicit, traceable source bucket.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function bySource(User $actor, array $filters): array
    {
        $rows = [];

        $receipts = (clone $this->receiptsScope($actor, $filters))
            ->selectRaw("'Customer receipt' as source, 'payments' as origin, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount")
            ->first();

        $redemptions = (clone $this->redemptionsScope($actor, $filters))
            ->selectRaw("'Stored value redemption' as source, 'payments' as origin, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount")
            ->first();

        $refunds = (clone $this->refundsScope($actor, $filters))
            ->selectRaw("'Refund paid' as source, 'payments' as origin, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount")
            ->first();

        $supplier = (clone $this->supplierPaymentsScope($actor, $filters))
            ->selectRaw("'Supplier payment' as source, 'supplier_ledger' as origin, COUNT(*) as count, COALESCE(SUM(ABS(supplier_ledger.amount)),0) as amount")
            ->first();

        foreach ([$receipts, $redemptions, $refunds, $supplier] as $row) {
            if ($row === null || (int) $row->count === 0) {
                continue;
            }

            $rows[] = [
                'source' => (string) $row->source,
                'origin' => (string) $row->origin,
                'count' => (int) $row->count,
                'amount' => (string) $row->amount,
            ];
        }

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byMethod(User $actor, array $filters): array
    {
        $rows = (clone $this->paymentScope($actor, $filters))
            ->selectRaw('payments.payment_method as method, payments.direction as direction, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount')
            ->groupBy('payments.payment_method', 'payments.direction')
            ->orderByDesc(DB::raw('SUM(payments.amount)'))
            ->get()
            ->map(fn ($row): array => [
                'method' => (string) $row->method,
                'direction' => (string) $row->direction,
                'count' => (int) $row->count,
                'amount' => (string) $row->amount,
            ])
            ->all();

        $supplier = (clone $this->supplierPaymentsScope($actor, $filters))
            ->selectRaw("'supplier' as method, 'out' as direction, COUNT(*) as count, COALESCE(SUM(ABS(supplier_ledger.amount)),0) as amount")
            ->first();

        if ($supplier !== null && (int) $supplier->count > 0) {
            $rows[] = [
                'method' => 'supplier',
                'direction' => 'out',
                'count' => (int) $supplier->count,
                'amount' => (string) $supplier->amount,
            ];
        }

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byBranch(User $actor, array $filters): array
    {
        return $this->paymentScope($actor, $filters)
            ->join('branches', 'branches.id', '=', 'payments.branch_id')
            ->selectRaw('branches.name as branch, payments.direction as direction, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount')
            ->groupBy('branches.name', 'payments.direction')
            ->orderByDesc(DB::raw('SUM(payments.amount)'))
            ->get()
            ->map(fn ($row): array => [
                'branch' => (string) $row->branch,
                'direction' => (string) $row->direction,
                'count' => (int) $row->count,
                'amount' => (string) $row->amount,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byDate(User $actor, array $filters, string $grain = 'day'): array
    {
        $expression = match ($grain) {
            'month' => "DATE_FORMAT(payments.paid_at, '%Y-%m')",
            'week' => "DATE_FORMAT(DATE_SUB(DATE(payments.paid_at), INTERVAL (DAYOFWEEK(payments.paid_at)-1) DAY), '%Y-%m-%d')",
            default => 'DATE(payments.paid_at)',
        };

        $received = (clone $this->receiptsScope($actor, $filters))
            ->selectRaw("{$expression} as period, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount")
            ->groupByRaw($expression)
            ->orderByRaw($expression)
            ->limit(366)
            ->get()
            ->map(fn ($row): array => [
                'period' => (string) $row->period,
                'count' => (int) $row->count,
                'amount' => (string) $row->amount,
            ])
            ->all();

        $refunds = (clone $this->refundsScope($actor, $filters))
            ->selectRaw("{$expression} as period, COUNT(*) as count, COALESCE(SUM(payments.amount),0) as amount")
            ->groupByRaw($expression)
            ->orderByRaw($expression)
            ->limit(366)
            ->get()
            ->map(fn ($row): array => [
                'period' => (string) $row->period,
                'count' => (int) $row->count,
                'amount' => (string) $row->amount,
            ])
            ->all();

        return $this->mergeSeries($received, $refunds);
    }

    /**
     * Server-paginated payment register.
     *
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator
     */
    public function register(User $actor, array $filters, int $perPage = 25)
    {
        return $this->paymentScope($actor, $filters)
            ->join('branches', 'branches.id', '=', 'payments.branch_id')
            ->leftJoin('users', 'users.id', '=', 'payments.paid_by')
            ->select([
                'payments.id',
                'payments.paid_at',
                'payments.payment_method',
                'payments.direction',
                'payments.amount',
                'payments.currency_code',
                'payments.reference_no',
                'payments.status',
                'branches.name as branch',
                'users.name as received_by',
            ])
            ->orderByDesc('payments.paid_at')
            ->orderByDesc('payments.id')
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * Supplier payment register, from the AP ledger rather than `payments`.
     *
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator
     */
    public function supplierRegister(User $actor, array $filters, int $perPage = 25)
    {
        return $this->supplierPaymentsScope($actor, $filters)
            ->join('suppliers', 'suppliers.id', '=', 'supplier_ledger.supplier_id')
            ->select([
                'supplier_ledger.id',
                'supplier_ledger.created_at',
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
        return $this->paymentScope($actor, $filters)
            ->join('branches', 'branches.id', '=', 'payments.branch_id')
            ->leftJoin('users', 'users.id', '=', 'payments.paid_by')
            ->select([
                'payments.paid_at',
                'branches.name as branch',
                'payments.payment_method',
                'payments.direction',
                'payments.status',
                'payments.amount',
                'payments.currency_code',
                'payments.reference_no',
                'users.name as received_by',
            ])
            ->orderByDesc('payments.paid_at')
            ->orderByDesc('payments.id')
            ->cursor();
    }

    /**
     * Every `payments` row in scope. Voided and cancelled rows are excluded
     * so the register only ever shows settled money movement.
     *
     * @param  array<string, mixed>  $filters
     */
    private function paymentScope(User $actor, array $filters): QueryBuilder
    {
        $query = Payment::query()->from('payments')->getQuery();

        if (ReportScope::companyId($actor) !== null) {
            $query->where('payments.company_id', ReportScope::companyId($actor));
        }

        $query->where('payments.status', 'completed');

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('payments.branch_id', $branchId);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->whereIn('payments.branch_id', function ($sub) use ($filters): void {
                $sub->select('id')->from('warehouses')->where('id', (int) $filters['warehouse_id']);
            });
        }

        if (! empty($filters['method'])) {
            $query->where('payments.payment_method', (string) $filters['method']);
        }

        if (! empty($filters['direction'])) {
            $query->where('payments.direction', (string) $filters['direction']);
        }

        if (! empty($filters['paid_by'])) {
            $query->where('payments.paid_by', (int) $filters['paid_by']);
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
     * Real money received: settled inbound payments that are not a spend of
     * previously stored value.
     *
     * @param  array<string, mixed>  $filters
     */
    private function receiptsScope(User $actor, array $filters): QueryBuilder
    {
        return $this->paymentScope($actor, $filters)
            ->where('payments.direction', 'in')
            ->whereNotIn('payments.payment_method', self::REDEMPTION_METHODS);
    }

    /**
     * Stored value being spent against a sale. Excluded from receipts because
     * the underlying cash was received at recharge time.
     *
     * @param  array<string, mixed>  $filters
     */
    private function redemptionsScope(User $actor, array $filters): QueryBuilder
    {
        return $this->paymentScope($actor, $filters)
            ->where('payments.direction', 'in')
            ->whereIn('payments.payment_method', self::REDEMPTION_METHODS);
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    private function refundsScope(User $actor, array $filters): QueryBuilder
    {
        return $this->paymentScope($actor, $filters)->where('payments.direction', 'out');
    }

    /**
     * Supplier disbursements, read from the AP ledger.
     *
     * `supplier_ledger` rows of type `payment` store a negative amount, so
     * callers read `ABS()`; the sign is a direction marker, not a magnitude.
     *
     * @param  array<string, mixed>  $filters
     */
    private function supplierPaymentsScope(User $actor, array $filters): QueryBuilder
    {
        $query = SupplierLedger::query()->from('supplier_ledger')->getQuery()
            ->where('supplier_ledger.type', 'payment');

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

        if (! empty($filters['from'])) {
            $query->whereDate('supplier_ledger.created_at', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('supplier_ledger.created_at', '<=', (string) $filters['to']);
        }

        return $query;
    }

    /**
     * @param  array<int, array<string, mixed>>  $received
     * @param  array<int, array<string, mixed>>  $refunds
     * @return array<int, array<string, mixed>>
     */
    private function mergeSeries(array $received, array $refunds): array
    {
        $indexed = [];

        foreach ($received as $row) {
            $indexed[$row['period']] = $row + ['received' => $row['amount'], 'refunded' => '0.00', 'net' => $row['amount']];
        }

        foreach ($refunds as $row) {
            $period = $row['period'];
            $existing = $indexed[$period] ?? ['period' => $period, 'count' => 0, 'received' => '0.00'];
            $receivedAmount = (float) $existing['received'];
            $refundAmount = (float) $row['amount'];

            $indexed[$period] = [
                'period' => $period,
                'count' => $existing['count'] + $row['count'],
                'received' => $this->money($receivedAmount),
                'refunded' => $this->money($refundAmount),
                'net' => $this->money($receivedAmount - $refundAmount),
            ];
        }

        ksort($indexed);

        return array_values($indexed);
    }

    private function money(float $value): string
    {
        return number_format($value, 2, '.', '');
    }
}
