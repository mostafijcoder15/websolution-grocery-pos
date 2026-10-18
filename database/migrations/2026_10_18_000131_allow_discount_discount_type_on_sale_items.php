<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * The discounts module applies campaign rules at the till, so a sale item
     * can now carry a `discount` discount_type pointing at its
     * discount_id. The existing constraint only allowed manual, promotion,
     * coupon and group, so the check is replaced with the extended list.
     */
    public function up(): void
    {
        DB::statement('ALTER TABLE sale_items DROP CONSTRAINT sale_items_discount_type_check');
        DB::statement("ALTER TABLE sale_items ADD CONSTRAINT sale_items_discount_type_check CHECK (discount_type IN ('manual', 'promotion', 'coupon', 'group', 'discount'))");
    }

    public function down(): void
    {
        DB::statement("UPDATE sale_items SET discount_type = 'manual' WHERE discount_type = 'discount'");
        DB::statement('ALTER TABLE sale_items DROP CONSTRAINT sale_items_discount_type_check');
        DB::statement("ALTER TABLE sale_items ADD CONSTRAINT sale_items_discount_type_check CHECK (discount_type IN ('manual', 'promotion', 'coupon', 'group'))");
    }
};
