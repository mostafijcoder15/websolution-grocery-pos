<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Customer;
use App\Models\CustomerLedger;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Management-layer operations for completed POS sales.
 *
 * POS checkout itself stays in PosService. This service owns everything that
 * happens afterwards: cancelling a completed sale (with full financial and
 * inventory reversal) and sale-scoped payment history. All operations are
 * transactional, company-scoped by the caller, and auditable — sales are
 * never physically deleted.
 */
class SaleService
{
    public function __construct(private readonly CustomerPaymentService $customerPayments) {}

    /**
     * Cancel a completed sale and reverse its effects.
     *
     * Guards: only completed sales; no completed return against the sale;
     * no third-party due-collection payments allocated to the sale (reverse
     * those via Customer Payments first). Reverses, atomically:
     * stock (IN movements), checkout in-payments (cancelled) + one
     * compensating out-payment when money was tendered, the customer due
     * ledger entry, and customer stats. The sale row stays with
     * status=cancelled.
     */
    public function cancel(User $actor, Sale $sale, string $reason): Sale
    {
        $cleanReason = trim($reason);

        if ($cleanReason === '') {
            throw ValidationException::withMessages(['reason' => 'A cancellation reason is required.']);
        }

        return DB::transaction(function () use ($actor, $sale, $cleanReason): Sale {
            $locked = Sale::query()->whereKey($sale->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'completed', 422, 'Only completed sales can be cancelled.');
            abort_unless($locked->returns()->where('status', 'completed')->doesntExist(), 422, 'Sales with completed returns cannot be cancelled. Cancel the return first.');
            abort_unless($locked->returns()->where('status', 'draft')->doesntExist(), 422, 'Sales with draft returns cannot be cancelled. Resolve the draft return first.');

            $this->restoreStock($actor, $locked);
            $refundedMethod = $this->reversePayments($actor, $locked, $cleanReason);
            $this->reverseDueLedger($actor, $locked);

            if ($locked->customer_id !== null) {
                $customer = Customer::query()->whereKey($locked->customer_id)->lockForUpdate()->first();

                if ($customer !== null) {
                    $customer->total_spent = bcsub((string) ($customer->total_spent ?? 0), (string) $locked->total, 2);
                    $customer->save();
                }
            }

            $old = $locked->only('status', 'payment_status', 'paid_amount', 'due_amount');
            $locked->status = 'cancelled';
            $locked->paid_amount = '0.00';
            $locked->due_amount = '0.00';
            $locked->payment_status = 'unpaid';
            $locked->note = trim(($locked->note !== null && $locked->note !== '' ? $locked->note.' | ' : '')."Cancelled: {$cleanReason}");
            $locked->save();

            AuditLogger::record($actor, 'Sale Cancelled', 'sale', $locked->id, $locked->company_id, $locked->branch_id, $old, [
                'status' => 'cancelled',
                'reason' => $cleanReason,
                'refund_method' => $refundedMethod,
            ]);

            return $locked->refresh();
        });
    }

