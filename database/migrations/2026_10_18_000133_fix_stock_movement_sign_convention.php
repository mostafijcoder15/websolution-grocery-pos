<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Stock movement ledger integrity.
 *
 * Two defects made every Stock Movements report unreliable:
 *
 * 1. SIGN CONVENTION. Stock adjustments and stock takes store a signed
 *    variance, and their writers wrote that sign straight into
 *    `stock_movements.quantity` for OUT movements. `quantity` is a magnitude
 *    (the direction lives in `movement_type`), so `SUM(quantity)` grouped by
 *    direction mixed signed and unsigned magnitudes, and the derived
 *    net = in - out figure moved the wrong way for every decreasing
 *    variance. Writers are fixed in StockAdjustmentService and
 *    StockTakeService; this repairs any rows already written.
 *
 *    The `chk_stock_movements_quantity CHECK (quantity > 0)` constraint is
 *    deliberately KEPT — on MySQL it rejects these rows outright, which is
 *    why decreasing counts never persisted in the first place. It now acts
 *    as a guard against regressions.
 *
 * 2. REVERSE LOOKUP. The payment allocation index leads with `payment_id`,
 *    but reports filter allocations by the target of the payment. This adds
 *    the index in that direction. Purely additive.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement(
            'UPDATE stock_movements SET quantity = ABS(quantity) WHERE quantity < 0'
        );

        DB::statement(
            'CREATE INDEX idx_payment_alloc_allocatable ON payment_allocations (allocatable_type, allocatable_id)'
        );
    }

    public function down(): void
    {
        DB::statement('DROP INDEX idx_payment_alloc_allocatable ON payment_allocations');
    }
};
