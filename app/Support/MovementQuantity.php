<?php

namespace App\Support;

/**
 * Quantity normalization for the stock movement ledger.
 *
 * `stock_movements.quantity` is a magnitude: the direction lives in
 * `movement_type` (IN/OUT/ADJUST), and a CHECK constraint enforces
 * `quantity > 0`. Writers that also stored the arithmetic sign produced
 * negative rows that could never be inserted and, where they slipped
 * through, inverted every IN/OUT/net aggregate built on the ledger.
 *
 * Adjustments and stock takes naturally carry a signed variance (the
 * direction the physical count moved), so they must be normalized to a
 * magnitude before they reach the ledger.
 */
final class MovementQuantity
{
    /**
     * Return the magnitude of a possibly signed quantity, preserving scale.
     */
    public static function absolute(string $quantity): string
    {
        return bccomp($quantity, '0', 3) === -1
            ? bcmul($quantity, '-1', 3)
            : $quantity;
    }

    /**
     * Direction implied by a signed variance: negative means stock left.
     */
    public static function direction(string $quantity): string
    {
        return bccomp($quantity, '0', 3) === -1 ? 'OUT' : 'IN';
    }
}
