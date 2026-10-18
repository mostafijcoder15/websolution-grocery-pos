<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_levels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->decimal('quantity', 15, 3)->nullable()->default(0);
            $table->decimal('reserved_quantity', 15, 3)->nullable()->default(0);
            $table->decimal('avg_cost', 15, 4)->nullable()->default(0);
            $table->timestamp('last_counted_at')->nullable();
            $table->timestamp('last_sold_at')->nullable();
            $table->timestamp('last_received_at')->nullable();
            $table->boolean('reorder_suggested')->nullable()->default(false);
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['product_id'], 'idx_stock_levels_product');
            $table->index(['warehouse_id', 'product_id'], 'idx_stock_levels_warehouse_product');
            $table->index(['company_id', 'warehouse_id', 'product_id'], 'idx_stock_levels_company');
            // Virtual generated columns keep the stock identity unique even when
            // variant_id / batch_id are NULL (COALESCE to 0; MySQL UNIQUE permits
            // multiple NULLs, so the raw nullable columns cannot be used).
            $table->unsignedBigInteger('variant_key')->virtualAs('COALESCE(variant_id, 0)');
            $table->unsignedBigInteger('batch_key')->virtualAs('COALESCE(batch_id, 0)');
            $table->unique(['company_id', 'warehouse_id', 'product_id', 'variant_key', 'batch_key'], 'uq_stock_levels_identity');
        });

        // CHECK (source: quantity DECIMAL(15,3) DEFAULT 0 CHECK (quantity >= 0))
        DB::statement('ALTER TABLE stock_levels ADD CONSTRAINT chk_stock_levels_quantity CHECK (quantity >= 0)');
        // CHECK (source: reserved_quantity DECIMAL(15,3) DEFAULT 0 CHECK (reserved_quantity >= 0))
        DB::statement('ALTER TABLE stock_levels ADD CONSTRAINT chk_stock_levels_reserved_quantity CHECK (reserved_quantity >= 0)');
        // CHECK (source: CHECK (reserved_quantity <= quantity))
        DB::statement('ALTER TABLE stock_levels ADD CONSTRAINT chk_stock_levels_reserved_lte_quantity CHECK (reserved_quantity <= quantity)');
        // NOTE: section-28 avg_cost check is applied in 2026_09_09_000103.
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_levels');
    }
};