    /**
     * Record a due payment against one specific sale's customer.
     *
     * Due collection itself stays FIFO in CustomerPaymentService (single
     * source of truth for ledger + allocations); this wrapper validates the
     * sale is payable and delegates, so sale detail pages can offer
     * "Collect due" without duplicating financial logic.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function collectDuePayment(User $actor, Sale $sale, array $attributes): Payment
    {
        $locked = Sale::query()->whereKey($sale->id)->firstOrFail();

        abort_unless($locked->status === 'completed', 422, 'Only completed sales can receive due payments.');
        abort_unless($locked->customer_id !== null, 422, 'Due payments require a registered customer.');
        abort_unless(bccomp((string) ($locked->due_amount ?? 0), '0', 2) === 1, 422, 'This sale has no outstanding due.');

        $amount = (string) ($attributes['amount'] ?? '0');

        abort_unless(is_numeric($amount) && bccomp($amount, '0', 2) === 1, 422, 'Payment amount must be greater than zero.');
        abort_unless(bccomp($amount, (string) $locked->due_amount, 2) !== 1, 422, 'Payment cannot exceed the sale due of '.$locked->due_amount.'.');

        $customer = Customer::query()->whereKey($locked->customer_id)->firstOrFail();

        return $this->customerPayments->collect($actor, $customer, [
            ...$attributes,
            'branch_id' => $attributes['branch_id'] ?? $locked->branch_id,
        ]);
    }

    /**
     * Sale-scoped payment history (checkout payments, due collections
     * allocated to this sale, and refunds), newest first.
     *
     * @return array<int, array<string, mixed>>
     */
    public function paymentHistory(Sale $sale): array
    {
        $allocationPaymentIds = PaymentAllocation::query()
            ->where('allocatable_type', Sale::class)
            ->where('allocatable_id', $sale->id)
            ->pluck('payment_id')
            ->all();

        $directIds = Payment::query()
            ->where('company_id', $sale->company_id)
            ->whereIn('direction', ['in', 'out'])
            ->where('reference_no', $sale->sale_no)
            ->pluck('id')
            ->all();

        $ids = array_values(array_unique(array_merge($allocationPaymentIds, $directIds)));

        if ($ids === []) {
            return [];
        }

        return Payment::query()
            ->whereKey($ids)
            ->with('paidBy:id,name')
            ->orderByDesc('paid_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Payment $payment): array => [
                'id' => $payment->id,
                'paid_at' => $payment->paid_at,
                'payment_method' => $payment->payment_method,
                'direction' => $payment->direction,
                'amount' => (string) $payment->amount,
                'reference_no' => $payment->reference_no,
                'status' => $payment->status,
                'note' => $payment->note,
                'paid_by' => $payment->paidBy?->only('id', 'name'),
            ])
            ->all();
    }

    /**
     * Refund history for one sales return (out-payments only), newest first.
     *
     * @return array<int, array<string, mixed>>
     */
    public function returnRefunds(SalesReturn $salesReturn): array
    {
        return Payment::query()
            ->where('company_id', $salesReturn->company_id)
            ->where('direction', 'out')
            ->where('reference_no', $salesReturn->return_no)
            ->with('paidBy:id,name')
            ->orderByDesc('paid_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Payment $payment): array => [
                'id' => $payment->id,
                'paid_at' => $payment->paid_at,
                'payment_method' => $payment->payment_method,
                'amount' => (string) $payment->amount,
                'reference_no' => $payment->reference_no,
                'status' => $payment->status,
                'note' => $payment->note,
                'paid_by' => $payment->paidBy?->only('id', 'name'),
            ])
            ->all();
    }

    /**
     * Put every deducted unit back: stock levels, batches, and an
     * append-only IN movement per sale item. Runs inside cancel().
     */
    private function restoreStock(User $actor, Sale $sale): void
    {
        $items = $sale->items()->with('product:id,tax_inclusive')->orderBy('id')->get();

        foreach ($items as $item) {
            $level = StockLevel::query()
                ->where('company_id', $sale->company_id)
                ->where('warehouse_id', $sale->warehouse_id)
                ->where('product_id', $item->product_id)
                ->when($item->batch_id === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $item->batch_id))
                ->lockForUpdate()
                ->first();

            if ($level === null) {
                $level = StockLevel::query()->create([
                    'company_id' => $sale->company_id,
                    'branch_id' => $sale->branch_id,
                    'warehouse_id' => $sale->warehouse_id,
                    'product_id' => $item->product_id,
                    'batch_id' => $item->batch_id,
                    'quantity' => '0',
                    'reserved_quantity' => '0',
                ]);
                $level = StockLevel::query()->whereKey($level->id)->lockForUpdate()->firstOrFail();
            }

            $level->quantity = bcadd((string) ($level->quantity ?? 0), (string) $item->quantity, 3);
            $level->save();

            if ($item->batch_id !== null) {
                $batch = Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first();

                if ($batch !== null) {
                    $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), (string) $item->quantity, 3);

                    if (($batch->status === 'exhausted') && bccomp((string) $batch->remaining_qty, '0', 3) === 1) {
                        $batch->status = 'active';
                    }

                    $batch->save();
                }
            }

            StockMovement::query()->create([
                'company_id' => $sale->company_id,
                'branch_id' => $sale->branch_id,
                'warehouse_id' => $sale->warehouse_id,
                'product_id' => $item->product_id,
                'variant_id' => $item->variant_id,
                'batch_id' => $item->batch_id,
                'reference_type' => 'sale',
                'reference_id' => $sale->id,
                'reference_no' => $sale->sale_no,
                'movement_type' => 'IN',
                'quantity' => (string) $item->quantity,
                'unit_cost' => (string) ($item->cost_price ?? 0),
                'balance_after' => (string) ($level->quantity ?? 0),
                'reason' => 'Sale cancellation '.$sale->sale_no,
                'created_by' => $actor->id,
            ]);
        }
    }

    /**
     * Cancel checkout in-payments and post one compensating out-payment
     * when the customer tendered money. Returns the refund method used.
     *
     * Any allocation to this sale from a payment that was NOT created at
     * checkout (a later due collection) blocks cancellation — reverse that
     * payment first via Customer Payments so its FIFO chain stays intact.
     */
    private function reversePayments(User $actor, Sale $sale, string $reason): ?string
    {
        $allocations = PaymentAllocation::query()
            ->where('allocatable_type', Sale::class)
            ->where('allocatable_id', $sale->id)
            ->orderBy('id')
            ->get();

        $checkoutPayments = [];
        $firstMethod = null;

        foreach ($allocations as $allocation) {
            $payment = Payment::query()->whereKey($allocation->payment_id)->lockForUpdate()->first();

            if ($payment === null || $payment->status !== 'completed') {
                continue;
            }

            $isCheckout = $payment->reference_no === $sale->sale_no;

            abort_unless($isCheckout, 422, 'This sale has due-collection payments allocated to it. Reverse payment #'.$payment->id.' first.');

            $firstMethod ??= $payment->payment_method;
            $checkoutPayments[] = $payment;
        }

        $totalIn = '0.00';

        foreach ($checkoutPayments as $payment) {
            $totalIn = bcadd($totalIn, (string) $payment->amount, 2);
            $payment->status = 'cancelled';
            $payment->note = trim(($payment->note !== null && $payment->note !== '' ? $payment->note.' | ' : '')."Voided by sale cancellation ({$reason})");
            $payment->save();
            PaymentAllocation::query()->whereKey(
                $allocations->firstWhere('payment_id', $payment->id)?->id
            )->delete();
        }

        if (bccomp($totalIn, '0', 2) !== 1) {
            return null;
        }

        Payment::query()->create([
            'company_id' => $sale->company_id,
            'branch_id' => $sale->branch_id,
            'register_session_id' => $sale->register_session_id,
            'party_type' => 'customer',
            'party_id' => $sale->customer_id,
            'payment_method' => $firstMethod ?? 'cash',
            'amount' => $totalIn,
            'direction' => 'out',
            'status' => 'completed',
            'paid_by' => $actor->id,
            'paid_at' => now(),
            'reference_no' => $sale->sale_no,
            'note' => "Refund for cancelled sale {$sale->sale_no} ({$reason})",
        ]);

        return $firstMethod ?? 'cash';
    }

    /**
     * Reverse the customer due posted at checkout with an append-only
     * adjusting ledger entry (mirrors CustomerPaymentService::reverse).
     */
    private function reverseDueLedger(User $actor, Sale $sale): void
    {
        if ($sale->customer_id === null) {
            return;
        }

        $posted = CustomerLedger::query()
            ->where('company_id', $sale->company_id)
            ->where('customer_id', $sale->customer_id)
            ->where('type', 'sale')
            ->where('reference_type', 'sale')
            ->where('reference_id', $sale->id)
            ->first();

        if ($posted === null) {
            return;
        }

        $due = (string) ($sale->due_amount ?? 0);

        $customer = Customer::query()->whereKey($sale->customer_id)->lockForUpdate()->firstOrFail();
        $before = (string) ($customer->current_balance ?? 0);
        $after = bcsub($before, $due, 2);
        $customer->current_balance = $after;
        $customer->save();

        CustomerLedger::query()->create([
            'company_id' => $sale->company_id,
            'customer_id' => $customer->id,
            'type' => 'adjustment',
            'reference_type' => 'sale',
            'reference_id' => $sale->id,
            'amount' => bcsub('0', $due, 2),
            'balance_before' => $before,
            'balance_after' => $after,
            'note' => "Reversal of credit sale {$sale->sale_no} (cancelled)",
            'created_by' => $actor->id,
        ]);
    }
}
