<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\CustomerLedger;
use App\Models\Sale;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Transactional posting of customer receivables.
 *
 * This is the contract the future POS/Sales module (roadmap 25) must call
 * when a credit (or partial) sale is completed, so every taka of customer
 * due originates from a recorded financial transaction:
 *
 *   Credit Sale    → Debit customer  (ledger type sale, +due)
 *   Collection     → Credit customer (ledger type payment, −amount)
 *   Sales Return   → Credit customer (ledger type credit, −amount)
 *   Reversal       → Debit customer  (ledger type adjustment, +amount)
 *   Opening        → Debit customer  (ledger type opening, +amount)
 *
 * customers.current_balance stays a cached running balance maintained ONLY
 * by these ledger-posting methods. Use the customers:reconcile-balances
 * command to detect and repair drift.
 */
class CustomerDueService
{
    /**
     * Post the due portion of a completed sale to the customer ledger.
     * No-op for walk-in (null customer) or fully paid sales.
     */
    public function postSale(Sale $sale, ?User $actor = null): ?CustomerLedger
    {
        if ($sale->customer_id === null) {
            return null;
        }

        $due = (string) ($sale->due_amount ?? 0);

        if (bccomp($due, '0', 2) !== 1) {
            return null;
        }

        return DB::transaction(function () use ($sale, $due, $actor): CustomerLedger {
            $customer = Customer::query()->whereKey($sale->customer_id)->lockForUpdate()->firstOrFail();
            abort_unless($customer->company_id === $sale->company_id, 422, 'Sale and customer companies do not match.');

            $before = (string) ($customer->current_balance ?? 0);
            $after = bcadd($before, $due, 2);
            $customer->current_balance = $after;
            $customer->total_spent = bcadd((string) ($customer->total_spent ?? 0), (string) ($sale->total ?? 0), 2);
            $customer->total_visits = ((int) ($customer->total_visits ?? 0)) + 1;
            $customer->last_visit_at = now();
            $customer->save();

            $entry = CustomerLedger::query()->create([
                'company_id' => $sale->company_id,
                'customer_id' => $customer->id,
                'type' => 'sale',
                'reference_type' => 'sale',
                'reference_id' => $sale->id,
                'amount' => $due,
                'balance_before' => $before,
                'balance_after' => $after,
                'note' => "Credit sale {$sale->sale_no}",
                'created_by' => $actor?->id ?? $sale->created_by,
            ]);

            if ($actor !== null) {
                AuditLogger::record($actor, 'Customer Due Posted', 'customer', $customer->id, $customer->company_id, $sale->branch_id, ['balance_before' => $before], ['balance_after' => $after, 'sale_id' => $sale->id, 'due' => $due]);
            }

            return $entry;
        });
    }

    /**
     * Apply a manual receivable adjustment (sales returns, corrections).
     * Positive amounts debit (increase due), negative amounts credit.
     *
     * @param  'credit'|'debit'|'adjustment'  $type
     */
    public function applyAdjustment(User $actor, Customer $customer, string $amount, string $type, ?string $note = null): CustomerLedger
    {
        if (! in_array($type, ['credit', 'debit', 'adjustment'], true)) {
            throw ValidationException::withMessages(['type' => 'Invalid adjustment type.']);
        }

        if (bccomp($amount, '0', 2) === 0) {
            throw ValidationException::withMessages(['amount' => 'Adjustment amount cannot be zero.']);
        }

        // Credit entries reduce what the customer owes.
        $signed = $type === 'credit' && bccomp($amount, '0', 2) === 1 ? bcsub('0', $amount, 2) : $amount;

        return DB::transaction(function () use ($actor, $customer, $signed, $type, $note): CustomerLedger {
            $locked = Customer::query()->whereKey($customer->id)->lockForUpdate()->firstOrFail();

            $before = (string) ($locked->current_balance ?? 0);
            $after = bcadd($before, $signed, 2);
            $locked->current_balance = $after;
            $locked->save();

            $entry = CustomerLedger::query()->create([
                'company_id' => $locked->company_id,
                'customer_id' => $locked->id,
                'type' => $type,
                'reference_type' => null,
                'reference_id' => null,
                'amount' => $signed,
                'balance_before' => $before,
                'balance_after' => $after,
                'note' => $note ?? "Manual {$type}",
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Customer Due Adjusted', 'customer', $locked->id, $locked->company_id, $actor->branch_id, ['balance_before' => $before], ['balance_after' => $after, 'amount' => $signed]);

            return $entry;
        });
    }
}
