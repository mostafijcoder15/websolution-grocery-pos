<?php

namespace App\Support;

/**
 * Single source of truth for stock movement taxonomy.
 *
 * Directions come from the ledger CHECK (IN / OUT / ADJUST) while reference
 * types mirror the inventory transactions that actually write movements.
 * Source routes power "View source transaction" links; a null route means
 * the movement is shown without a link rather than a dead one.
 */
final class StockMovementMeta
{
    public const DIRECTIONS = ['IN', 'OUT', 'ADJUST'];

    /** @return array<string, string> reference_type => label */
    public static function references(): array
    {
        return [
            'stock_in' => 'Stock In',
            'stock_out' => 'Stock Out',
            'stock_transfer' => 'Stock Transfer',
            'stock_adjustment' => 'Stock Adjustment',
            'stock_take' => 'Stock Take',
            'purchase' => 'Purchase',
            'purchase_receiving' => 'Purchase Receiving',
            'purchase_return' => 'Purchase Return',
            // Written by PosService and SaleService.
            'sale' => 'Sale',
            // Written by SalesReturnService.
            'sales_return' => 'Sales Return',
        ];
    }

    public static function referenceLabel(string $referenceType): string
    {
        return self::references()[$referenceType] ?? ucwords(str_replace('_', ' ', $referenceType));
    }

    /** Route name for the source transaction details page, if one exists. */
    public static function sourceRoute(string $referenceType): ?string
    {
        return match ($referenceType) {
            'stock_in' => 'inventory.stock-in.show',
            'stock_out' => 'inventory.stock-out.show',
            'stock_transfer' => 'inventory.transfers.show',
            'stock_adjustment' => 'inventory.adjustments.show',
            'stock_take' => 'inventory.stock-takes.show',
            'purchase' => 'purchases.show',
            'purchase_receiving' => 'purchase-receivings.show',
            'purchase_return' => 'purchase-returns.show',
            'sale' => 'sales.show',
            'sales_return' => 'sales-returns.show',
            default => null,
        };
    }
}
