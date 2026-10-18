<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sale_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('sale_id')->constrained('sales')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignId('unit_id')->constrained('units')->restrictOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('weight', 15, 3)->nullable();
            $table->decimal('tare_weight', 15, 3)->nullable()->default(0);
            $table->decimal('unit_price', 15, 4)->nullable()->default(0);
            $table->decimal('original_unit_price', 15, 4)->nullable();
            $table->decimal('cost_price', 15, 4)->nullable()->default(0);
            $table->decimal('discount', 12, 2)->nullable()->default(0);
            $table->string('discount_type', 20)->nullable();
            $table->bigInteger('discount_id')->nullable();
            $table->decimal('tax_rate', 15, 4)->nullable()->default(0);
            $table->decimal('tax_amount', 12, 2)->nullable()->default(0);
            $table->decimal('line_total', 12, 2)->nullable()->default(0);
            $table->foreignId('promotion_id')->nullable()->constrained('promotions')->nullOnDelete();
            $table->boolean('is_returned')->nullable()->default(false);
            $table->decimal('returned_quantity', 15, 3)->nullable()->default(0);
            $table->text('void_reason')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['sale_id'], 'idx_sale_items_sale');
            $table->index(['product_id'], 'idx_sale_items_product');
            $table->index(['batch_id'], 'idx_sale_items_batch');
            $table->index(['sale_id', 'product_id'], 'idx_sale_items_lookup');
            $table->index(['product_id', 'created_at'], 'idx_sale_items_product_date');
        });

        // CHECK (quantity > 0)
        DB::statement('ALTER TABLE sale_items ADD CONSTRAINT sale_items_quantity_check CHECK (quantity > 0)');
        // CHECK (discount >= 0)
        DB::statement('ALTER TABLE sale_items ADD CONSTRAINT sale_items_discount_check CHECK (discount >= 0)');
        // CHECK (discount_type IN ('manual', 'promotion', 'coupon', 'group'))
        DB::statement("ALTER TABLE sale_items ADD CONSTRAINT sale_items_discount_type_check CHECK (discount_type IN ('manual', 'promotion', 'coupon', 'group'))");
        // CHECK (returned_quantity >= 0)
        DB::statement('ALTER TABLE sale_items ADD CONSTRAINT sale_items_returned_quantity_check CHECK (returned_quantity >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_items');
    }
};
