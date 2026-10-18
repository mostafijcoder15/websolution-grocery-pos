<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\LoyaltyProgram;
use App\Models\LoyaltyTransaction;
use App\Models\Sale;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Owns the loyalty ledger.
 *
 * `customers.loyalty_points` is the running balance and
 * `loyalty_transactions.balance_after` is its history: every movement writes
 * both in the same transaction, with the customer row locked so two tills
 * cannot spend the same points. `points` is signed — a positive value adds to
 * the balance, a negative value (redeem/expire/reversal) takes from it.
 */
class LoyaltyService
{
    /** The company's active program, or null when loyalty is switched off. */
    public function activeProgram(int $companyId): ?LoyaltyProgram
    {
        return LoyaltyProgram::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderBy('id')
            ->first();
    }

    /**
     * Post the points a customer earned on a completed sale.
     */
    public function earnFromSale(User $actor, Sale $sale, Customer $customer): ?LoyaltyTransaction
    {
        $program = $this->activeProgram((int) $customer->company_id);

        if ($program === null) {
            return null;
        }

        $rate = (string) ($program->points_per_currency ?? 0);

        if (bccomp($rate, '0', 4) !== 1) {
            return null;
        }

        // Points are earned on the amount actually paid, rounded down.
        $points = (int) floor((float) bcmul((string) $sale->total, $rate, 4));

        if ($points <= 0) {
            return null;
        }

        return $this->post(
            $customer,
            $program,
            $points,
            'earn',
            $sale->id,
            'Earned on sale '.$sale->sale_no,
            $actor,
        );
    }

    /**
     * How much currency a point quantity is worth: redemption_rate is the
     * number of points that buys ৳1, so 250 points at 100 per unit is ৳2.50.
     * The result is kept to whole paisa.
     */
    public function redemptionValue(LoyaltyProgram $program, int $points): string
    {
        $rate = (string) ($program->redemption_rate ?? 0);

        if ($points <= 0 || bccomp($rate, '0', 4) !== 1) {
            return '0.00';
        }

        return bcadd(bcdiv((string) $points, $rate, 2), '0', 2);
    }

    /**
     * Spend points at the till. Returns the currency value taken off the sale.
     */
    public function redeemForSale(User $actor, Sale $sale, Customer $customer, int $points): array
    {
        $program = $this->activeProgram((int) $customer->company_id);

        if ($program === null) {
            throw ValidationException::withMessages(['redeem_points' => 'No loyalty program is active for this company.']);
        }

        if ($points <= 0) {
            throw ValidationException::withMessages(['redeem_points' => 'Points to redeem must be greater than zero.']);
        }

        $value = $this->redemptionValue($program, $points);

        if (bccomp($value, '1', 2) === -1) {
            throw ValidationException::withMessages(['redeem_points' => 'These points are worth less than ৳1, so they cannot be redeemed yet.']);
        }

        $transaction = $this->post(
            $customer,
            $program,
            -$points,
            'redeem',
            $sale->id,
            'Redeemed on sale '.$sale->sale_no,
            $actor,
        );

        AuditLogger::record($actor, 'Loyalty Points Redeemed', 'sale', $sale->id, $sale->company_id, $sale->branch_id, [], [
            'customer_id' => $customer->id,
            'points' => $points,
            'value' => $value,
        ]);

        return ['transaction' => $transaction, 'value' => $value];
    }

    /**
     * Manual correction from the member ledger (grant or deduct).
     */
    public function adjust(User $actor, Customer $customer, int $points, string $note): LoyaltyTransaction
    {
        if ($points === 0) {
            throw ValidationException::withMessages(['points' => 'The adjustment must not be zero.']);
        }

        $program = $this->activeProgram((int) $customer->company_id);

        if ($program === null) {
            throw ValidationException::withMessages(['customer_id' => 'No loyalty program is active for this company.']);
        }

        return $this->post(
            $customer,
            $program,
            $points,
            'adjust',
            null,
            $note !== '' ? $note : 'Manual adjustment',
            $actor,
        );
    }

    /**
     * Expire points that fall outside the program's policy.
     */
    public function expire(User $actor, Customer $customer, int $points, string $note): LoyaltyTransaction
    {
        if ($points <= 0) {
            throw ValidationException::withMessages(['points' => 'The amount to expire must be greater than zero.']);
        }

        $program = $this->activeProgram((int) $customer->company_id);

        if ($program === null) {
            throw ValidationException::withMessages(['customer_id' => 'No loyalty program is active for this company.']);
        }

        return $this->post(
            $customer,
            $program,
            -$points,
            'expire',
            null,
            $note !== '' ? $note : 'Points expired',
            $actor,
        );
    }

    /**
     * Take back the points a returned sale earned. Never drives the balance
     * below zero — an already-spent balance simply absorbs the reversal.
     */
    public function reverseEarnedPoints(User $actor, Sale $sale, string $reason): void
    {
        $earned = LoyaltyTransaction::query()
            ->where('sale_id', $sale->id)
            ->where('type', 'earn')
            ->get(['id', 'customer_id', 'points']);

        foreach ($earned as $transaction) {
            $customer = Customer::query()->lockForUpdate()->find($transaction->customer_id);

            if ($customer === null) {
                continue;
            }

            $outstanding = (int) LoyaltyTransaction::query()
                ->where('customer_id', $customer->id)
                ->whereIn('type', ['earn', 'adjust'])
                ->sum('points');

            $reversal = min((int) $transaction->points, max(0, (int) $customer->loyalty_points));

            if ($reversal <= 0 || $reversal > $outstanding) {
                continue;
            }

            $program = $this->activeProgram((int) $customer->company_id);

            if ($program === null) {
                continue;
            }

            $this->post(
                $customer,
                $program,
                -$reversal,
                'adjust',
                $sale->id,
                'Reversed by return of '.$sale->sale_no.($reason !== '' ? ': '.$reason : ''),
                $actor,
            );
        }
    }

    /**
     * Append one ledger entry and move the balance with it.
     */
    private function post(
        Customer $customer,
        LoyaltyProgram $program,
        int $points,
        string $type,
        ?int $saleId,
        string $note,
        User $actor,
    ): LoyaltyTransaction {
        return DB::transaction(function () use ($customer, $program, $points, $type, $saleId, $note): LoyaltyTransaction {
            $locked = Customer::query()->lockForUpdate()->find($customer->id)
                ?? abort(422, 'The member no longer exists.');

            $balance = (int) $locked->loyalty_points + $points;

            if ($balance < 0) {
                throw ValidationException::withMessages([
                    'points' => 'This member does not have enough points. Available: '.(int) $locked->loyalty_points.'.',
                ]);
            }

            $locked->loyalty_points = $balance;
            $locked->save();

            return LoyaltyTransaction::query()->create([
                'company_id' => $locked->company_id,
                'customer_id' => $locked->id,
                'program_id' => $program->id,
                'sale_id' => $saleId,
                'points' => $points,
                'type' => $type,
                'balance_after' => $balance,
                'note' => $note !== '' ? mb_substr($note, 0, 1000) : null,
            ]);
        });
    }
}
