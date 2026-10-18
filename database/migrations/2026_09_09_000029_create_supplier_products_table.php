<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->string('supplier_product_code', 255)->nullable();
            $table->string('supplier_product_name', 255)->nullable();
            $table->decimal('pack_size', 15, 3)->nullable();
            $table->foreignId('pack_unit_id')->nullable()->constrained('units')->nullOnDelete();
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->integer('lead_time_days')->nullable();
            $table->decimal('min_order_qty', 15, 3)->nullable();
            $table->boolean('is_preferred')->nullable()->default(false);
            $table->date('last_supplied_at')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['supplier_id', 'product_id']);
            $table->index(['supplier_id'], 'idx_supplier_products_supplier');
            $table->index(['product_id'], 'idx_supplier_products_product');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_products');
    }
};
