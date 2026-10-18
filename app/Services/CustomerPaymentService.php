<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerLedger;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Sale;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CustomerPaymentService
{
    /**
     * Collect a due payment against a customer.
     *
     * Financial contract (append-only, same as suppliers):
     * - One Payment row (direction in, status completed).
     * - FIFO allocation to the oldest due sales via PaymentAllocation.
     * - One customer_ledger entry (type payment, negative amount).
     * - customers.current_balance is a cached running balance derived
     *   from the ledger (see customers:reconcile-balances); it is never
     *   edited directly outside ledger-posting services.
     *
     * Overpayment is accepted as an advance: the excess over total sales
     * due reduces the running balance below zero (advance/credit). The
     * receipt and statement surface the advance portion explicitly.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function collect(User $actor, Customer $customer, array $attributes): Payment
    {
        return DB::transaction(function () use ($actor, $customer, $attributes): Payment {
            $locked = Customer::query()->whereKey($customer->id)->lockForUpdate()->firstOrFail();

            $amount = (string) ($attributes['amount'] ?? '0');

            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Payment amount must be greater than zero.']);
            }

            $branchId = $this->resolveBranchId($locked, $actor, $attributes['branch_id'] ?? null);
            $method = (string) ($attributes['payment_method'] ?? 'cash');
            $note = isset($attributes['note']) && trim((string) $attributes['note']) !== '' ? trim((string) $attributes['note']) : null;

            $payment = Payment::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $branchId,
                'party_type' => 'customer',
                'party_id' => $locked->id,
                'payment_method' => $method,
                'amount' => $amount,
                'direction' => 'in',
                'status' => 'completed',
                'paid_by' => $actor->id,
                'paid_at' => $attributes['paid_at'] ?? now(),
                'note' => $note,
            ]);

            $remaining = $amount;

            $dueSales = Sale::query()
                ->where('company_id', $locked->company_id)
                ->where('customer_id', $locked->id)
                ->where('due_amount', '>', 0)
                ->orderBy('sale_date')
                ->orderBy('id')
                ->lockForUpdate()
                ->get(['id', 'paid_amount', 'due_amount', 'total']);

            foreach ($dueSales as $sale) {
                if (bccomp($remaining, '0', 2) !== 1) {
                    break;
                }

                $allocatable = bccomp($remaining, (string) $sale->due_amount, 2) === -1 ? $remaining : (string) $sale->due_amount;

                PaymentAllocation::query()->create([
                    'company_id' => $locked->company_id,
                    'branch_id' => $branchId,
                    'payment_id' => $payment->id,
                    'allocatable_type' => Sale::class,
                    'allocatable_id' => $sale->id,
                    'amount' => $allocatable,
                ]);

                $sale->paid_amount = bcadd((string) $sale->paid_amount, $allocatable, 2);
                $sale->due_amount = bcsub((string) $sale->total, (string) $sale->paid_amount, 2);
                if (bccomp((string) $sale->due_amount, '0', 2) < 0) {
                    $sale->due_amount = '0.00';
                }
                $sale->payment_status = bccomp((string) $sale->due_amount, '0', 2) === 0 ? 'paid' : 'partial';
                $sale->save();

                $remaining = bcsub($remaining, $allocatable, 2);
            }

            $before = (string) ($locked->current_balance ?? 0);
            $after = bcsub($before, $amount, 2);
            $locked->current_balance = $after;
            $locked->save();

            // Remainder past total sales due is an advance (credit): the
            // running balance goes negative and future credit sales consume
            // it via postSale(). Surfaced on the receipt and statement.
            $advance = bccomp($remaining, '0', 2) === 1 ? $remaining : '0.00';
            $ledgerNote = $note ?? "Payment via {$method}";
            if (bccomp($advance, '0', 2) === 1) {
                $ledgerNote .= " (advance {$advance})";
            }

            CustomerLedger::query()->create([
                'company_id' => $locked->company_id,
                'customer_id' => $locked->id,
                'type' => 'payment',
                'reference_type' => 'payment',
                'reference_id' => $payment->id,
                'amount' => bcsub('0', $amount, 2),
                'balance_before' => $before,
                'balance_after' => $after,
                'note' => $ledgerNote,
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Customer Payment Collected', 'customer_payment', $payment->id, $locked->company_id, $branchId, ['balance_before' => $before], ['balance_after' => $after, 'amount' => $amount, 'advance' => $advance, 'customer_id' => $locked->id]);

            return $payment->refresh();
        });
    }

    /**
     * Reverse (void) a completed due collection.
     *
     * Strictly append-only: the original payment and ledger rows are never
     * edited in place. Sale allocations are restored line by line, the
     * running balance is increased, and a reversing ledger entry
     * (type adjustment) keeps the balance chain auditable. The payment is
     * marked cancelled so the receipt stays visible for audit.
     */
    public function reverse(User $actor, Payment $payment, ?string $reason = null): Payment
    {
        return DB::transaction(function () use ($actor, $payment, $reason): Payment {
            $locked = Payment::query()->whereKey($payment->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->party_type === 'customer', 422, 'Only customer payments can be reversed here.');
            abort_unless($locked->status === 'completed', 422, 'Only completed payments can be reversed.');

            $customer = Customer::query()->whereKey($locked->party_id)->lockForUpdate()->firstOrFail();
            abort_unless($customer->company_id === $locked->company_id, 422, 'Payment and customer companies do not match.');

            $amount = (string) $locked->amount;

            $allocations = PaymentAllocation::query()
                ->where('payment_id', $locked->id)
                ->orderBy('id')
                ->get();

            foreach ($allocations as $allocation) {
                if ($allocation->allocatable_type !== Sale::class) {
                    continue;
                }

                $sale = Sale::query()->whereKey($allocation->allocatable_id)->lockForUpdate()->first();

                if ($sale === null) {
                    continue;
                }

                $sale->paid_amount = bcsub((string) $sale->paid_amount, (string) $allocation->amount, 2);
                if (bccomp((string) $sale->paid_amount, '0', 2) === -1) {
                    $sale->paid_amount = '0.00';
                }
                $sale->due_amount = bcsub((string) $sale->total, (string) $sale->paid_amount, 2);
                $sale->payment_status = bccomp((string) $sale->due_amount, '0', 2) === 0 ? 'paid' : (bccomp((string) $sale->paid_amount, '0', 2) === 1 ? 'partial' : 'unpaid');
                $sale->save();

                $allocation->delete();
            }

            $before = (string) ($customer->current_balance ?? 0);
            $after = bcadd($before, $amount, 2);
            $customer->current_balance = $after;
            $customer->save();

            $cleanReason = $reason !== null && trim($reason) !== '' ? trim($reason) : null;

            CustomerLedger::query()->create([
                'company_id' => $customer->company_id,
                'customer_id' => $customer->id,
                'type' => 'adjustment',
                'reference_type' => 'payment',
                'reference_id' => $locked->id,
                'amount' => $amount,
                'balance_before' => $before,
                'balance_after' => $after,
                'note' => 'Reversal of payment #'.$locked->id.($cleanReason !== null ? " — {$cleanReason}" : ''),
                'created_by' => $actor->id,
            ]);

            $locked->status = 'cancelled';
            $locked->note = trim(($locked->note !== null && $locked->note !== '' ? $locked->note.' | ' : '').'Reversed'.($cleanReason !== null ? ": {$cleanReason}" : ''));
            $locked->save();

            AuditLogger::record($actor, 'Customer Payment Reversed', 'customer_payment', $locked->id, $customer->company_id, $locked->branch_id, ['balance_before' => $before, 'amount' => $amount], ['balance_after' => $after, 'customer_id' => $customer->id]);

            return $locked->refresh();
        });
    }

    private function resolveBranchId(Customer $customer, User $actor, mixed $requested): int
    {
        if ($requested !== null && (int) $requested !== 0) {
            $branch = Branch::query()
                ->where('company_id', $customer->company_id)
                ->whereKey((int) $requested)
                ->first();

            abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

            if (! $branch->is_active) {
                throw ValidationException::withMessages(['branch_id' => 'The selected branch is inactive.']);
            }

            return $branch->id;
        }

        foreach ([$customer->branch_id, $actor->branch_id] as $candidate) {
            if ($candidate === null) {
                continue;
            }

            $branch = Branch::query()
                ->where('company_id', $customer->company_id)
                ->whereKey((int) $candidate)
                ->where('is_active', true)
                ->first();

            if ($branch !== null) {
                return $branch->id;
            }
        }

        $fallback = Branch::query()
            ->where('company_id', $customer->company_id)
            ->where('is_active', true)
            ->orderBy('id')
            ->value('id');

        abort_unless($fallback !== null, 422, 'No active branch is available to record this payment.');

        return (int) $fallback;
    }
}
