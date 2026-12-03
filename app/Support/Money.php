<?php

namespace App\Support;

/**
 * Money rounding and allocation for POS and discount math.
 *
 * bcmath truncates when it is asked for a lower scale, so
 * bcmul($amount, $rate, 2) silently under-charges tax and discounts
 * (5 × 0.333 became 1.66 instead of 1.67). Every monetary value derived
 * from a multiplication or division goes through round(), and every
 * split of a total across lines goes through allocate().
 */
final class Money
{
    /**
     * Round to 2 decimals, halves away from zero.
     */
    public static function round(string $amount): string
    {
        return bccomp($amount, '0', 8) === -1
            ? bcsub($amount, '0.005', 2)
            : bcadd($amount, '0.005', 2);
    }

    /**
     * Split a 2-decimal total across weighted keys so the shares add up to
     * exactly the total (largest-remainder method, whole cents).
     *
     * @param  array<int|string, string>  $weights  non-negative weights, keys preserved
     * @return array<int|string, string>
     */
    public static function allocate(string $total, array $weights): array
    {
        $sum = '0';

        foreach ($weights as $weight) {
            $sum = bcadd($sum, $weight, 12);
        }

        $shares = array_fill_keys(array_keys($weights), '0.00');

        if ($sum === '0' || bccomp($sum, '0', 12) !== 1) {
            return $shares;
        }

        $cents = (int) bcmul($total, '100', 0);
        $cents = max($cents, 0);

        $floors = [];
        $remainders = [];
        $floorSum = 0;

        foreach ($weights as $key => $weight) {
            $exact = bcmul((string) $cents, bcdiv($weight, $sum, 14), 12);
            $floor = (int) bcadd($exact, '0', 0);

            $floors[$key] = $floor;
            $remainders[$key] = bcsub($exact, (string) $floor, 12);
            $floorSum += $floor;
        }

        $order = array_keys($weights);
        usort($order, fn ($a, $b) => bccomp($remainders[$b], $remainders[$a], 12));

        $leftover = $cents - $floorSum;

        foreach (array_slice($order, 0, max($leftover, 0)) as $key) {
            $floors[$key]++;
        }

        foreach ($floors as $key => $cent) {
            $shares[$key] = bcdiv((string) $cent, '100', 2);
        }

        return $shares;
    }
}
