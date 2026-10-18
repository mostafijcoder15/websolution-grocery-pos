<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Coupon redemptions were not linked to the sale that consumed them: the
     * coupon only stored a timestamp and the customer, so a code could not be
     * traced back to its sale. `used_sale_id` closes that gap.
     *
     * `sale_items.discount_id` was also declared as a *signed* bigInteger
     * while `discounts.id` is UNSIGNED — which is why it could never carry a
     * foreign key at all. Aligning the column type lets the redemption trail
     * be constrained like every other reference on that table.
     *
     * Every statement is guarded so a partially-applied run can be retried.
     */
    public function up(): void
    {
        if (! $this->hasColumn('coupons', 'used_sale_id')) {
            DB::statement('ALTER TABLE coupons ADD COLUMN used_sale_id BIGINT UNSIGNED NULL AFTER used_by_customer_id');
        }

        if (! $this->hasIndex('coupons', 'idx_coupons_used_sale')) {
            DB::statement('ALTER TABLE coupons ADD INDEX idx_coupons_used_sale (used_sale_id)');
        }

        if (! $this->hasForeignKey('coupons', 'coupons_used_sale_fk')) {
            DB::statement('ALTER TABLE coupons ADD CONSTRAINT coupons_used_sale_fk FOREIGN KEY (used_sale_id) REFERENCES sales (id) ON DELETE SET NULL');
        }

        if ($this->columnType('sale_items', 'discount_id') !== 'bigint unsigned') {
            DB::statement('ALTER TABLE sale_items MODIFY discount_id BIGINT UNSIGNED NULL');
        }

        if (! $this->hasForeignKey('sale_items', 'sale_items_discount_fk')) {
            DB::statement('ALTER TABLE sale_items ADD CONSTRAINT sale_items_discount_fk FOREIGN KEY (discount_id) REFERENCES discounts (id) ON DELETE SET NULL');
        }
    }

    public function down(): void
    {
        if ($this->hasForeignKey('sale_items', 'sale_items_discount_fk')) {
            DB::statement('ALTER TABLE sale_items DROP FOREIGN KEY sale_items_discount_fk');
        }

        if ($this->columnType('sale_items', 'discount_id') === 'bigint unsigned') {
            DB::statement('ALTER TABLE sale_items MODIFY discount_id BIGINT NULL');
        }

        if ($this->hasForeignKey('coupons', 'coupons_used_sale_fk')) {
            DB::statement('ALTER TABLE coupons DROP FOREIGN KEY coupons_used_sale_fk');
        }

        if ($this->hasIndex('coupons', 'idx_coupons_used_sale')) {
            DB::statement('ALTER TABLE coupons DROP INDEX idx_coupons_used_sale');
        }

        if ($this->hasColumn('coupons', 'used_sale_id')) {
            DB::statement('ALTER TABLE coupons DROP COLUMN used_sale_id');
        }
    }

    private function hasColumn(string $table, string $column): bool
    {
        return DB::selectOne(
            'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
            [$table, $column]
        ) !== null;
    }

    private function columnType(string $table, string $column): ?string
    {
        $result = DB::selectOne(
            'SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
            [$table, $column]
        );

        return $result?->COLUMN_TYPE ?? null;
    }

    private function hasIndex(string $table, string $index): bool
    {
        return DB::selectOne(
            'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
            [$table, $index]
        ) !== null;
    }

    private function hasForeignKey(string $table, string $constraint): bool
    {
        return DB::selectOne(
            'SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = ?',
            [$table, $constraint, 'FOREIGN KEY']
        ) !== null;
    }
};
