<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Data-integrity hardening: CHECKs and supporting indexes.

        // Enforce NOT NULL on product_prices.effective_from (DATE).
        DB::statement('ALTER TABLE product_prices MODIFY COLUMN effective_from DATE NOT NULL');

        // Branch-scope rule for product_prices.
        // NOTE: intentionally NOT a CHECK constraint — MySQL error 3823 forbids
        // CHECKs on columns used in a FOREIGN KEY with a referential action
        // (branch_id is ON DELETE SET NULL). Enforce "branch type <=> branch
        // set" in application validation instead.

        // Reject blank barcode codes.
        DB::statement(<<<'SQL'
            ALTER TABLE product_barcodes
              ADD CONSTRAINT chk_product_barcodes_code_not_blank
              CHECK (length(TRIM(code)) > 0)
        SQL);

        // Manufacturing/expiry date consistency for batches.
        DB::statement(<<<'SQL'
            ALTER TABLE batches
              ADD CONSTRAINT chk_batches_dates
              CHECK (
                manufacturing_date IS NULL
                OR expiry_date IS NULL
                OR expiry_date >= manufacturing_date
              )
        SQL);

        // Non-negative average cost for stock levels.
        DB::statement(<<<'SQL'
            ALTER TABLE stock_levels
              ADD CONSTRAINT chk_stock_levels_avg_cost_nonnegative
              CHECK (avg_cost >= 0)
        SQL);

        // Supporting BTREE indexes.

        // Fast FEFO batch lookup.
        DB::statement(<<<'SQL'
            CREATE INDEX idx_batches_active_fefo
            ON batches(product_id, warehouse_id, expiry_date, id)
        SQL);

        // One active SKU per company (generated column + UNIQUE).
        Schema::table('products', function (Blueprint $table) {
            $table->string('sku_active', 100)->nullable()->virtualAs('IF(deleted_at IS NULL, sku, NULL)');
        });
        DB::statement(<<<'SQL'
            CREATE UNIQUE INDEX uq_products_company_sku_active
            ON products(company_id, sku_active)
        SQL);

        // Active barcode lookup by code.
        DB::statement(<<<'SQL'
            CREATE INDEX idx_product_barcodes_active_code
            ON product_barcodes(code)
        SQL);

        // In-stock lookup per warehouse product.
        DB::statement(<<<'SQL'
            CREATE INDEX idx_stock_levels_pos_product
            ON stock_levels(company_id, warehouse_id, product_id)
        SQL);

        // Movement history ordered newest-first (descending index).
        DB::statement(<<<'SQL'
            CREATE INDEX idx_stock_movements_product_date
            ON stock_movements(company_id, warehouse_id, product_id, created_at DESC, id DESC)
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP INDEX idx_stock_movements_product_date ON stock_movements');
        DB::statement('DROP INDEX idx_stock_levels_pos_product ON stock_levels');
        DB::statement('DROP INDEX idx_product_barcodes_active_code ON product_barcodes');
        DB::statement('DROP INDEX uq_products_company_sku_active ON products');
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('sku_active');
        });
        DB::statement('DROP INDEX idx_batches_active_fefo ON batches');
        DB::statement('ALTER TABLE stock_levels DROP CHECK chk_stock_levels_avg_cost_nonnegative');
        DB::statement('ALTER TABLE batches DROP CHECK chk_batches_dates');
        DB::statement('ALTER TABLE product_barcodes DROP CHECK chk_product_barcodes_code_not_blank');
        DB::statement('ALTER TABLE product_prices MODIFY COLUMN effective_from DATE NULL');
    }
};
