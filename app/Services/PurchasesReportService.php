<?php

namespace App\Services;

use App\Models\Purchase;
use App\Models\PurchaseReturn;
use App\Models\User;
use App\Support\ReportScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\LazyCollection;

/**
 * Purchases reporting — every aggregate runs in the database, never in PHP.
 *
 * Scope notes that must not be forgotten when extending this:
 *
 * - `purchases` has no status column. Every row is a real, settled purchase.
 *   A cancelled purchase is not soft-deleted here; `PurchaseService::delete()`
 *   instead posts a negative `adjustment` to `supplier_ledger` and reverses
 *   `paid_amount`/`due_amount`, so totals stay correct without a flag.
 *
 * - Purchase returns live in `purchase_returns` and are ALREADY deducted from
 *   `purchases.total` by `PurchaseService::createReturn()` (and restored by
 *   `cancelReturn()`). Summing `purchases.total` therefore yields NET spend,
 *   not gross. Returns are surfaced here as a memo figure only — subtracting
 *   them again would double-count. Cancelling the memo figure means the
 *   invoice totals stay reconcilable against the ledger that produced them.
 *
 * - Paid / due come from `purchases.paid_amount` / `due_amount`, which
 *   `PurchaseService::recordPayment()` and `createReturn()` maintain. They
 *   are NOT summed from the `payments` table: supplier-side cash flows are
 *   never written there, they exist only as `supplier_ledger` rows of type
 *   `payment`.
 */
