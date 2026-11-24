<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Customer;
use App\Models\CustomerLedger;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ReturnReason;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SalesReturn;
use App\Models\SalesReturnItem;
use App\Models\Setting;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Sales returns against completed POS sales.
 *
 * Lifecycle: draft (awaiting approval for high-value returns) → completed,
 * with cancellation (draft → cancelled directly, completed → full reversal).
 * Completed returns are never deleted. The sales CHECK constraint only
 * allows draft|completed|cancelled, so "pending approval" is a draft with
 * no inventory, payment or ledger effects applied yet.
 *
 * Money rule (server-side, pro-rata): a return of F on a sale with
 * total T and paid P splits into cash_out = F·P/T (the payable share) and
 * due_reduction = F − cash_out (taken off the invoice due + ledger).
 * The payable share is paid per refund_now (partial refunds allowed); the
 * unpaid remainder stays as shop credit tracked on the return:
 *   refund_amount = due_reduction + refunded_amount + credit.
 *
 * Stock rule: only 'resalable' lines restore sellable stock (exact batch +
 * level + IN movement). Any other condition quarantines the goods: no
 * level, batch or movement touches sellable inventory; the condition and
 * stock_action stay on the return item for a future quarantine workflow.
 * Expired batches can never come back as resalable.
 */
class SalesReturnService
{
    public const REFUND_METHODS = ['cash', 'bank', 'card', 'mobile', 'store_credit', 'gift_card', 'original', 'none'];

    public function __construct(private readonly LoyaltyService $loyaltyService) {}

