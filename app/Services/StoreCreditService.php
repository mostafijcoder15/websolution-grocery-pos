<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\StoreCredit;
use App\Models\StoreCreditTransaction;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class StoreCreditService
{
    /**
     * Issue store credit to a customer wallet: one voucher row plus a
     * ledger entry plus an atomic cached-balance update.
     *
     * @param  array<string, mixed>  $attributes  amount, branch_id?, reason/notes?, expires_at?, reference_number?
     */
    public function addCredit(User $actor, Customer $customer, array $attributes): StoreCredit
    {
        return DB::transaction(function () use ($actor, $customer, $attributes): StoreCredit {
            $locked = Customer::query()->whereKey($customer->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);

            $amount = (string) ($attributes['amount'] ?? '0');

            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Credit amount must be greater than zero.']);
            }

            $branchId = $this->resolveBranch($locked->company_id, $attributes['branch_id'] ?? $locked->branch_id)->id;
            $reference = (string) ($attributes['reference_number'] ?? 'credit:'.Str::random(16));

            abort_if($this->referenceExists($locked->company_id, $reference), 422, 'This credit was already processed.');

            $credit = StoreCredit::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $branchId,
                'customer_id' => $locked->id,
                'code' => $this->generateUniqueCode($locked->company_id),
                'initial_amount' => $amount,
                'current_amount' => $amount,
                'currency' => $attributes['currency'] ?? 'USD',
                'status' => StoreCredit::STATUS_ACTIVE,
                'reason' => $this->cleanNote($attributes['reason'] ?? $attributes['notes'] ?? null),
                'issued_by' => $actor->id,
                'issued_at' => now(),
                'expires_at' => $this->resolveExpiry($attributes['expires_at'] ?? null),
                'updated_by' => $actor->id,
            ]);

            $before = (string) ($locked->store_credit_balance ?? '0.00');
            $after = bcadd($before, $amount, 2);
            $locked->store_credit_balance = $after;
            $locked->save();

            StoreCreditTransaction::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $branchId,
                'store_credit_id' => $credit->id,
                'customer_id' => $locked->id,
                'type' => StoreCreditTransaction::TYPE_CREDIT_ADDED,
                'amount' => $amount,
                'balance_before' => $before,
                'balance_after' => $after,
                'reference_number' => $reference,
                'notes' => $this->cleanNote($attributes['reason'] ?? $attributes['notes'] ?? null),
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Store Credit Added', 'store_credit', $credit->id, $locked->company_id, $branchId, ['balance_before' => $before], [
                'balance_after' => $after,
                'amount' => $amount,
                'customer_id' => $locked->id,
            ]);

            return $credit->refresh();
        });
    }

    /**
     * Apply customer store credit against a POS sale (supports partial
     * payment). Consumes oldest vouchers first (FIFO).
     *
     * @param  array<string, mixed>  $attributes  amount?, branch_id?, reference_number?, notes?
     */
    public function useForSale(User $actor, Customer $customer, Sale $sale, array $attributes): Payment
    {
        return DB::transaction(function () use ($actor, $customer, $sale, $attributes): Payment {
            $lockedCustomer = Customer::query()->whereKey($customer->id)->lockForUpdate()->firstOrFail();
            $lockedSale = Sale::query()->whereKey($sale->id)->lockForUpdate()->firstOrFail();

            $this->assertActorScope($actor, $lockedCustomer->company_id);
            abort_unless($lockedSale->company_id === $lockedCustomer->company_id, 422, 'Sale and customer belong to different companies.');
            abort_unless($lockedSale->customer_id === null || $lockedSale->customer_id === $lockedCustomer->id, 422, 'This sale belongs to a different customer.');
            abort_unless($lockedSale->status === 'completed' || $lockedSale->status === 'hold', 422, 'Store credit can only be applied to open sales.');

            $requested = (string) ($attributes['amount'] ?? $lockedSale->due_amount ?? '0');

            if (bccomp($requested, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Credit amount must be greater than zero.']);
            }

            $available = (string) ($lockedCustomer->store_credit_balance ?? '0.00');

            if (bccomp($available, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Customer has no available store credit.']);
            }

            $due = (string) ($lockedSale->due_amount ?? $lockedSale->total ?? '0');
            $capped = bccomp($requested, $due, 2) === 1 ? $due : $requested;
            $useAmount = bccomp($available, $capped, 2) === -1 ? $available : $capped;

            if (bccomp($useAmount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Insufficient store credit balance.']);
            }

            $branchId = $this->resolveBranch($lockedCustomer->company_id, $attributes['branch_id'] ?? $lockedSale->branch_id)->id;
            $reference = (string) ($attributes['reference_number'] ?? "sale-use:{$lockedSale->id}:".Str::random(8));

            abort_if($this->referenceExists($lockedCustomer->company_id, $reference), 422, 'This credit usage was already processed.');

            $remaining = $useAmount;

            $vouchers = StoreCredit::query()
                ->where('company_id', $lockedCustomer->company_id)
                ->where('customer_id', $lockedCustomer->id)
                ->where('status', StoreCredit::STATUS_ACTIVE)
                ->where('current_amount', '>', 0)
                ->orderBy('issued_at')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            foreach ($vouchers as $voucher) {
                if (bccomp($remaining, '0', 2) !== 1) {
                    break;
                }

                if ($voucher->expires_at !== null && $voucher->expires_at->isPast()) {
                    $voucher->status = StoreCredit::STATUS_EXPIRED;
                    $voucher->save();

                    continue;
                }

                $take = bccomp((string) $voucher->current_amount, $remaining, 2) === -1
                    ? (string) $voucher->current_amount
                    : $remaining;

                $voucher->current_amount = bcsub((string) $voucher->current_amount, $take, 2);

                if (bccomp((string) $voucher->current_amount, '0', 2) !== 1) {
                    $voucher->status = StoreCredit::STATUS_USED;
                }

                $voucher->updated_by = $actor->id;
                $voucher->save();

                $walletBefore = (string) $lockedCustomer->store_credit_balance;
                $walletAfter = bcsub($walletBefore, $take, 2);
                $lockedCustomer->store_credit_balance = $walletAfter;
                $lockedCustomer->save();

                StoreCreditTransaction::query()->create([
                    'company_id' => $lockedCustomer->company_id,
                    'branch_id' => $branchId,
                    'store_credit_id' => $voucher->id,
                    'customer_id' => $lockedCustomer->id,
                    'sale_id' => $lockedSale->id,
                    'type' => StoreCreditTransaction::TYPE_CREDIT_USED,
                    'amount' => '-'.$take,
                    'balance_before' => $walletBefore,
                    'balance_after' => $walletAfter,
                    'reference_number' => $reference.":v{$voucher->id}",
                    'notes' => "Used against sale {$lockedSale->sale_no}",
                    'created_by' => $actor->id,
                ]);

                $remaining = bcsub($remaining, $take, 2);
            }

            if (bccomp($remaining, '0', 2) === 1) {
                throw ValidationException::withMessages(['amount' => 'Insufficient redeemable store credit (some vouchers expired).']);
            }

            $payment = Payment::query()->create([
                'company_id' => $lockedCustomer->company_id,
                'branch_id' => $branchId,
                'party_type' => 'customer',
                'party_id' => $lockedCustomer->id,
                'payment_method' => 'store_credit',
                'amount' => $useAmount,
                'direction' => 'in',
                'status' => 'completed',
                'reference_no' => $reference,
                'paid_by' => $actor->id,
                'paid_at' => now(),
                'note' => "Store credit applied to sale {$lockedSale->sale_no}",
            ]);

            PaymentAllocation::query()->create([
                'company_id' => $lockedCustomer->company_id,
                'branch_id' => $branchId,
                'payment_id' => $payment->id,
                'allocatable_type' => Sale::class,
                'allocatable_id' => $lockedSale->id,
                'amount' => $useAmount,
            ]);

            $lockedSale->paid_amount = bcadd((string) $lockedSale->paid_amount, $useAmount, 2);
            $lockedSale->due_amount = bcsub((string) $lockedSale->total, (string) $lockedSale->paid_amount, 2);

            if (bccomp((string) $lockedSale->due_amount, '0', 2) < 0) {
                $lockedSale->due_amount = '0.00';
            }

            $lockedSale->payment_status = bccomp((string) $lockedSale->due_amount, '0', 2) === 0 ? 'paid' : 'partial';
            $lockedSale->save();

            AuditLogger::record($actor, 'Store Credit Used', 'store_credit', $payment->id, $lockedCustomer->company_id, $branchId, ['balance_before' => $available], [
                'balance_after' => (string) $lockedCustomer->store_credit_balance,
                'amount' => $useAmount,
                'customer_id' => $lockedCustomer->id,
                'sale_id' => $lockedSale->id,
            ]);

            return $payment->refresh();
        });
    }

    /**
     * Refund a sales return as store credit. Idempotent per return.
     */
    public function refundToCredit(User $actor, SalesReturn $salesReturn, string $amount, ?string $notes = null): StoreCredit
    {
        return DB::transaction(function () use ($actor, $salesReturn, $amount, $notes): StoreCredit {
            $lockedReturn = SalesReturn::query()->whereKey($salesReturn->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $lockedReturn->company_id);
            abort_unless($lockedReturn->customer_id !== null, 422, 'Only returns linked to a customer can be refunded as store credit.');

            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Refund amount must be greater than zero.']);
            }

            $reference = "return:{$lockedReturn->id}";

            $existing = StoreCreditTransaction::query()
                ->where('company_id', $lockedReturn->company_id)
                ->where('reference_number', $reference)
                ->first();

            if ($existing !== null) {
                return $existing->storeCredit()->firstOrFail();
            }

            $lockedCustomer = Customer::query()->whereKey($lockedReturn->customer_id)->lockForUpdate()->firstOrFail();
            abort_unless($lockedCustomer->company_id === $lockedReturn->company_id, 422, 'Return and customer belong to different companies.');

            $credit = StoreCredit::query()->create([
                'company_id' => $lockedReturn->company_id,
                'branch_id' => $lockedReturn->branch_id,
                'customer_id' => $lockedCustomer->id,
                'code' => $this->generateUniqueCode($lockedReturn->company_id),
                'initial_amount' => $amount,
                'current_amount' => $amount,
                'currency' => 'USD',
                'status' => StoreCredit::STATUS_ACTIVE,
                'reason' => "Refund for return {$lockedReturn->return_no}",
                'issued_by' => $actor->id,
                'issued_at' => now(),
                'updated_by' => $actor->id,
            ]);

            $before = (string) ($lockedCustomer->store_credit_balance ?? '0.00');
            $after = bcadd($before, $amount, 2);
            $lockedCustomer->store_credit_balance = $after;
            $lockedCustomer->save();

            StoreCreditTransaction::query()->create([
                'company_id' => $lockedReturn->company_id,
                'branch_id' => $lockedReturn->branch_id,
                'store_credit_id' => $credit->id,
                'customer_id' => $lockedCustomer->id,
                'sale_id' => $lockedReturn->sale_id,
                'return_id' => $lockedReturn->id,
                'type' => StoreCreditTransaction::TYPE_RETURN_CREDIT,
                'amount' => $amount,
                'balance_before' => $before,
                'balance_after' => $after,
                'reference_number' => $reference,
                'notes' => $this->cleanNote($notes) ?? "Refund for return {$lockedReturn->return_no}",
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Store Credit Refunded', 'store_credit', $credit->id, $lockedReturn->company_id, $lockedReturn->branch_id, ['balance_before' => $before], [
                'balance_after' => $after,
                'amount' => $amount,
                'customer_id' => $lockedCustomer->id,
                'return_id' => $lockedReturn->id,
            ]);

            return $credit->refresh();
        });
    }

    /**
     * Manual balance adjustment on a voucher (positive or negative).
     *
     * @param  array<string, mixed>  $attributes  amount (signed, != 0), reason
     */
    public function adjustCredit(User $actor, StoreCredit $storeCredit, array $attributes): StoreCreditTransaction
    {
        return DB::transaction(function () use ($actor, $storeCredit, $attributes): StoreCreditTransaction {
            $locked = StoreCredit::query()->whereKey($storeCredit->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);

            $delta = (string) ($attributes['amount'] ?? '0');

            if (bccomp($delta, '0', 2) === 0) {
                throw ValidationException::withMessages(['amount' => 'Adjustment amount must not be zero.']);
            }

            $reason = trim((string) ($attributes['reason'] ?? ''));

            if ($reason === '') {
                throw ValidationException::withMessages(['reason' => 'An adjustment reason is required.']);
            }

            $lockedCustomer = Customer::query()->whereKey($locked->customer_id)->lockForUpdate()->firstOrFail();

            $voucherBefore = (string) $locked->current_amount;
            $voucherAfter = bcadd($voucherBefore, $delta, 2);

            if (bccomp($voucherAfter, '0', 2) === -1) {
                throw ValidationException::withMessages(['amount' => 'Adjustment would make the voucher balance negative.']);
            }

            $walletBefore = (string) ($lockedCustomer->store_credit_balance ?? '0.00');
            $walletAfter = bcadd($walletBefore, $delta, 2);

            if (bccomp($walletAfter, '0', 2) === -1) {
                throw ValidationException::withMessages(['amount' => 'Adjustment would make the customer wallet negative.']);
            }

            $locked->current_amount = $voucherAfter;
            $locked->status = bccomp($voucherAfter, '0', 2) === 1 ? StoreCredit::STATUS_ACTIVE : StoreCredit::STATUS_USED;
            $locked->updated_by = $actor->id;
            $locked->save();

            $lockedCustomer->store_credit_balance = $walletAfter;
            $lockedCustomer->save();

            $reference = (string) ($attributes['reference_number'] ?? 'adjust:'.Str::random(16));
            abort_if($this->referenceExists($locked->company_id, $reference), 422, 'This adjustment was already processed.');

            $transaction = StoreCreditTransaction::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $locked->branch_id,
                'store_credit_id' => $locked->id,
                'customer_id' => $lockedCustomer->id,
                'type' => StoreCreditTransaction::TYPE_ADJUSTMENT,
                'amount' => $delta,
                'balance_before' => $walletBefore,
                'balance_after' => $walletAfter,
                'reference_number' => $reference,
                'notes' => $this->cleanNote($reason),
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Store Credit Adjusted', 'store_credit', $locked->id, $locked->company_id, $locked->branch_id, ['balance_before' => $walletBefore], [
                'balance_after' => $walletAfter,
                'amount' => $delta,
                'customer_id' => $lockedCustomer->id,
            ]);

            return $transaction;
        });
    }

    /**
     * Reverse a single ledger transaction with a compensating entry.
     * The original row is never edited or deleted.
     */
    public function reverseTransaction(User $actor, StoreCreditTransaction $transaction, string $reason): StoreCreditTransaction
    {
        return DB::transaction(function () use ($actor, $transaction, $reason): StoreCreditTransaction {
            $original = StoreCreditTransaction::query()->whereKey($transaction->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $original->company_id);

            $clean = trim($reason);

            if ($clean === '') {
                throw ValidationException::withMessages(['reason' => 'A reversal reason is required.']);
            }

            abort_if($original->type === StoreCreditTransaction::TYPE_REVERSAL, 422, 'Reversal entries cannot be reversed.');

            $reversalReference = "reversal:{$original->id}";

            $existing = StoreCreditTransaction::query()
                ->where('company_id', $original->company_id)
                ->where('reference_number', $reversalReference)
                ->first();

            if ($existing !== null) {
                return $existing;
            }

            $locked = StoreCredit::query()->whereKey($original->store_credit_id)->lockForUpdate()->firstOrFail();
            $lockedCustomer = Customer::query()->whereKey($original->customer_id)->lockForUpdate()->firstOrFail();

            $negation = bcsub('0', (string) $original->amount, 2);

            $voucherAfter = bcadd((string) $locked->current_amount, $negation, 2);
            $walletBefore = (string) ($lockedCustomer->store_credit_balance ?? '0.00');
            $walletAfter = bcadd($walletBefore, $negation, 2);

            if (bccomp($voucherAfter, '0', 2) === -1 || bccomp($walletAfter, '0', 2) === -1) {
                throw ValidationException::withMessages(['transaction' => 'Reversal would make a balance negative.']);
            }

            $locked->current_amount = $voucherAfter;
            $locked->status = bccomp($voucherAfter, '0', 2) === 1 ? StoreCredit::STATUS_ACTIVE : StoreCredit::STATUS_USED;
            $locked->updated_by = $actor->id;
            $locked->save();

            $lockedCustomer->store_credit_balance = $walletAfter;
            $lockedCustomer->save();

            $reversal = StoreCreditTransaction::query()->create([
                'company_id' => $original->company_id,
                'branch_id' => $original->branch_id,
                'store_credit_id' => $locked->id,
                'customer_id' => $lockedCustomer->id,
                'sale_id' => $original->sale_id,
                'return_id' => $original->return_id,
                'type' => StoreCreditTransaction::TYPE_REVERSAL,
                'amount' => $negation,
                'balance_before' => $walletBefore,
                'balance_after' => $walletAfter,
                'reference_number' => $reversalReference,
                'notes' => "Reversal of transaction #{$original->id} — {$clean}",
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Store Credit Reversed', 'store_credit', $locked->id, $original->company_id, $original->branch_id, ['balance_before' => $walletBefore], [
                'balance_after' => $walletAfter,
                'amount' => $negation,
                'reversed_transaction_id' => $original->id,
            ]);

            return $reversal;
        });
    }

    /**
     * Customer wallet summary for profile display.
     *
     * @return array{balance: string, total_credited: string, total_used: string, vouchers: int}
     */
    public function walletSummary(Customer $customer): array
    {
        $credited = (string) StoreCreditTransaction::query()
            ->where('customer_id', $customer->id)
            ->whereIn('type', [StoreCreditTransaction::TYPE_ISSUE, StoreCreditTransaction::TYPE_CREDIT_ADDED, StoreCreditTransaction::TYPE_RETURN_CREDIT])
            ->sum('amount');

        $adjustments = (string) StoreCreditTransaction::query()
            ->where('customer_id', $customer->id)
            ->where('type', StoreCreditTransaction::TYPE_ADJUSTMENT)
            ->sum('amount');

        $used = (string) StoreCreditTransaction::query()
            ->where('customer_id', $customer->id)
            ->whereIn('type', [StoreCreditTransaction::TYPE_REDEEM, StoreCreditTransaction::TYPE_CREDIT_USED])
            ->sum('amount');

        $vouchers = StoreCredit::query()
            ->where('customer_id', $customer->id)
            ->where('status', StoreCredit::STATUS_ACTIVE)
            ->count();

        return [
            'balance' => (string) ($customer->store_credit_balance ?? '0.00'),
            'total_credited' => bcadd($credited, $adjustments, 2),
            'total_used' => ltrim((string) $used, '-') === '' ? '0.00' : (bccomp((string) $used, '0', 2) === -1 ? bcsub('0', (string) $used, 2) : (string) $used),
            'vouchers' => $vouchers,
        ];
    }

    private function referenceExists(int $companyId, string $reference): bool
    {
        return StoreCreditTransaction::query()
            ->where('company_id', $companyId)
            ->where('reference_number', $reference)
            ->exists();
    }

    private function generateUniqueCode(int $companyId): string
    {
        do {
            $code = 'SC-'.$companyId.'-'.strtoupper(Str::random(10));
        } while (StoreCredit::query()->where('code', $code)->exists());

        return $code;
    }

    private function resolveBranch(int $companyId, mixed $branchId): Branch
    {
        $query = Branch::query()->where('company_id', $companyId)->where('is_active', true);

        if ($branchId !== null && (int) $branchId !== 0) {
            $branch = (clone $query)->whereKey((int) $branchId)->first();
            abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

            return $branch;
        }

        $fallback = $query->orderByDesc('is_main')->orderBy('id')->first();
        abort_unless($fallback !== null, 422, 'No active branch is available for this company.');

        return $fallback;
    }

    private function resolveExpiry(mixed $value): ?string
    {
        if ($value === null || trim((string) $value) === '') {
            return null;
        }

        $timestamp = strtotime((string) $value);
        abort_unless($timestamp !== false && $timestamp > time(), 422, 'Expiry date must be in the future.');

        return date('Y-m-d H:i:s', $timestamp);
    }

    private function cleanNote(mixed $note): ?string
    {
        if ($note === null || trim((string) $note) === '') {
            return null;
        }

        return substr(trim((string) $note), 0, 1000);
    }

    private function assertActorScope(User $actor, int $companyId): void
    {
        abort_unless($actor->company_id === null || $actor->company_id === $companyId, 403, 'You do not have access to this company.');
    }
}