class PurchasesReportService
{
    /**
     * Headline figures.
     *
     * `total` is net of completed purchase returns because the ledger keeps
     * `purchases.total` net of them. `returns_amount` is a memo of what was
     * returned in the period and must never be subtracted again.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters): array
    {
        $purchases = $this->scopedPurchases($actor, $filters);

        $purchase = (clone $purchases)
            ->selectRaw('COUNT(*) as invoices, COALESCE(SUM(purchases.subtotal),0) as subtotal, COALESCE(SUM(purchases.discount),0) as discount, COALESCE(SUM(purchases.tax),0) as tax, COALESCE(SUM(purchases.shipping_cost),0) as shipping, COALESCE(SUM(purchases.other_charges),0) as other_charges, COALESCE(SUM(purchases.total),0) as total, COALESCE(SUM(purchases.paid_amount),0) as paid, COALESCE(SUM(purchases.due_amount),0) as due')
            ->first();

        $return = (clone $this->scopedReturns($actor, $filters))
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(purchase_returns.total),0) as amount, COALESCE(SUM(purchase_returns.refund_amount),0) as refunded')
            ->first();

        return [
            'invoices' => (int) ($purchase->invoices ?? 0),
            'suppliers' => (clone $purchases)->distinct()->count('purchases.supplier_id'),
            'subtotal' => (string) ($purchase->subtotal ?? '0.00'),
            'discount' => (string) ($purchase->discount ?? '0.00'),
            'tax' => (string) ($purchase->tax ?? '0.00'),
            'shipping' => (string) ($purchase->shipping ?? '0.00'),
            'other_charges' => (string) ($purchase->other_charges ?? '0.00'),
            'total' => (string) ($purchase->total ?? '0.00'),
            'paid' => (string) ($purchase->paid ?? '0.00'),
            'due' => (string) ($purchase->due ?? '0.00'),
            'returns_count' => (int) ($return->count ?? 0),
            'returns_amount' => (string) ($return->amount ?? '0.00'),
            'refunded' => (string) ($return->refunded ?? '0.00'),
        ];
    }

    /**
     * Purchase totals grouped by day, week or month.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byDate(User $actor, array $filters, string $grain = 'day'): array
    {
        $expression = match ($grain) {
            'month' => "DATE_FORMAT(purchases.purchase_date, '%Y-%m')",
            'week' => "DATE_FORMAT(DATE_SUB(purchases.purchase_date, INTERVAL (DAYOFWEEK(purchases.purchase_date)-1) DAY), '%Y-%m-%d')",
            default => 'purchases.purchase_date',
        };

        return $this->scopedPurchases($actor, $filters)
            ->selectRaw("{$expression} as period, COUNT(*) as invoices, COALESCE(SUM(purchases.total),0) as total, COALESCE(SUM(purchases.paid_amount),0) as paid, COALESCE(SUM(purchases.due_amount),0) as due")
            ->groupByRaw($expression)
            ->orderByRaw($expression)
            ->limit(366)
            ->get()
            ->map(fn ($row): array => [
                'period' => (string) $row->period,
                'invoices' => (int) $row->invoices,
                'total' => (string) $row->total,
                'paid' => (string) $row->paid,
                'due' => (string) $row->due,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function bySupplier(User $actor, array $filters): array
    {
        return $this->scopedPurchases($actor, $filters)
            ->join('suppliers', 'suppliers.id', '=', 'purchases.supplier_id')
            ->selectRaw('suppliers.id as supplier_id, suppliers.name as supplier, COUNT(*) as invoices, COALESCE(SUM(purchases.total),0) as total, COALESCE(SUM(purchases.paid_amount),0) as paid, COALESCE(SUM(purchases.due_amount),0) as due, COALESCE(SUM(suppliers.current_balance),0) as balance')
            ->groupBy('suppliers.id', 'suppliers.name')
            ->orderByDesc(DB::raw('SUM(purchases.total)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => [
                'supplier_id' => (int) $row->supplier_id,
                'supplier' => (string) $row->supplier,
                'invoices' => (int) $row->invoices,
                'total' => (string) $row->total,
                'paid' => (string) $row->paid,
                'due' => (string) $row->due,
                'balance' => (string) $row->balance,
            ])
            ->all();
    }

    /**
     * Quantity, cost and value received per product.
     *
     * Costs come from `purchase_items.unit_cost`, the price actually paid on
     * the invoice — not `products.cost_price` or `stock_levels.avg_cost`,
     * which are catalog and current-valuation figures respectively.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byProduct(User $actor, array $filters): array
    {
        return $this->scopedPurchases($actor, $filters)
            ->join('purchase_items', 'purchase_items.purchase_id', '=', 'purchases.id')
            ->join('products', 'products.id', '=', 'purchase_items.product_id')
            ->selectRaw('products.id as product_id, products.name as product_name, products.sku as sku, COALESCE(SUM(purchase_items.quantity),0) as qty, COALESCE(SUM(purchase_items.quantity * purchase_items.unit_cost),0) as cost, COALESCE(SUM(purchase_items.tax_amount),0) as tax, COALESCE(SUM(purchase_items.line_total),0) as total')
            ->groupBy('products.id', 'products.name', 'products.sku')
            ->orderByDesc(DB::raw('SUM(purchase_items.quantity * purchase_items.unit_cost)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => [
                'product_id' => (int) $row->product_id,
                'product_name' => (string) $row->product_name,
                'sku' => $row->sku,
                'qty' => (float) $row->qty,
                'cost' => (string) $row->cost,
                'tax' => (string) $row->tax,
                'total' => (string) $row->total,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byCategory(User $actor, array $filters): array
    {
        return $this->scopedPurchases($actor, $filters)
            ->join('purchase_items', 'purchase_items.purchase_id', '=', 'purchases.id')
            ->join('products', 'products.id', '=', 'purchase_items.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->selectRaw("COALESCE(categories.name, 'Uncategorized') as category, COUNT(DISTINCT purchases.id) as invoices, COALESCE(SUM(purchase_items.quantity),0) as qty, COALESCE(SUM(purchase_items.quantity * purchase_items.unit_cost),0) as cost")
            ->groupByRaw("COALESCE(categories.name, 'Uncategorized')")
            ->orderByDesc(DB::raw('SUM(purchase_items.quantity * purchase_items.unit_cost)'))
            ->limit(100)
            ->get()
            ->map(fn ($row): array => [
                'category' => (string) $row->category,
                'invoices' => (int) $row->invoices,
                'qty' => (float) $row->qty,
                'cost' => (string) $row->cost,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function byBranch(User $actor, array $filters): array
    {
        return $this->scopedPurchases($actor, $filters)
            ->join('branches', 'branches.id', '=', 'purchases.branch_id')
            ->selectRaw('branches.name as branch, COUNT(*) as invoices, COALESCE(SUM(purchases.total),0) as total, COALESCE(SUM(purchases.paid_amount),0) as paid, COALESCE(SUM(purchases.due_amount),0) as due')
            ->groupBy('purchases.branch_id', 'branches.name')
            ->orderByDesc(DB::raw('SUM(purchases.total)'))
            ->get()
            ->map(fn ($row): array => [
                'branch' => (string) $row->branch,
                'invoices' => (int) $row->invoices,
                'total' => (string) $row->total,
                'paid' => (string) $row->paid,
                'due' => (string) $row->due,
            ])
            ->all();
    }

    /**
     * Purchase returns, kept separate from purchase totals so gross spend
     * still reconciles against the invoices that produced it.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function returnsReport(User $actor, array $filters): array
    {
        $base = $this->scopedReturns($actor, $filters);

        $summary = (clone $base)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(purchase_returns.subtotal),0) as subtotal, COALESCE(SUM(purchase_returns.tax),0) as tax, COALESCE(SUM(purchase_returns.total),0) as amount, COALESCE(SUM(purchase_returns.refund_amount),0) as refunded')
            ->first();

        $qty = (clone $base)
            ->leftJoin('purchase_return_items', 'purchase_return_items.purchase_return_id', '=', 'purchase_returns.id')
            ->sum('purchase_return_items.quantity');

        $bySupplier = (clone $base)
            ->join('suppliers', 'suppliers.id', '=', 'purchase_returns.supplier_id')
            ->selectRaw('suppliers.name as label, COUNT(*) as count, COALESCE(SUM(purchase_returns.total),0) as amount')
            ->groupBy('suppliers.name')
            ->orderByDesc(DB::raw('SUM(purchase_returns.total)'))
            ->limit(50)
            ->get()
            ->map(fn ($row): array => ['label' => (string) $row->label, 'count' => (int) $row->count, 'amount' => (string) $row->amount])
            ->all();

        return [
            'count' => (int) ($summary->count ?? 0),
            'qty' => (float) ($qty ?? 0),
            'subtotal' => (string) ($summary->subtotal ?? '0.00'),
            'tax' => (string) ($summary->tax ?? '0.00'),
            'amount' => (string) ($summary->amount ?? '0.00'),
            'refunded' => (string) ($summary->refunded ?? '0.00'),
            'by_supplier' => $bySupplier,
        ];
    }

    /**
     * Server-paginated invoice list. Returns an anonymous paginator so the
     * controller hands the same shape to the page and to the export.
     *
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator
     */
    public function invoices(User $actor, array $filters, int $perPage = 25)
    {
        return $this->scopedPurchases($actor, $filters)
            ->join('suppliers', 'suppliers.id', '=', 'purchases.supplier_id')
            ->select([
                'purchases.id',
                'purchases.purchase_no',
                'purchases.purchase_date',
                'purchases.currency_code',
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
     * Streamed export of exactly the rows the report shows.
     *
     * Shares {@see scopedPurchases()} with the screen, so the CSV can never
     * disagree with the table under the same filters.
     *
     * @param  array<string, mixed>  $filters
     * @return LazyCollection<int, object>
     */
    public function exportRows(User $actor, array $filters)
    {
        return $this->scopedPurchases($actor, $filters)
            ->join('suppliers', 'suppliers.id', '=', 'purchases.supplier_id')
            ->join('branches', 'branches.id', '=', 'purchases.branch_id')
            ->select([
                'purchases.purchase_no',
                'purchases.purchase_date',
                'suppliers.name as supplier',
                'branches.name as branch',
                'purchases.subtotal',
                'purchases.discount',
                'purchases.tax',
                'purchases.shipping_cost',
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
     * Company isolation, branch scoping, optional warehouse/supplier/product
     * filters and date range.
     *
     * @param  array<string, mixed>  $filters
     * @return Builder<Purchase>
     */
    private function scopedPurchases(User $actor, array $filters): Builder
    {
        $query = Purchase::query()->from('purchases');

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

        if (! empty($filters['product_id'])) {
            $query->whereExists(function (Builder $exists) use ($filters): void {
                $exists->select(DB::raw(1))->from('purchase_items')
                    ->whereColumn('purchase_items.purchase_id', 'purchases.id')
                    ->where('purchase_items.product_id', (int) $filters['product_id']);
            });
        }

        if (! empty($filters['category_id'])) {
            $query->whereExists(function (Builder $exists) use ($filters): void {
                $exists->select(DB::raw(1))
                    ->from('purchase_items')
                    ->join('products', 'products.id', '=', 'purchase_items.product_id')
                    ->whereColumn('purchase_items.purchase_id', 'purchases.id')
                    ->where('products.category_id', (int) $filters['category_id']);
            });
        }

        if (! empty($filters['search'])) {
            $search = '%'.$filters['search'].'%';
            $query->where(function (Builder $inner) use ($search): void {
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
     * @param  array<string, mixed>  $filters
     * @return Builder<PurchaseReturn>
     */
    private function scopedReturns(User $actor, array $filters): Builder
    {
        $query = PurchaseReturn::query()->from('purchase_returns');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('purchase_returns.company_id', ReportScope::companyId($actor));
        }

        // Cancelled returns were reversed with a `debit` supplier-ledger
        // entry, so they must not be reported as returned stock or money.
        $query->where('purchase_returns.status', 'completed');

        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('purchase_returns.branch_id', $branchId);
        }

        if (! empty($filters['warehouse_id'])) {
            $query->where('purchase_returns.warehouse_id', (int) $filters['warehouse_id']);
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
}