    public const CONDITIONS = ['resalable', 'damaged', 'expired', 'opened', 'defective', 'other'];

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, Sale $sale, array $attributes): SalesReturn
    {
        return DB::transaction(function () use ($actor, $sale, $attributes): SalesReturn {
            $locked = Sale::query()->whereKey($sale->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'completed', 422, 'Only completed sales can be returned.');
            abort_unless($locked->trashed() === false, 422, 'Cancelled sales cannot be returned.');

            $inputs = $this->resolveReturnInputs($locked, $attributes);

            $lines = $this->resolveLines($locked, $inputs['items']);
            $totals = $this->priceReturn($locked, $lines);
            $totals = $this->applyRestockingFee($locked, $totals, $attributes['restocking_fee_rate'] ?? $attributes['restock_fee_rate'] ?? null);

            $this->assertRefundable($locked, $totals['refund']);

            $split = $this->splitRefund($locked, $totals['refund']);

            $requestedMethod = $inputs['requestedMethod'];
            $reasonId = $inputs['reasonId'];
            $reasonText = $inputs['reasonText'];

            $return = new SalesReturn;
            $return->company_id = $locked->company_id;
            $return->branch_id = $locked->branch_id;
            $return->sale_id = $locked->id;
            $return->customer_id = $locked->customer_id;
            $return->return_reason_id = $reasonId;
            $return->return_no = 'SR-TMP-'.$locked->id.'-'.time();
            $return->return_date = $attributes['return_date'] ?? today()->toDateString();
            $return->reason = $reasonText !== '' ? mb_substr($reasonText, 0, 1000) : null;
            $return->subtotal = $totals['subtotal'];
            $return->discount = $totals['discount'];
            $return->tax = $totals['tax'];
            $return->total = $totals['refund'];
            $return->refund_amount = $totals['refund'];
            $return->due_reduction = $split['due_reduction'];
            $return->refunded_amount = '0.00';
            $return->restocking_fee = $totals['restocking_fee'];
            $return->restocking_fee_rate = $totals['restocking_fee_rate'];
            $return->is_full = false;
            $return->refund_method = $this->storageMethod($requestedMethod);
            $return->status = 'draft';
            $return->created_by = $actor->id;
            $return->save();

            $return->return_no = 'SR-'.date('Y').'-'.str_pad((string) $return->id, 6, '0', STR_PAD_LEFT);
            $return->save();

            $this->persistReturnItems($locked, $return, $lines);

            AuditLogger::record($actor, 'Sales Return Created', 'sales_return', $return->id, $locked->company_id, $locked->branch_id, [], [
                'return_no' => $return->return_no,
                'sale_no' => $locked->sale_no,
                'refund' => $totals['refund'],
                'method' => $requestedMethod,
            ]);

            if ($this->requiresApproval($actor, $locked, $totals['refund'])) {
                return $return->refresh()->load(['items.product:id,name,code,sku', 'sale:id,sale_no', 'customer:id,name']);
            }

            $this->applyCompletion($actor, $locked, $return->refresh(), $requestedMethod, $split, $attributes);

            return $return->refresh()->load(['items.product:id,name,code,sku', 'sale:id,sale_no', 'customer:id,name']);
        });
    }

    /**
     * Edit a draft return that is held for approval. Drafts have no
     * stock, payment or ledger effects yet, so an edit is a pure
     * header + lines replacement inside one transaction, re-deriving
     * every money figure server-side exactly like create().
     *
     * @param  array<string, mixed>  $attributes
     */
    public function updateDraft(User $actor, SalesReturn $salesReturn, array $attributes): SalesReturn
    {
        return DB::transaction(function () use ($actor, $salesReturn, $attributes): SalesReturn {
            $locked = SalesReturn::query()->whereKey($salesReturn->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'draft', 422, 'Only draft returns can be edited.');

            $sale = Sale::query()->whereKey($locked->sale_id)->lockForUpdate()->firstOrFail();

            abort_unless($sale->status === 'completed', 422, 'Only returns of completed sales can be edited.');
            abort_unless($sale->trashed() === false, 422, 'Cancelled sales cannot be returned.');

            $inputs = $this->resolveReturnInputs($sale, $attributes);

            $lines = $this->resolveLines($sale, $inputs['items']);
            $totals = $this->priceReturn($sale, $lines);
            $totals = $this->applyRestockingFee($sale, $totals, $attributes['restocking_fee_rate'] ?? $attributes['restock_fee_rate'] ?? null);

            $this->assertRefundable($sale, $totals['refund']);

            $split = $this->splitRefund($sale, $totals['refund']);

            $locked->return_reason_id = $inputs['reasonId'];
            $locked->return_date = $attributes['return_date'] ?? $locked->return_date;
            $locked->reason = $inputs['reasonText'] !== '' ? mb_substr($inputs['reasonText'], 0, 1000) : null;
            $locked->subtotal = $totals['subtotal'];
            $locked->discount = $totals['discount'];
            $locked->tax = $totals['tax'];
            $locked->total = $totals['refund'];
            $locked->refund_amount = $totals['refund'];
            $locked->due_reduction = $split['due_reduction'];
            $locked->refunded_amount = '0.00';
            $locked->restocking_fee = $totals['restocking_fee'];
            $locked->restocking_fee_rate = $totals['restocking_fee_rate'];
            $locked->is_full = false;
            $locked->refund_method = $this->storageMethod($inputs['requestedMethod']);
            $locked->save();

            $locked->items()->delete();

            $this->persistReturnItems($sale, $locked, $lines);

            AuditLogger::record($actor, 'Sales Return Updated', 'sales_return', $locked->id, $locked->company_id, $locked->branch_id, [
                'refund_amount' => (string) $salesReturn->refund_amount,
            ], [
                'refund_amount' => $totals['refund'],
                'reason' => $locked->reason,
            ]);

            return $locked->refresh()->load(['items.product:id,name,code,sku', 'sale:id,sale_no', 'customer:id,name']);
        });
    }

    /**
     * Delete a draft return entirely. Drafts carry no stock, payment or
     * ledger effects, so removing them is safe (kept as soft deletes).
     * Completed returns are reversed via cancel() and can never be deleted.
     */
    public function deleteDraft(User $actor, SalesReturn $salesReturn): void
    {
        DB::transaction(function () use ($actor, $salesReturn): void {
            $locked = SalesReturn::query()->whereKey($salesReturn->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'draft', 422, 'Only draft returns can be deleted. Completed returns can be cancelled instead.');

            AuditLogger::record($actor, 'Sales Return Deleted', 'sales_return', $locked->id, $locked->company_id, $locked->branch_id, [
                'return_no' => $locked->return_no,
                'refund_amount' => (string) $locked->refund_amount,
            ], []);

            $locked->items()->delete();
            $locked->delete();
        });
    }

    /**
     * Complete (approve) a draft return: re-validates returnable quantities
     * under lock — so concurrent returns can never over-return — then
     * applies stock, refund, ledger and sale-state effects atomically.
     *
     * @param  array<string, mixed>  $attributes  refund_now?, wallet_provider?
     */
    public function complete(User $actor, SalesReturn $salesReturn, array $attributes = []): SalesReturn
    {
        return DB::transaction(function () use ($actor, $salesReturn, $attributes): SalesReturn {
            $locked = SalesReturn::query()->whereKey($salesReturn->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'draft', 422, 'Only draft returns can be completed.');

            $sale = Sale::query()->whereKey($locked->sale_id)->lockForUpdate()->firstOrFail();

            abort_unless($sale->status === 'completed', 422, 'Only returns of completed sales can be completed.');
            abort_unless($sale->trashed() === false, 422, 'Cancelled sales cannot be returned.');

            $requestedMethod = $this->requestedMethodFor($locked);
            $split = ['cash_out' => bcsub((string) $locked->refund_amount, (string) ($locked->due_reduction ?? 0), 2), 'due_reduction' => (string) ($locked->due_reduction ?? 0)];

            $this->applyCompletion($actor, $sale, $locked, $requestedMethod, $split, $attributes);

            AuditLogger::record($actor, 'Sales Return Approved', 'sales_return', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'draft'], ['status' => 'completed']);

            return $locked->refresh();
        });
    }

    /**
     * Pay out part (or all) of the remaining shop credit on a completed
     * return. Row-locked + remaining-checked, so double submits and
     * duplicates cannot over-refund.
     */
    public function recordRefund(User $actor, SalesReturn $salesReturn, string $amount): SalesReturn
    {
        return DB::transaction(function () use ($actor, $salesReturn, $amount): SalesReturn {
            $locked = SalesReturn::query()->whereKey($salesReturn->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'completed', 422, 'Refunds can only be recorded on completed returns.');
            abort_unless($locked->refund_method !== 'none', 422, 'This return was recorded with no refund.');

            $remaining = bcsub(bcsub((string) $locked->refund_amount, (string) ($locked->due_reduction ?? 0), 2), (string) ($locked->refunded_amount ?? 0), 2);

            if (! is_numeric($amount) || bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Refund amount must be greater than zero.']);
            }

            if (bccomp($amount, $remaining, 2) === 1) {
                throw ValidationException::withMessages(['amount' => "Only {$remaining} is still refundable on this return."]);
            }

            $this->payout($actor, $locked, $this->requestedMethodFor($locked), bcadd($amount, '0', 2), null);

            $locked->refunded_amount = bcadd((string) ($locked->refunded_amount ?? 0), $amount, 2);
            $locked->save();

            AuditLogger::record($actor, 'Return Refund Recorded', 'sales_return', $locked->id, $locked->company_id, $locked->branch_id, ['refunded' => (string) $salesReturn->refunded_amount], ['refunded' => (string) $locked->refunded_amount, 'paid_now' => bcadd($amount, '0', 2)]);

            return $locked->refresh();
        });
    }

    /**
     * Cancel a return. Drafts cancel directly (no effects were applied).
     * Completed returns reverse everything: restocked quantities go out
     * again, out-payments are voided, the ledger credit is reversed, and
     * the sale state is recomputed from the remaining completed returns.
     */
    public function cancel(User $actor, SalesReturn $salesReturn, string $reason): SalesReturn
    {
        $cleanReason = trim($reason);

        if ($cleanReason === '') {
            throw ValidationException::withMessages(['reason' => 'A cancellation reason is required.']);
        }

        return DB::transaction(function () use ($actor, $salesReturn, $cleanReason): SalesReturn {
            $locked = SalesReturn::query()->whereKey($salesReturn->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['draft', 'completed'], true), 422, 'Only draft or completed returns can be cancelled.');

            if ($locked->status === 'draft') {
                $locked->status = 'cancelled';
                $locked->reason = trim(($locked->reason !== null && $locked->reason !== '' ? $locked->reason.' | ' : '')."Cancelled: {$cleanReason}");
                $locked->save();

                AuditLogger::record($actor, 'Sales Return Cancelled', 'sales_return', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'draft'], ['status' => 'cancelled', 'reason' => $cleanReason]);

                return $locked->refresh();
            }

            $sale = Sale::query()->whereKey($locked->sale_id)->lockForUpdate()->firstOrFail();

            abort_unless($sale->status !== 'cancelled', 422, 'Returns of cancelled sales cannot be reversed. Cancel the sale cancellation flow instead.');

            foreach ($locked->items()->orderBy('id')->get() as $item) {
                $saleItem = SaleItem::query()->whereKey($item->sale_item_id)->lockForUpdate()->firstOrFail();

                if (($item->stock_action ?? 'restock') === 'restock') {
                    $this->deductStock($actor, $sale, $locked, $saleItem, (string) $item->quantity);
                }

                $saleItem->returned_quantity = bcsub((string) ($saleItem->returned_quantity ?? 0), (string) $item->quantity, 3);

                if (bccomp((string) $saleItem->returned_quantity, '0', 3) === -1) {
                    $saleItem->returned_quantity = '0.000';
                }

                $saleItem->is_returned = false;
                $saleItem->save();
            }

            Payment::query()
                ->where('company_id', $locked->company_id)
                ->where('direction', 'out')
                ->where('reference_no', $locked->return_no)
                ->where('status', 'completed')
                ->lockForUpdate()
                ->get()
                ->each(function (Payment $payment) use ($cleanReason): void {
                    $payment->status = 'cancelled';
                    $payment->note = trim(($payment->note !== null && $payment->note !== '' ? $payment->note.' | ' : '')."Voided by return cancellation ({$cleanReason})");
                    $payment->save();
                });

            if ($sale->customer_id !== null && bccomp((string) ($locked->due_reduction ?? 0), '0', 2) === 1) {
                $customer = Customer::query()->whereKey($sale->customer_id)->lockForUpdate()->firstOrFail();
                $before = (string) ($customer->current_balance ?? 0);
                $after = bcadd($before, (string) $locked->due_reduction, 2);
                $customer->current_balance = $after;
                $customer->save();

                CustomerLedger::query()->create([
                    'company_id' => $locked->company_id,
                    'customer_id' => $customer->id,
                    'type' => 'adjustment',
                    'reference_type' => 'sales_return',
                    'reference_id' => $locked->id,
                    'amount' => (string) $locked->due_reduction,
                    'balance_before' => $before,
                    'balance_after' => $after,
                    'note' => "Reversal of return {$locked->return_no} due reduction",
                    'created_by' => $actor->id,
                ]);

                $sale->due_amount = bcadd((string) $sale->due_amount, (string) $locked->due_reduction, 2);
                $sale->payment_status = bccomp((string) $sale->due_amount, '0', 2) === 0 ? 'paid' : 'partial';
                $sale->save();
            }

            $this->refreshSaleReturnState($sale->refresh());

            $locked->status = 'cancelled';
            $locked->reason = trim(($locked->reason !== null && $locked->reason !== '' ? $locked->reason.' | ' : '')."Cancelled: {$cleanReason}");
            $locked->save();

            AuditLogger::record($actor, 'Sales Return Cancelled', 'sales_return', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'completed'], ['status' => 'cancelled', 'reason' => $cleanReason]);

            return $locked->refresh();
        });
    }

    /**
     * High-value returns need a manager: at or above the company threshold
     * (Setting sales_return_approval_threshold, default 1000) a creator
     * without the approve permission leaves the return as a draft.
     */
    public function requiresApproval(User $actor, Sale $sale, string $refund): bool
    {
        if (bccomp($refund, $this->approvalThreshold($sale->company_id), 2) === -1) {
            return false;
        }

        return ! ($actor->isPlatform() || $actor->hasPermission('sales.approve_return'));
    }

    public function approvalThreshold(int $companyId): string
    {
        $raw = Setting::query()
            ->where('company_id', $companyId)
            ->where('key', 'sales_return_approval_threshold')
            ->value('value');

        if (is_array($raw)) {
            $raw = $raw['amount'] ?? null;
        }

        if (is_numeric($raw) && bccomp((string) $raw, '0', 2) === 1) {
            return bcadd((string) $raw, '0', 2);
        }

        return '1000.00';
    }

    private function assertReason(int $companyId, ?int $reasonId, string $reasonText): void
    {
        if ($reasonId !== null) {
            $reason = ReturnReason::query()
                ->where('company_id', $companyId)
                ->whereKey($reasonId)
                ->where('is_active', true)
                ->first();

            if ($reason === null) {
                throw ValidationException::withMessages(['return_reason_id' => 'The selected return reason is invalid.']);
            }

            if (($reason->category === 'other' || strtolower((string) $reason->name) === 'other') && $reasonText === '') {
                throw ValidationException::withMessages(['reason' => 'A description is required when the reason is Other.']);
            }

            return;
        }

        if ($reasonText === '') {
            throw ValidationException::withMessages(['return_reason_id' => 'A return reason is required.']);
        }
    }

    /**
     * Applies completion effects for a draft return. Must run with the sale
     * row locked: re-validates every stored line against the CURRENT
     * returnable quantity, so two concurrent completions can never
     * over-return the same line.
     *
     * @param  array{cash_out: string, due_reduction: string}  $split
     * @param  array<string, mixed>  $attributes
     */
    private function applyCompletion(User $actor, Sale $sale, SalesReturn $return, string $requestedMethod, array $split, array $attributes): void
    {
        // A completed return takes back whatever loyalty points the original
        // sale earned, so points cannot be farmed by buying and returning.
        // An already-spent balance simply absorbs the reversal.
        $this->loyaltyService->reverseEarnedPoints($actor, $sale, (string) ($return->reason ?? ''));

        $this->assertRefundable($sale, (string) $return->refund_amount);

        foreach ($return->items()->orderBy('id')->get() as $item) {
            $saleItem = SaleItem::query()->whereKey($item->sale_item_id)->lockForUpdate()->firstOrFail();

            abort_unless((int) $saleItem->sale_id === (int) $sale->id, 422, 'Return lines do not belong to this sale.');

            $returnable = bcsub((string) $saleItem->quantity, (string) ($saleItem->returned_quantity ?? 0), 3);

            abort_unless(bccomp((string) $item->quantity, $returnable, 3) !== 1, 422, "Only {$returnable} can still be returned for one of the lines.");

            $saleItem->returned_quantity = bcadd((string) ($saleItem->returned_quantity ?? 0), (string) $item->quantity, 3);
            $saleItem->is_returned = bccomp((string) $saleItem->returned_quantity, (string) $saleItem->quantity, 3) >= 0;
            $saleItem->save();

            if (($item->stock_action ?? 'restock') === 'restock') {
                $this->restoreStock($actor, $sale, $return, $saleItem, (string) $item->quantity);
            }
        }

        $this->applyRefund($actor, $sale, $return->refresh(), $requestedMethod, $split, $attributes['wallet_provider'] ?? null, $attributes['refund_now'] ?? null);

        $this->refreshSaleReturnState($sale->refresh(), $return);

        $return->status = 'completed';
        $return->save();
    }

    /**
     * Shared validation for return payloads: items present, method known,
     * credit-like methods need a registered customer, and the reason
     * (structured reason or free text) is valid for the company.
     *
     * @return array{items: array<int, mixed>, requestedMethod: string, reasonId: ?int, reasonText: string}
     */
    private function resolveReturnInputs(Sale $sale, array $attributes): array
    {
        $items = $attributes['items'] ?? [];

        if (! is_array($items) || $items === []) {
            throw ValidationException::withMessages(['items' => 'Select at least one item to return.']);
        }

        $requestedMethod = (string) ($attributes['refund_method'] ?? 'original');

        abort_unless(in_array($requestedMethod, self::REFUND_METHODS, true), 422, 'Invalid refund method.');

        if (in_array($requestedMethod, ['store_credit', 'gift_card'], true)) {
            abort_unless($sale->customer_id !== null, 422, 'Store credit and gift card refunds require a registered customer.');
        }

        $reasonId = isset($attributes['return_reason_id']) && $attributes['return_reason_id'] !== null && $attributes['return_reason_id'] !== ''
            ? (int) $attributes['return_reason_id']
            : null;
        $reasonText = isset($attributes['reason']) && is_string($attributes['reason']) ? trim($attributes['reason']) : '';

        $this->assertReason($sale->company_id, $reasonId, $reasonText);

        return [
            'items' => $items,
            'requestedMethod' => $requestedMethod,
            'reasonId' => $reasonId,
            'reasonText' => $reasonText,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     */
    private function persistReturnItems(Sale $sale, SalesReturn $return, array $lines): void
    {
        foreach ($lines as $line) {
            /** @var SaleItem $saleItem */
            $saleItem = $line['sale_item'];

            SalesReturnItem::query()->create([
                'company_id' => $sale->company_id,
                'sales_return_id' => $return->id,
                'sale_item_id' => $saleItem->id,
                'product_id' => $saleItem->product_id,
                'quantity' => $line['quantity'],
                'unit_price' => $saleItem->unit_price,
                'cost_price' => $saleItem->cost_price,
                'tax_rate' => $saleItem->tax_rate,
                'line_total' => $line['line_total'],
                'reason' => $line['reason'],
                'condition' => $line['condition'],
                'stock_action' => $line['condition'] === 'resalable' ? 'restock' : 'quarantine',
            ]);
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    private function resolveLines(Sale $sale, array $items): array
    {
        $lines = [];
        $seen = [];

        foreach (array_values($items) as $index => $item) {
            $saleItemId = (int) ($item['sale_item_id'] ?? 0);

            if (isset($seen[$saleItemId])) {
                throw ValidationException::withMessages(["items.{$index}.sale_item_id" => 'Each sale line may appear only once per return.']);
            }

            $seen[$saleItemId] = true;

            $saleItem = SaleItem::query()
                ->where('sale_id', $sale->id)
                ->whereKey($saleItemId)
                ->first();

            if ($saleItem === null) {
                throw ValidationException::withMessages(["items.{$index}.sale_item_id" => 'One of the selected sale lines is invalid.']);
            }

            $quantity = (string) ($item['quantity'] ?? '0');

            if (! is_numeric($quantity) || bccomp($quantity, '0', 3) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => 'Return quantity must be greater than zero.']);
            }

            $returnable = bcsub((string) $saleItem->quantity, (string) ($saleItem->returned_quantity ?? 0), 3);

            if (bccomp($quantity, $returnable, 3) === 1) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => "Only {$returnable} can still be returned for this line."]);
            }

            $condition = isset($item['condition']) && is_string($item['condition']) ? strtolower(trim($item['condition'])) : 'resalable';

            if (! in_array($condition, self::CONDITIONS, true)) {
                throw ValidationException::withMessages(["items.{$index}.condition" => 'Invalid return condition.']);
            }

            $this->assertBatchAllows($sale, $saleItem, $condition, $index);

            $lines[] = [
                'sale_item' => $saleItem,
                'quantity' => bcadd($quantity, '0', 3),
                'reason' => isset($item['reason']) && is_string($item['reason']) ? mb_substr(trim($item['reason']), 0, 500) : null,
                'condition' => $condition,
                'line_total' => '0.00',
            ];
        }

        return $lines;
    }

    /**
     * Expired batches can never come back as resalable stock: the line
     * must be quarantined with a non-resalable condition instead.
     */
    private function assertBatchAllows(Sale $sale, SaleItem $saleItem, string $condition, int $index): void
    {
        if ($condition === 'resalable' && $saleItem->batch_id !== null) {
            $batch = Batch::query()->whereKey($saleItem->batch_id)->first();

            $expired = $batch !== null && (
                ($batch->status ?? null) === 'expired'
                || ($batch->expiry_date !== null && $batch->expiry_date->isPast())
            );

            if ($expired) {
                throw ValidationException::withMessages(["items.{$index}.condition" => 'This batch is expired and cannot be returned to sellable stock. Quarantine it instead.']);
            }
        }
    }

    /**
     * Server-side pricing: each returned unit carries its original
     * unit price, discount share and tax share pro-rata. Never trusts
     * frontend totals.
     *
     * Math per line (matches PosService line totals):
     *   gross        = unit_price * return_qty
     *   line_discount = saleItem.discount * (return_qty / saleQty)
     *   line_tax     = saleItem.tax_amount * (return_qty / saleQty)
     *   line_total   = exclusive: gross - discount + tax
     *                  inclusive: gross - discount   (tax lives INSIDE price)
     *
     * Fix vs old code: refund was `net` when ALL lines inclusive,
     * else `net + tax`. For mixed carts that added inclusive tax ON TOP
     * (double-count). Now refund = SUM(line_total), and tax column is
     * only the EXCLUSIVE tax portion (inclusive tax is reported inside
     * subtotal-discount, never added again) — matching PosService
     * `total = subtotal - total_discount + exclusive_tax`.
     *
     * @param  array<int, array<string, mixed>>  $lines
     * @return array{subtotal: string, discount: string, tax: string, refund: string, restocking_fee: string, restocking_fee_rate: string}
     */
    private function priceReturn(Sale $sale, array &$lines): array
    {
        $subtotal = '0';
        $discount = '0';
        $exclusiveTax = '0';
        $reportedTax = '0';
        $refund = '0';

        foreach ($lines as $k => $line) {
            /** @var SaleItem $saleItem */
            $saleItem = $line['sale_item'];
            $share = bcdiv($line['quantity'], (string) $saleItem->quantity, 8);

            $gross = bcmul((string) $saleItem->unit_price, $line['quantity'], 2);
            $lineDiscount = bcmul((string) ($saleItem->discount ?? 0), $share, 2);
            $lineTax = bcmul((string) ($saleItem->tax_amount ?? 0), $share, 2);

            $product = Product::query()->whereKey($saleItem->product_id)->first();
            $inclusive = $product !== null && (bool) ($product->tax_inclusive ?? false);

            $net = bcsub($gross, $lineDiscount, 2);

            $lineTotal = $inclusive
                ? $net
                : bcadd($net, $lineTax, 2);

            $lines[$k]['line_total'] = bcadd($lineTotal, '0', 2);

            $subtotal = bcadd($subtotal, $gross, 2);
            $discount = bcadd($discount, $lineDiscount, 2);
            $reportedTax = bcadd($reportedTax, $lineTax, 2);

            if (! $inclusive) {
                $exclusiveTax = bcadd($exclusiveTax, $lineTax, 2);
            }

            $refund = bcadd($refund, $lineTotal, 2);
        }

        return [
            'subtotal' => bcadd($subtotal, '0', 2),
            'discount' => bcadd($discount, '0', 2),
            // Exclusive tax only — inclusive tax is embedded, see docblock.
            'tax' => bcadd($exclusiveTax, '0', 2),
            'refund' => bccomp($refund, '0', 2) === 1 ? bcadd($refund, '0', 2) : '0.00',
            'restocking_fee' => '0.00',
            'restocking_fee_rate' => '0.00',
        ];
    }

    /**
     * Optional restocking fee: a % deducted from the customer refund.
     * Fee is recorded for reporting but the customer still gets
     * fee-share pro-rata in paid amount; due_reduction covers the rest.
     *
     * @param  array{subtotal: string, discount: string, tax: string, refund: string, restocking_fee: string, restocking_fee_rate: string}  $totals
     * @return array{subtotal: string, discount: string, tax: string, refund: string, restocking_fee: string, restocking_fee_rate: string}
     */
    private function applyRestockingFee(Sale $sale, array $totals, mixed $rate): array
    {
        $rateStr = is_numeric($rate) ? bcadd((string) $rate, '0', 2) : '0.00';

        if (bccomp($rateStr, '0', 2) !== 1) {
            return $totals;
        }

        abort_if(bccomp($rateStr, '100', 2) === 1, 422, 'Restocking fee rate cannot exceed 100%.');

        $fee = bcmul($totals['refund'], bcdiv($rateStr, '100', 6), 2);

        if (bccomp($fee, $totals['refund'], 2) === 1) {
            $fee = (string) $totals['refund'];
        }

        $totals['restocking_fee'] = bcadd($fee, '0', 2);
        $totals['restocking_fee_rate'] = bcadd($rateStr, '0', 2);
        $totals['refund'] = bccomp(bcsub($totals['refund'], $fee, 2), '0', 2) === 1
            ? bcadd(bcsub($totals['refund'], $fee, 2), '0', 2)
            : '0.00';

        return $totals;
    }

    private function assertRefundable(Sale $sale, string $refund): void
    {
        if (bccomp($refund, '0', 2) !== 1) {
            throw ValidationException::withMessages(['items' => 'The return total must be greater than zero.']);
        }

        $refunded = (string) ($sale->returns()->where('status', 'completed')->sum('refund_amount') ?? 0);

        if (bccomp(bcadd($refunded, $refund, 2), (string) $sale->total, 2) === 1) {
            throw ValidationException::withMessages(['items' => "Total refunds ({$refunded} already refunded) cannot exceed the sale total of {$sale->total}."]);
        }
    }

    /**
     * Split a refund into payable-cash vs due-reduction.
     *
     * Money rule (server-side, pro-rata): a return of F on a sale with
     * total T and paid P splits into cash_out = F·P/T and
     * due_reduction = F − cash_out (taken off the invoice due + ledger).
     *
     * Fix vs old code: `cashRefundedSoFar` summed `refund_amount -
     * due_reduction` — i.e. CASH-OUT capacity, not money actually paid.
     * A previous return paid only partially via `refund_now` left
     * credit outstanding, yet the next return treated that unpaid credit
     * as already refunded, capping cash_out too low and shoving it into
     * due_reduction. Now we sum `refunded_amount` (actually paid out)
     * instead, and cap due_reduction by the sale's CURRENT due_amount
     * so successive returns cannot drive due negative.
     *
     * @return array{cash_out: string, due_reduction: string}
     */
    private function splitRefund(Sale $sale, string $refund): array
    {
        $total = (string) $sale->total;
        $paid = (string) ($sale->paid_amount ?? 0);

        if (bccomp($total, '0', 2) !== 1) {
            $due = bccomp((string) ($sale->due_amount ?? 0), $refund, 2) === -1
                ? (string) ($sale->due_amount ?? 0)
                : $refund;

            return ['cash_out' => bcadd(bcsub($refund, $due, 2), '0', 2), 'due_reduction' => bcadd($due, '0', 2)];
        }

        $cashOut = bcdiv(bcmul($refund, $paid, 4), $total, 2);

        $paidSoFar = (string) ($sale->returns()->where('status', 'completed')->sum('refunded_amount') ?? 0);
        $cashRemaining = bcsub($paid, (string) $paidSoFar, 2);

        if (bccomp($cashRemaining, '0', 2) === -1) {
            $cashRemaining = '0.00';
        }

        if (bccomp($cashOut, $cashRemaining, 2) === 1) {
            $cashOut = $cashRemaining;
        }

        if (bccomp($cashOut, '0', 2) === -1) {
            $cashOut = '0.00';
        }

        $due = bcsub($refund, $cashOut, 2);
        $currentDue = (string) ($sale->due_amount ?? 0);

        if (bccomp($currentDue, '0', 2) === -1) {
            $currentDue = '0.00';
        }

        if (bccomp($due, $currentDue, 2) === 1) {
            $due = $currentDue;
        }

        // If due cannot absorb the unpaid share, cap total refundable
        // payout at cash + remaining due by moving excess to cash_out
        // only up to what was actually paid; leftover beyond that is
        // held as shop credit via refunded_amount tracking on a later
        // recordRefund — but for split purposes, keep due capped.
        if (bccomp(bcadd($cashOut, $due, 2), $refund, 2) === -1) {
            $short = bcsub($refund, bcadd($cashOut, $due, 2), 2);
            $extraCash = bcsub($cashRemaining, $cashOut, 2);

            if (bccomp($extraCash, '0', 2) === 1) {
                $move = bccomp($extraCash, $short, 2) === -1 ? $extraCash : $short;
                $cashOut = bcadd($cashOut, $move, 2);
                $due = bcadd($due, bcsub($short, $move, 2), 2);
                // Any remainder stays as return credit: it is the
                // difference between refund_amount and (cash_out +
                // due_reduction), paid later via recordRefund.
            }
        }

        return [
            'cash_out' => bcadd($cashOut, '0', 2),
            'due_reduction' => bcadd($due, '0', 2),
        ];
    }

    /**
     * The sales_returns CHECK allows original|cash|store_credit|gift_card|
     * none: bank/card/mobile payouts are stored as original with the real
     * method kept on the out-payment row.
     */
    private function storageMethod(string $requested): string
    {
        return in_array($requested, ['cash', 'store_credit', 'gift_card', 'none'], true) ? $requested : 'original';
    }

    /**
     * Recover the requested (frontend-facing) method from a stored return:
     * stored 'original' means the sale's own first payment method unless an
     * out-payment already recorded a more specific one.
     */
    private function requestedMethodFor(SalesReturn $return): string
    {
        if ($return->refund_method !== 'original') {
            return $return->refund_method;
        }

        $recorded = Payment::query()
            ->where('company_id', $return->company_id)
            ->where('direction', 'out')
            ->where('reference_no', $return->return_no)
            ->orderBy('id')
            ->value('payment_method');

        return is_string($recorded) && $recorded !== '' ? $recorded : 'original';
    }

    private function paymentMethodFor(Sale $sale, string $requested): string
    {
        if (in_array($requested, ['cash', 'bank', 'card', 'mobile', 'store_credit', 'gift_card'], true)) {
            return $requested;
        }

        $first = Payment::query()
            ->where('company_id', $sale->company_id)
            ->where('direction', 'in')
            ->where('reference_no', $sale->sale_no)
            ->where('status', 'completed')
            ->orderBy('id')
            ->value('payment_method');

        return is_string($first) && $first !== '' ? $first : 'cash';
    }

    private function applyRefund(User $actor, Sale $sale, SalesReturn $return, string $requestedMethod, array $split, mixed $walletProvider = null, mixed $refundNow = null): void
    {
        $cashOut = $split['cash_out'];
        $dueReduction = $split['due_reduction'];

        if (bccomp($dueReduction, '0', 2) === 1) {
            $sale->due_amount = bcsub((string) $sale->due_amount, $dueReduction, 2);

            if (bccomp((string) $sale->due_amount, '0', 2) === -1) {
                $sale->due_amount = '0.00';
            }

            $sale->payment_status = bccomp((string) $sale->due_amount, '0', 2) === 0 ? 'paid' : 'partial';
            $sale->save();

            if ($sale->customer_id !== null) {
                $customer = Customer::query()->whereKey($sale->customer_id)->lockForUpdate()->firstOrFail();
                $before = (string) ($customer->current_balance ?? 0);
                $after = bcsub($before, $dueReduction, 2);
                $customer->current_balance = $after;
                $customer->save();

                CustomerLedger::query()->create([
                    'company_id' => $sale->company_id,
                    'customer_id' => $customer->id,
                    'type' => 'credit',
                    'reference_type' => 'sales_return',
                    'reference_id' => $return->id,
                    'amount' => bcsub('0', $dueReduction, 2),
                    'balance_before' => $before,
                    'balance_after' => $after,
                    'note' => "Return {$return->return_no} against {$sale->sale_no}",
                    'created_by' => $actor->id,
                ]);
            }
        }

        if ($requestedMethod === 'none' || bccomp($cashOut, '0', 2) !== 1) {
            $return->refunded_amount = '0.00';
            $return->save();

            return;
        }

        $now = is_numeric($refundNow) ? bcadd((string) $refundNow, '0', 2) : $cashOut;

        if (bccomp($now, '0', 2) !== 1) {
            $return->refunded_amount = '0.00';
            $return->save();

            return;
        }

        if (bccomp($now, $cashOut, 2) === 1) {
            throw ValidationException::withMessages(['refund_now' => "Refund now cannot exceed the payable share of {$cashOut}."]);
        }

        $this->payout($actor, $return, $requestedMethod, $now, $walletProvider);

        $return->refunded_amount = $now;
        $return->save();
    }

    private function payout(User $actor, SalesReturn $return, string $requestedMethod, string $amount, mixed $walletProvider): void
    {
        $sale = Sale::query()->whereKey($return->sale_id)->firstOrFail();
        $method = $this->paymentMethodFor($sale, $requestedMethod);

        // NOTE: store-credit refunds are recorded as store_credit
        // out-payments on purpose. StoreCreditService::refundToCredit writes
        // branch_id/currency columns that do not exist in the current
        // store_credits schema, so routing through it would hard-fail;
        // the payment row keeps the refund fully reconcilable until that
        // drift is fixed with a proper migration.
        Payment::query()->create([
            'company_id' => $sale->company_id,
            'branch_id' => $sale->branch_id,
            'register_session_id' => $sale->register_session_id,
            'party_type' => 'customer',
            'party_id' => $sale->customer_id,
            'payment_method' => $method,
            'amount' => $amount,
            'direction' => 'out',
            'status' => 'completed',
            'paid_by' => $actor->id,
            'paid_at' => now(),
            'reference_no' => $return->return_no,
            'wallet_provider' => $requestedMethod === 'mobile' && is_string($walletProvider) ? mb_substr($walletProvider, 0, 50) : null,
            'note' => "Refund {$return->return_no} for sale {$sale->sale_no} via {$requestedMethod}",
        ]);
    }

    private function restoreStock(User $actor, Sale $sale, SalesReturn $return, SaleItem $saleItem, string $quantity): void
    {
        $level = StockLevel::query()
            ->where('company_id', $sale->company_id)
            ->where('warehouse_id', $sale->warehouse_id)
            ->where('product_id', $saleItem->product_id)
            ->when($saleItem->batch_id === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $saleItem->batch_id))
            ->lockForUpdate()
            ->first();

        if ($level === null) {
            $level = StockLevel::query()->create([
                'company_id' => $sale->company_id,
                'branch_id' => $sale->branch_id,
                'warehouse_id' => $sale->warehouse_id,
                'product_id' => $saleItem->product_id,
                'batch_id' => $saleItem->batch_id,
                'quantity' => '0',
                'reserved_quantity' => '0',
            ]);
            $level = StockLevel::query()->whereKey($level->id)->lockForUpdate()->firstOrFail();
        }

        $level->quantity = bcadd((string) ($level->quantity ?? 0), $quantity, 3);
        $level->save();

        if ($saleItem->batch_id !== null) {
            $batch = Batch::query()->whereKey($saleItem->batch_id)->lockForUpdate()->first();

            if ($batch !== null) {
                $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), $quantity, 3);

                if ($batch->status === 'exhausted' && bccomp((string) $batch->remaining_qty, '0', 3) === 1) {
                    $batch->status = 'active';
                }

                $batch->save();
            }
        }

        StockMovement::query()->create([
            'company_id' => $sale->company_id,
            'branch_id' => $sale->branch_id,
            'warehouse_id' => $sale->warehouse_id,
            'product_id' => $saleItem->product_id,
            'variant_id' => $saleItem->variant_id,
            'batch_id' => $saleItem->batch_id,
            'reference_type' => 'sales_return',
            'reference_id' => $return->id,
            'reference_no' => $return->return_no,
            'movement_type' => 'IN',
            'quantity' => $quantity,
            'unit_cost' => (string) ($saleItem->cost_price ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => 'Sales return '.$return->return_no,
            'created_by' => $actor->id,
        ]);
    }

    private function deductStock(User $actor, Sale $sale, SalesReturn $return, SaleItem $saleItem, string $quantity): void
    {
        $level = StockLevel::query()
            ->where('company_id', $sale->company_id)
            ->where('warehouse_id', $sale->warehouse_id)
            ->where('product_id', $saleItem->product_id)
            ->when($saleItem->batch_id === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $saleItem->batch_id))
            ->lockForUpdate()
            ->firstOrFail();

        $available = bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);

        abort_unless(bccomp($available, $quantity, 3) !== -1, 422, 'Insufficient stock to reverse this return.');

        $level->quantity = bcsub((string) ($level->quantity ?? 0), $quantity, 3);
        $level->save();

        if ($saleItem->batch_id !== null) {
            $batch = Batch::query()->whereKey($saleItem->batch_id)->lockForUpdate()->firstOrFail();
            abort_unless(bccomp((string) ($batch->remaining_qty ?? 0), $quantity, 3) !== -1, 422, 'Insufficient batch stock to reverse this return.');
            $batch->remaining_qty = bcsub((string) ($batch->remaining_qty ?? 0), $quantity, 3);

            if (bccomp((string) $batch->remaining_qty, '0', 3) === 0) {
                $batch->status = 'exhausted';
            }

            $batch->save();
        }

        StockMovement::query()->create([
            'company_id' => $sale->company_id,
            'branch_id' => $sale->branch_id,
            'warehouse_id' => $sale->warehouse_id,
            'product_id' => $saleItem->product_id,
            'variant_id' => $saleItem->variant_id,
            'batch_id' => $saleItem->batch_id,
            'reference_type' => 'sales_return',
            'reference_id' => $return->id,
            'reference_no' => $return->return_no,
            'movement_type' => 'OUT',
            'quantity' => $quantity,
            'unit_cost' => (string) ($saleItem->cost_price ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => 'Return cancellation '.$return->return_no,
            'created_by' => $actor->id,
        ]);
    }

    /**
     * Recompute the sale's return state from all remaining completed
     * returns: 'returned' only while every line is fully covered. Also
     * flags the triggering return as full when it completed the sale.
     */
    private function refreshSaleReturnState(Sale $sale, ?SalesReturn $trigger = null): void
    {
        $open = $sale->items()
            ->where(function ($query): void {
                $query->where('is_returned', false)
                    ->orWhereRaw('returned_quantity < quantity');
            })
            ->exists();

        $sale->status = $open ? 'completed' : 'returned';
        $sale->save();

        if ($trigger !== null) {
            $trigger->is_full = ! $open;
            $trigger->save();
        }
    }
}
