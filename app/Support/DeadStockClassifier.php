<?php

namespace App\Support;

use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Dead stock classification.
 *
 * Pure and side-effect free so the rules can be unit tested without a
 * database, and so the report and any future snapshot generator cannot
 * disagree about what "dead" means.
 *
 * The distinction that matters most here:
 *
 * - NEVER SOLD means the product has never had a qualifying sale. That is a
 *   statement about the product.
 *
 * - INSUFFICIENT HISTORY means we cannot make that statement, because the
 *   product only entered the business part-way through the window. Reporting
 *   these as "never sold" would be inventing a fact, so they are reported
 *   separately and excluded from every value total.
 *
 * A qualifying sale is a `sale_items` row joined to a `sales` row with a
 * status of 'completed' or 'returned'. Cancelled and held sales do not
 * count, and neither do purchases, receipts, transfers, adjustments or
 * stock takes — only a customer buying the product.
 */
final class DeadStockClassifier
{
    /** Every class a row can be given. */
    public const CLASSES = [
        'expired',
        'never_sold',
        'inactive',
        'low_turnover',
        'inactive_product',
        'insufficient_history',
        'zero_stock',
        'active',
    ];

    /** Classes that represent capital that is not moving. */
    public const DEAD_CLASSES = [
        'expired',
        'never_sold',
        'inactive',
        'low_turnover',
        'inactive_product',
    ];

    /** Classes deliberately excluded from the value totals. */
    public const EXCLUDED_CLASSES = [
        'insufficient_history',
        'zero_stock',
        'active',
    ];

    /** @return array<string, string> class => label */
    public static function labels(): array
    {
        return [
            'expired' => 'Expired Batch',
            'never_sold' => 'Never Sold',
            'inactive' => 'Not Sold In Period',
            'low_turnover' => 'Low Turnover',
            'inactive_product' => 'Discontinued Product',
            'insufficient_history' => 'Insufficient History',
            'zero_stock' => 'No Stock',
            'active' => 'Active',
        ];
    }

    public static function label(string $class): string
    {
        return self::labels()[$class] ?? ucwords(str_replace('_', ' ', $class));
    }

    /**
     * Classify one product-location row.
     *
     * @param  array{
     *     quantity: float,
     *     has_sale_ever: bool,
     *     last_sale: string|null,
     *     qty_sold_in_window: float,
     *     visible_since: string|null,
     *     batch_expired: bool,
     *     product_inactive: bool
     * }  $context
     */
    public static function classify(array $context, int $inactivityDays, int $lowTurnoverQty, ?CarbonInterface $today = null): string
    {
        $today ??= Carbon::today();

        // No stock is not dead stock. Excluded before anything else so a
        // zero-stock line can never inflate a valuation.
        if ((float) $context['quantity'] <= 0) {
            return 'zero_stock';
        }

        // An expired batch is unusable whatever else is true of the product.
        if ($context['batch_expired']) {
            return 'expired';
        }

        // A product the business has retired is not going to start selling.
        if ($context['product_inactive']) {
            return 'inactive_product';
        }

        if (! $context['has_sale_ever']) {
            // No sale ever — but only call it that if we were watching the
            // product for the whole window.
            return self::hasSufficientHistory($context['visible_since'], $inactivityDays, $today)
                ? 'never_sold'
                : 'insufficient_history';
        }

        $lastSale = self::toDate($context['last_sale']);

        if ($lastSale !== null && $lastSale->diffInDays($today) >= $inactivityDays) {
            return 'inactive';
        }

        if ($lowTurnoverQty > 0 && (float) $context['qty_sold_in_window'] < $lowTurnoverQty) {
            return 'low_turnover';
        }

        return 'active';
    }

    /**
     * Was the product known to the business for at least the whole window?
     *
     * Without this, a product added three days ago that has not sold yet
     * would be reported as "never sold" for a 60 day window, which is a
     * claim the data cannot support.
     */
    public static function hasSufficientHistory(?string $visibleSince, int $inactivityDays, ?CarbonInterface $today = null): bool
    {
        $since = self::toDate($visibleSince);

        if ($since === null) {
            // No evidence at all of the product's age: history is unknown.
            return false;
        }

        $today ??= Carbon::today();

        return $since->diffInDays($today) >= $inactivityDays;
    }

    private static function toDate(?string $value): ?CarbonInterface
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            return Carbon::parse($value)->startOfDay();
        } catch (\Throwable) {
            return null;
        }
    }
}
