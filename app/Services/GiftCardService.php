<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\GiftCard;
use App\Models\GiftCardTransaction;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class GiftCardService
{
    /**
     * Issue a new gift card. The plaintext PIN is returned once for
     * printing/hand-over; only its hash is persisted.
     *
     * @param  array<string, mixed>  $attributes
     * @return array{card: GiftCard, pin: string}
     */
    public function issue(User $actor, array $attributes): array
    {
        return DB::transaction(function () use ($actor, $attributes): array {
            $companyId = $this->resolveCompanyId($actor, $attributes);
            $branch = $this->resolveBranch($companyId, $attributes['branch_id'] ?? null);
            $customer = $this->resolveCustomer($companyId, $attributes['customer_id'] ?? null);

            $amount = (string) ($attributes['amount'] ?? '0');

            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Gift card amount must be greater than zero.']);
            }

            $expiry = $this->resolveExpiry($attributes['expiry_date'] ?? $attributes['expires_at'] ?? null);

            $pin = $this->generatePin();
            $cardNumber = $this->generateUniqueCardNumber($companyId, (string) ($attributes['card_number'] ?? ''));
            $code = $this->generateUniqueCode();

            $card = GiftCard::query()->create([
                'company_id' => $companyId,
                'branch_id' => $branch->id,
                'customer_id' => $customer?->id,
                'card_number' => $cardNumber,
                'gift_card_code' => $code,
                'pin_hash' => Hash::make($pin),
                'initial_value' => $amount,
                'current_balance' => $amount,
                'currency' => $attributes['currency'] ?? 'USD',
                'issued_to_customer_id' => $customer?->id,
                'issued_by_user_id' => $actor->id,
                'status' => GiftCard::STATUS_ACTIVE,
                'notes' => $this->cleanNote($attributes['notes'] ?? null),
                'issued_at' => now(),
                'expires_at' => $expiry,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            GiftCardTransaction::query()->create([
                'company_id' => $companyId,
                'branch_id' => $branch->id,
                'gift_card_id' => $card->id,
                'type' => GiftCardTransaction::TYPE_ISSUE,
                'amount' => $amount,
                'balance_before' => '0.00',
                'balance_after' => $amount,
                'reference_note' => 'Gift card issued'.($customer !== null ? " to {$customer->name}" : ''),
                'reference_number' => $this->reference('issue', $card->id),
                'notes' => $this->cleanNote($attributes['notes'] ?? null),
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Gift Card Issued', 'gift_card', $card->id, $companyId, $branch->id, [], [
                'card_number' => $cardNumber,
                'amount' => $amount,
                'customer_id' => $customer?->id,
            ]);

            return ['card' => $card->refresh(), 'pin' => $pin];
        });
    }

    /**
     * Recharge (top up) a gift card balance.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function recharge(User $actor, GiftCard $giftCard, array $attributes): GiftCard
    {
        return DB::transaction(function () use ($actor, $giftCard, $attributes): GiftCard {
            $locked = GiftCard::query()->whereKey($giftCard->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);

            abort_unless($locked->status !== GiftCard::STATUS_BLOCKED, 422, 'This gift card is blocked.');

            if ($locked->isExpired()) {
                $this->markExpired($locked);
                throw ValidationException::withMessages(['gift_card' => 'This gift card has expired.']);
            }

            $amount = (string) ($attributes['amount'] ?? '0');

            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Recharge amount must be greater than zero.']);
            }

            $branchId = $this->resolveBranch($locked->company_id, $attributes['branch_id'] ?? $locked->branch_id)->id;

            $before = (string) $locked->current_balance;
            $after = bcadd($before, $amount, 2);
            $locked->current_balance = $after;

            if ($locked->status === GiftCard::STATUS_REDEEMED || $locked->status === GiftCard::STATUS_USED) {
                $locked->status = GiftCard::STATUS_ACTIVE;
                $locked->redeemed_at = null;
            }

            $locked->updated_by = $actor->id;
            $locked->save();

            GiftCardTransaction::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $branchId,
                'gift_card_id' => $locked->id,
                'type' => GiftCardTransaction::TYPE_RECHARGE,
                'amount' => $amount,
                'balance_before' => $before,
                'balance_after' => $after,
                'reference_note' => 'Gift card recharged',
                'reference_number' => $attributes['reference_number'] ?? $this->reference('recharge', $locked->id),
                'notes' => $this->cleanNote($attributes['notes'] ?? null),
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Gift Card Recharged', 'gift_card', $locked->id, $locked->company_id, $branchId, ['balance_before' => $before], ['balance_after' => $after, 'amount' => $amount]);

            return $locked->refresh();
        });
    }

    /**
     * Validate a card for POS redemption WITHOUT moving money.
     * Never trust frontend balances — everything is re-read under lock
     * at post time by redeemForSale().
     *
     * @return array{card: GiftCard, redeemable: string}
     */
    public function validateForRedemption(User $actor, string $cardNumber, string $requestedAmount, ?string $pin = null): array
    {
        $card = GiftCard::query()->where('card_number', $cardNumber)->first();
        abort_unless($card !== null, 404, 'Gift card not found.');
        $this->assertActorScope($actor, $card->company_id);

        $this->assertRedeemable($card, $pin);

        if (bccomp($requestedAmount, '0', 2) !== 1) {
            throw ValidationException::withMessages(['amount' => 'Redemption amount must be greater than zero.']);
        }

        $redeemable = bccomp((string) $card->current_balance, $requestedAmount, 2) === -1
            ? (string) $card->current_balance
            : $requestedAmount;

        return ['card' => $card, 'redeemable' => $redeemable];
    }

    /**
     * Redeem a gift card against a POS sale atomically:
     * row lock → re-validate → ledger entry → balance update →
     * payment + allocation → sale totals. Supports partial payment:
     * pass the gift-card portion; the POS posts the remainder
     * through other payment methods.
     *
     * @param  array<string, mixed>  $attributes  amount?, pin?, branch_id?, reference_number?
     */
    public function redeemForSale(User $actor, GiftCard $giftCard, Sale $sale, array $attributes): Payment
    {
        return DB::transaction(function () use ($actor, $giftCard, $sale, $attributes): Payment {
            $locked = GiftCard::query()->whereKey($giftCard->id)->lockForUpdate()->firstOrFail();
            $lockedSale = Sale::query()->whereKey($sale->id)->lockForUpdate()->firstOrFail();

            $this->assertActorScope($actor, $locked->company_id);
            abort_unless($lockedSale->company_id === $locked->company_id, 422, 'Sale and gift card belong to different companies.');
            abort_unless($lockedSale->status === 'completed' || $lockedSale->status === 'hold', 422, 'Gift cards can only be applied to open sales.');

            $this->assertRedeemable($locked, $attributes['pin'] ?? null);

            $requested = (string) ($attributes['amount'] ?? $lockedSale->due_amount ?? '0');

            if (bccomp($requested, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Redemption amount must be greater than zero.']);
            }

            $due = (string) ($lockedSale->due_amount ?? $lockedSale->total ?? '0');
            $capped = bccomp($requested, $due, 2) === 1 ? $due : $requested;
            $redeemAmount = bccomp((string) $locked->current_balance, $capped, 2) === -1
                ? (string) $locked->current_balance
                : $capped;

            if (bccomp($redeemAmount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Insufficient gift card balance.']);
            }

            $branchId = $this->resolveBranch($locked->company_id, $attributes['branch_id'] ?? $lockedSale->branch_id)->id;
            $reference = (string) ($attributes['reference_number'] ?? "sale-use:{$lockedSale->id}:{$locked->id}");

            abort_if(GiftCardTransaction::query()
                ->where('company_id', $locked->company_id)
                ->where('reference_number', $reference)
                ->exists(), 422, 'This redemption was already processed.');

            $before = (string) $locked->current_balance;
            $after = bcsub($before, $redeemAmount, 2);
            $locked->current_balance = $after;

            if (bccomp($after, '0', 2) !== 1) {
                $locked->status = GiftCard::STATUS_REDEEMED;
                $locked->redeemed_at = now();
            }

            $locked->updated_by = $actor->id;
            $locked->save();

            GiftCardTransaction::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $branchId,
                'gift_card_id' => $locked->id,
                'sale_id' => $lockedSale->id,
                'type' => GiftCardTransaction::TYPE_REDEMPTION,
                'amount' => $redeemAmount,
                'balance_before' => $before,
                'balance_after' => $after,
                'reference_note' => "Redeemed against sale {$lockedSale->sale_no}",
                'reference_number' => $reference,
                'notes' => $this->cleanNote($attributes['notes'] ?? null),
                'created_by' => $actor->id,
            ]);

            $payment = Payment::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $branchId,
                'party_type' => $lockedSale->customer_id !== null ? 'customer' : 'sale',
                'party_id' => $lockedSale->customer_id ?? $lockedSale->id,
                'payment_method' => 'gift_card',
                'amount' => $redeemAmount,
                'direction' => 'in',
                'status' => 'completed',
                'reference_no' => $locked->card_number,
                'paid_by' => $actor->id,
                'paid_at' => now(),
                'note' => "Gift card {$locked->card_number} redemption",
            ]);

            PaymentAllocation::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $branchId,
                'payment_id' => $payment->id,
                'allocatable_type' => Sale::class,
                'allocatable_id' => $lockedSale->id,
                'amount' => $redeemAmount,
            ]);

            $lockedSale->paid_amount = bcadd((string) $lockedSale->paid_amount, $redeemAmount, 2);
            $lockedSale->due_amount = bcsub((string) $lockedSale->total, (string) $lockedSale->paid_amount, 2);

            if (bccomp((string) $lockedSale->due_amount, '0', 2) < 0) {
                $lockedSale->due_amount = '0.00';
            }

            $lockedSale->payment_status = bccomp((string) $lockedSale->due_amount, '0', 2) === 0 ? 'paid' : 'partial';
            $lockedSale->save();

            AuditLogger::record($actor, 'Gift Card Redeemed', 'gift_card', $locked->id, $locked->company_id, $branchId, ['balance_before' => $before], [
                'balance_after' => $after,
                'amount' => $redeemAmount,
                'sale_id' => $lockedSale->id,
                'payment_id' => $payment->id,
            ]);

            return $payment->refresh();
        });
    }

    /**
     * Refund a redeemed amount back to the card (sale return flow).
     * Idempotent per return via reference_number.
     */
    public function refundToCard(User $actor, GiftCard $giftCard, SalesReturn $salesReturn, string $amount, ?string $notes = null): GiftCardTransaction
    {
        return DB::transaction(function () use ($actor, $giftCard, $salesReturn, $amount, $notes): GiftCardTransaction {
            $locked = GiftCard::query()->whereKey($giftCard->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);
            abort_unless($salesReturn->company_id === $locked->company_id, 422, 'Return and gift card belong to different companies.');

            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Refund amount must be greater than zero.']);
            }

            $reference = "return:{$salesReturn->id}:card:{$locked->id}";

            $existing = GiftCardTransaction::query()
                ->where('company_id', $locked->company_id)
                ->where('reference_number', $reference)
                ->first();

            if ($existing !== null) {
                return $existing;
            }

            abort_unless($locked->status !== GiftCard::STATUS_BLOCKED, 422, 'This gift card is blocked.');

            $before = (string) $locked->current_balance;
            $after = bcadd($before, $amount, 2);
            $locked->current_balance = $after;

            if ($locked->status === GiftCard::STATUS_REDEEMED || $locked->status === GiftCard::STATUS_USED) {
                $locked->status = GiftCard::STATUS_ACTIVE;
                $locked->redeemed_at = null;
            }

            $locked->updated_by = $actor->id;
            $locked->save();

            $transaction = GiftCardTransaction::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $salesReturn->branch_id ?? $locked->branch_id,
                'gift_card_id' => $locked->id,
                'sale_id' => $salesReturn->sale_id,
                'type' => GiftCardTransaction::TYPE_REFUND,
                'amount' => $amount,
                'balance_before' => $before,
                'balance_after' => $after,
                'reference_note' => "Refund for return {$salesReturn->return_no}",
                'reference_number' => $reference,
                'notes' => $this->cleanNote($notes),
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, 'Gift Card Refunded', 'gift_card', $locked->id, $locked->company_id, $salesReturn->branch_id, ['balance_before' => $before], [
                'balance_after' => $after,
                'amount' => $amount,
                'return_id' => $salesReturn->id,
            ]);

            return $transaction;
        });
    }

    /**
     * Block or unblock a card. Blocking never edits the balance.
     */
    public function setBlocked(User $actor, GiftCard $giftCard, bool $blocked): GiftCard
    {
        return DB::transaction(function () use ($actor, $giftCard, $blocked): GiftCard {
            $locked = GiftCard::query()->whereKey($giftCard->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);

            $before = $locked->status;

            if ($blocked) {
                $locked->status = GiftCard::STATUS_BLOCKED;
            } else {
                abort_if($locked->status !== GiftCard::STATUS_BLOCKED, 422, 'Only blocked cards can be unblocked.');
                $locked->status = $locked->isExpired() ? GiftCard::STATUS_EXPIRED : GiftCard::STATUS_ACTIVE;
            }

            $locked->updated_by = $actor->id;
            $locked->save();

            GiftCardTransaction::query()->create([
                'company_id' => $locked->company_id,
                'branch_id' => $locked->branch_id,
                'gift_card_id' => $locked->id,
                'type' => GiftCardTransaction::TYPE_ADJUSTMENT,
                'amount' => '0.00',
                'balance_before' => (string) $locked->current_balance,
                'balance_after' => (string) $locked->current_balance,
                'reference_note' => $blocked ? 'Gift card blocked' : 'Gift card unblocked',
                'reference_number' => $this->reference($blocked ? 'block' : 'unblock', $locked->id),
                'created_by' => $actor->id,
            ]);

            AuditLogger::record($actor, $blocked ? 'Gift Card Blocked' : 'Gift Card Unblocked', 'gift_card', $locked->id, $locked->company_id, $locked->branch_id, ['status' => $before], ['status' => $locked->status]);

            return $locked->refresh();
        });
    }

    /**
     * Reconciled balance: cached value plus ledger-derived total for audit.
     *
     * @return array{cached: string, ledger: string, in_sync: bool}
     */
    public function calculateBalance(GiftCard $giftCard): array
    {
        $cached = (string) $giftCard->current_balance;

        $credits = (string) GiftCardTransaction::query()
            ->where('gift_card_id', $giftCard->id)
            ->whereIn('type', [GiftCardTransaction::TYPE_ISSUE, GiftCardTransaction::TYPE_TOPUP, GiftCardTransaction::TYPE_RECHARGE, GiftCardTransaction::TYPE_REFUND])
            ->sum('amount');

        $debits = (string) GiftCardTransaction::query()
            ->where('gift_card_id', $giftCard->id)
            ->whereIn('type', [GiftCardTransaction::TYPE_REDEEM, GiftCardTransaction::TYPE_REDEMPTION, GiftCardTransaction::TYPE_EXPIRY, GiftCardTransaction::TYPE_EXPIRY_ADJUSTMENT])
            ->sum('amount');

        $ledger = bcsub($credits, $debits, 2);

        return ['cached' => $cached, 'ledger' => $ledger, 'in_sync' => bccomp($cached, $ledger, 2) === 0];
    }

    private function assertRedeemable(GiftCard $card, ?string $pin): void
    {
        abort_unless($card->status !== GiftCard::STATUS_BLOCKED, 422, 'This gift card is blocked.');
        abort_unless($card->status !== GiftCard::STATUS_INACTIVE, 422, 'This gift card is inactive.');

        if ($card->isExpired()) {
            throw ValidationException::withMessages(['gift_card' => 'This gift card has expired.']);
        }

        if (bccomp((string) $card->current_balance, '0', 2) !== 1) {
            throw ValidationException::withMessages(['gift_card' => 'This gift card has no remaining balance.']);
        }

        if ($pin !== null && $pin !== '' && ! Hash::check($pin, $card->pin_hash)) {
            throw ValidationException::withMessages(['pin' => 'Invalid gift card PIN.']);
        }
    }

    private function markExpired(GiftCard $card): void
    {
        $card->status = GiftCard::STATUS_EXPIRED;
        $card->save();
    }

    private function resolveCompanyId(User $actor, array $attributes): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        $companyId = (int) ($attributes['company_id'] ?? 0);
        abort_unless($companyId !== 0, 422, 'A company must be selected.');

        return $companyId;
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

    private function resolveCustomer(int $companyId, mixed $customerId): ?Customer
    {
        if ($customerId === null || (int) $customerId === 0) {
            return null;
        }

        $customer = Customer::query()->whereKey((int) $customerId)->first();
        abort_unless($customer !== null && $customer->company_id === $companyId, 422, 'The selected customer does not belong to this company.');

        return $customer;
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

    private function generatePin(): string
    {
        return (string) random_int(1000, 9999);
    }

    private function generateUniqueCardNumber(int $companyId, string $requested): string
    {
        $candidate = trim($requested);

        if ($candidate !== '') {
            abort_if(GiftCard::query()->where('card_number', $candidate)->exists(), 422, 'This card number is already in use.');

            return $candidate;
        }

        do {
            $candidate = 'GC-'.$companyId.'-'.strtoupper(Str::random(10));
        } while (GiftCard::query()->where('card_number', $candidate)->exists());

        return $candidate;
    }

    private function generateUniqueCode(): string
    {
        do {
            $code = strtoupper(Str::random(16));
        } while (GiftCard::query()->where('gift_card_code', $code)->exists());

        return $code;
    }

    private function reference(string $prefix, int $cardId): string
    {
        return "{$prefix}:{$cardId}:".Str::random(12);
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
