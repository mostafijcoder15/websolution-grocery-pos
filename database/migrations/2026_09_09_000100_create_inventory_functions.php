<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Adjust stock levels safely: rejects zero delta, upserts on positive
        // delta, decrements with reserved-quantity guard on negative delta,
        // raises on insufficient stock, returns the resulting quantity.
        // Notes: <=> is NULL-safe equality; ON DUPLICATE KEY UPDATE fires on
        // uq_stock_levels_identity.
        // OPS NOTE: creating stored functions with binary logging enabled may
        // require log_bin_trust_function_creators=1 or a privileged account.
        // The DROP keeps migrate:fresh idempotent: fresh drops tables (and
        // their triggers) but never schema-level functions.
        DB::statement('DROP FUNCTION IF EXISTS adjust_stock_level');
        DB::statement(<<<'SQL'
            CREATE FUNCTION adjust_stock_level(
              p_company_id BIGINT UNSIGNED,
              p_branch_id BIGINT UNSIGNED,
              p_warehouse_id BIGINT UNSIGNED,
              p_product_id BIGINT UNSIGNED,
              p_variant_id BIGINT UNSIGNED,
              p_batch_id BIGINT UNSIGNED,
              p_delta DECIMAL(15,3)
            )
            RETURNS DECIMAL(15,3)
            MODIFIES SQL DATA
            BEGIN
              DECLARE v_quantity DECIMAL(15,3);

              IF p_delta = 0 THEN
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Stock delta cannot be zero';
              END IF;

              IF p_delta > 0 THEN
                INSERT INTO stock_levels (
                  company_id, branch_id, warehouse_id, product_id, variant_id, batch_id,
                  quantity, reserved_quantity, avg_cost, updated_at
                )
                VALUES (
                  p_company_id, p_branch_id, p_warehouse_id, p_product_id, p_variant_id, p_batch_id,
                  p_delta, 0, 0, CURRENT_TIMESTAMP
                )
                ON DUPLICATE KEY UPDATE
                  quantity = stock_levels.quantity + p_delta,
                  updated_at = CURRENT_TIMESTAMP;

                SELECT quantity INTO v_quantity
                  FROM stock_levels
                 WHERE company_id = p_company_id
                   AND warehouse_id = p_warehouse_id
                   AND product_id = p_product_id
                   AND variant_id <=> p_variant_id
                   AND batch_id <=> p_batch_id;
              ELSE
                UPDATE stock_levels
                   SET quantity = quantity + p_delta,
                       updated_at = CURRENT_TIMESTAMP
                 WHERE company_id = p_company_id
                   AND warehouse_id = p_warehouse_id
                   AND product_id = p_product_id
                   AND variant_id <=> p_variant_id
                   AND batch_id <=> p_batch_id
                   AND quantity + p_delta >= reserved_quantity;

                IF ROW_COUNT() = 0 THEN
                  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Insufficient available stock';
                END IF;

                SELECT quantity INTO v_quantity
                  FROM stock_levels
                 WHERE company_id = p_company_id
                   AND warehouse_id = p_warehouse_id
                   AND product_id = p_product_id
                   AND variant_id <=> p_variant_id
                   AND batch_id <=> p_batch_id;
              END IF;

              RETURN v_quantity;
            END
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP FUNCTION IF EXISTS adjust_stock_level');
    }
};
