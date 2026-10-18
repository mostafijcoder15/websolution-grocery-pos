<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\Discount;
use App\Models\DiscountApplicable;
use Illuminate\Database\Eloquent\Collection;

/**
 * Applies the campaign discounts of the `discounts` module to a priced cart.
 *
 * Rules implemented (the only ones the schema can express):
 *  - `percentage`    : discount_value% off each eligible line's net.
 *  - `fixed_amount`  : discount_value off the eligible lines, allocated
 *                      across them proportionally to their net.
 *  - `min_purchase_amount` : compared against the gross of the eligible lines.
 *  - `max_discount_amount` : caps the discount's own total; the amounts are
 *                            scaled down proportionally when the cap bites.
 *
 * Each line takes the single best discount it is eligible for (no stacking
 * of campaign discounts), and campaigns always apply on the remainder after
 * the cashier's manual discount and the customer-group percentage.
 */
class DiscountEngine
{
    /**
     * @param  array<int, array<string, mixed>>  $lines
     * @return array{lines: array<int, array<string, mixed>>, applied: array<int, Discount>}
     */
    public function apply(array $lines, int $companyId, ?Customer $customer = null): array
    {
        if ($lines === []) {
            return ['lines' => $lines, 'applied' => []];
        }

        $discounts = $this->candidateDiscounts($companyId);

        if ($discounts === []) {
            return ['lines' => $this->untouched($lines), 'applied' => []];
        }

        $targets = $this->targetsByDiscount($discounts);
        $best = [];
        $applied = [];

        foreach ($discounts as $discount) {
            $eligible = $this->eligibleLines($lines, $discount, $targets, $customer);

            if ($eligible === []) {
                continue;
            }

            if (! $this->meetsMinimum($lines, $eligible, $discount)) {
                continue;
            }

            $amounts = $this->amountsFor($lines, $eligible, $discount);

            if ($amounts === []) {
                continue;
            }

            $applied[$discount->id] = $discount;

            foreach ($amounts as $index => $amount) {
                $current = $best[$index] ?? null;

                if ($current === null || bccomp($amount, $current['amount'], 2) === 1) {
                    $best[$index] = ['amount' => $amount, 'discount' => $discount];
                }
            }
        }

        foreach ($lines as $index => $line) {
            $winner = $best[$index] ?? null;
            $auto = $winner['amount'] ?? '0.00';

            $lines[$index]['auto_discount'] = bcadd($auto, '0', 2);
            $lines[$index]['discount_id'] = $winner['discount']->id ?? null;
            $lines[$index]['coupon_discount'] = false;
            $lines[$index]['net'] = bcsub((string) $line['net'], $auto, 2);
        }

        return ['lines' => array_values($lines), 'applied' => array_values($applied)];
    }

    /**
     * Apply one known discount (a redeemed coupon) to the priced cart.
     *
     * A coupon is an explicit customer choice, so it replaces the automatic
     * campaign selection instead of competing with it.
     *
     * @param  array<int, array<string, mixed>>  $lines
     * @return array{lines: array<int, array<string, mixed>>, applied: array<int, Discount>}
     */
    public function applyCoupon(array $lines, Discount $discount, ?Customer $customer = null): array
    {
        if ($lines === [] || $discount->discount_type === null) {
            return ['lines' => $this->untouched($lines), 'applied' => []];
        }

        $targets = $this->targetsByDiscount([$discount]);
        $eligible = $this->eligibleLines($lines, $discount, $targets, $customer);

        if ($eligible === [] || ! $this->meetsMinimum($lines, $eligible, $discount)) {
            return ['lines' => $this->untouched($lines), 'applied' => []];
        }

        $amounts = $this->amountsFor($lines, $eligible, $discount);

        foreach ($lines as $index => $line) {
            $amount = $amounts[$index] ?? '0.00';

            $lines[$index]['auto_discount'] = bcadd($amount, '0', 2);
            $lines[$index]['discount_id'] = $discount->id;
            $lines[$index]['coupon_discount'] = true;
            $lines[$index]['net'] = bcsub((string) $line['net'], $amount, 2);
        }

        return ['lines' => array_values($lines), 'applied' => [$discount]];
    }

    /**
     * Increment the usage counters for discounts that were actually applied.
     * The conditional update keeps a discount from exceeding max_usage_count.
     *
     * @param  array<int, Discount>  $discounts
     */
    public function recordUsage(array $discounts): void
    {
        foreach ($discounts as $discount) {
            Discount::query()
                ->whereKey($discount->id)
                ->where(fn ($query) => $query
                    ->whereNull('max_usage_count')
                    ->orWhereColumn('usage_count', '<', 'max_usage_count'))
                ->increment('usage_count');
        }
    }

    /** @return Collection<int, Discount> */
    private function candidateDiscounts(int $companyId)
    {
        $today = now()->toDateString();

        return Discount::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->whereIn('discount_type', ['percentage', 'fixed_amount'])
            ->whereDate('valid_from', '<=', $today)
            ->whereDate('valid_until', '>=', $today)
            ->where(fn ($query) => $query
                ->whereNull('max_usage_count')
                ->orWhereColumn('usage_count', '<', 'max_usage_count'))
            ->orderBy('id')
            ->get();
    }

