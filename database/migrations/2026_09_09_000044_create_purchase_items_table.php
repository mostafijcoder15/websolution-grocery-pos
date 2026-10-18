<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('purchase_id')->constrained('purchases')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignId('unit_id')->constrained('units')->restrictOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('received_quantity', 15, 3)->nullable()->default(0);
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->decimal('discount', 12, 2)->nullable()->default(0);
            $table->decimal('tax_rate', 15, 4)->nullable()->default(0);
            $table->decimal('tax_amount', 12, 2)->nullable()->default(0);
            $table->decimal('line_total', 12, 2)->nullable()->default(0);
            $table->date('expiry_date')->nullable();
            $table->date('manufacturing_date')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['purchase_id'], 'idx_purchase_items_purchase');
            $table->index(['product_id'], 'idx_purchase_items_product');
        });

        // CHECK (source: tax_amount DECIMAL(12,2) DEFAULT 0 CHECK (tax_amount >= 0)) — inline
        DB::statement('ALTER TABLE purchase_items ADD CONSTRAINT chk_purchase_items_tax_amount CHECK (tax_amount >= 0)');
        // CHECK (source: line_total DECIMAL(12,2) DEFAULT 0 CHECK (line_total >= 0)) — inline
        DB::statement('ALTER TABLE purchase_items ADD CONSTRAINT chk_purchase_items_line_total CHECK (line_total >= 0)');
        // CHECK (source: CHECK (received_quantity <= quantity))
        DB::statement('ALTER TABLE purchase_items ADD CONSTRAINT chk_purchase_items_received_lte_quantity CHECK (received_quantity <= quantity)');
        // CHECK (source: CHECK (discount >= 0))
        DB::statement('ALTER TABLE purchase_items ADD CONSTRAINT chk_purchase_items_discount CHECK (discount >= 0)');
        // CHECK (source: CHECK (tax_amount >= 0)) — table-level duplicate of inline CHECK in source
        DB::statement('ALTER TABLE purchase_items ADD CONSTRAINT chk_purchase_items_tax_amount_tbl CHECK (tax_amount >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_items');
    }
};