    /**
     * Target ids per discount, grouped by morph type.
     *
     * @param  iterable<Discount>  $discounts
     * @return array<int, array<string, array<int, int>>>
     */
    private function targetsByDiscount(iterable $discounts): array
    {
        $ids = [];

        foreach ($discounts as $discount) {
            $ids[] = $discount->id;
        }

        if ($ids === []) {
            return [];
        }

        $rows = DiscountApplicable::query()
            ->whereIn('discount_id', $ids)
            ->get(['discount_id', 'applicable_id', 'applicable_type']);

        $targets = [];

        foreach ($rows as $row) {
            $targets[$row->discount_id][$row->applicable_type][] = (int) $row->applicable_id;
        }

        return $targets;
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     * @param  array<int, array<string, array<int, int>>>  $targets
     * @return array<int, int>
     */
    private function eligibleLines(array $lines, Discount $discount, array $targets, ?Customer $customer): array
    {
        $scoped = $targets[$discount->id] ?? [];

        return array_values(array_filter(array_keys($lines), function (int $index) use ($lines, $discount, $scoped, $customer): bool {
            $line = $lines[$index];

            if (bccomp((string) $line['net'], '0', 2) !== 1) {
                return false;
            }

            return match ($discount->applicable_on) {
                'all' => true,
                'products' => in_array((int) $line['product_id'], $scoped['product'] ?? [], true),
                'categories' => in_array((int) ($line['category_id'] ?? 0), $scoped['category'] ?? [], true),
                'customers' => $customer !== null && in_array((int) $customer->id, $scoped['customer'] ?? [], true),
                default => false,
            };
        }));
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     * @param  array<int, int>  $eligible
     */
    private function meetsMinimum(array $lines, array $eligible, Discount $discount): bool
    {
        $minimum = (string) ($discount->min_purchase_amount ?? 0);

        if (bccomp($minimum, '0', 2) !== 1) {
            return true;
        }

        $eligibleGross = '0';

        foreach ($eligible as $index) {
            $eligibleGross = bcadd($eligibleGross, (string) $lines[$index]['gross'], 2);
        }

        return bccomp($eligibleGross, $minimum, 2) !== -1;
    }

    /**
     * Per-line discount amounts, honouring max_discount_amount.
     *
     * @param  array<int, array<string, mixed>>  $lines
     * @param  array<int, int>  $eligible
     * @return array<int, string>
     */
    private function amountsFor(array $lines, array $eligible, Discount $discount): array
    {
        $amounts = [];
        $total = '0';

        if ($discount->discount_type === 'percentage') {
            foreach ($eligible as $index) {
                $amount = bcmul((string) $lines[$index]['net'], bcdiv((string) $discount->discount_value, '100', 6), 2);
                $amounts[$index] = $amount;
                $total = bcadd($total, $amount, 2);
            }
        } else {
            $base = '0';

            foreach ($eligible as $index) {
                $base = bcadd($base, (string) $lines[$index]['net'], 2);
            }

            $flat = bcadd((string) $discount->discount_value, '0', 2);

            if (bccomp($flat, $base, 2) === 1) {
                $flat = $base;
            }

            $allocated = '0.00';

            foreach ($eligible as $position => $index) {
                $isLast = $position === count($eligible) - 1;

                $amount = match (true) {
                    $isLast => bcsub($flat, $allocated, 2),
                    bccomp($base, '0', 2) === 1 => bcmul($flat, bcdiv((string) $lines[$index]['net'], $base, 8), 2),
                    default => '0.00',
                };

                $amounts[$index] = $amount;
                $allocated = bcadd($allocated, $amount, 2);
            }

            $total = $flat;
        }

        $cap = $discount->max_discount_amount;

        if ($cap !== null && bccomp((string) $cap, '0', 2) === 1 && bccomp($total, (string) $cap, 2) === 1) {
            return $this->capAmounts($amounts, array_keys($amounts), (string) $cap);
        }

        return $amounts;
    }

    /**
     * Scale amounts down to the cap, giving the last line the remainder so
     * the scaled amounts still add up to exactly the cap.
     *
     * @param  array<int, string>  $amounts
     * @param  array<int, int>  $keys
     * @return array<int, string>
     */
    private function capAmounts(array $amounts, array $keys, string $cap): array
    {
        $total = '0';

        foreach ($amounts as $amount) {
            $total = bcadd($total, $amount, 2);
        }

        if ($total === '0.00' || $keys === []) {
            return $amounts;
        }

        $capped = [];
        $allocated = '0.00';
        $lastKey = $keys[count($keys) - 1];

        foreach ($keys as $position => $key) {
            $amount = $position === count($keys) - 1
                ? bcsub($cap, $allocated, 2)
                : bcmul($amounts[$key], bcdiv($cap, $total, 8), 2);

            $capped[$key] = $amount;
            $allocated = bcadd($allocated, $amount, 2);
        }

        // Guard against a rounding remainder on the last key.
        $capped[$lastKey] = bcadd(bcsub($cap, $allocated, 2), $capped[$lastKey], 2);

        return $capped;
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     * @return array<int, array<string, mixed>>
     */
    private function untouched(array $lines): array
    {
        foreach ($lines as $index => $line) {
            $lines[$index]['auto_discount'] = '0.00';
            $lines[$index]['discount_id'] = null;
            $lines[$index]['coupon_discount'] = false;
        }

        return $lines;
    }
}
