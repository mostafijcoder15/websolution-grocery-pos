<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('sales_return_id')->constrained('sales_returns')->cascadeOnDelete();
            $table->foreignId('sale_item_id')->constrained('sale_items')->restrictOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_price', 15, 4)->nullable()->default(0);
            $table->decimal('cost_price', 15, 4)->nullable()->default(0);
            $table->decimal('tax_rate', 15, 4)->nullable()->default(0);
            $table->decimal('line_total', 12, 2)->nullable()->default(0);
            $table->text('reason')->nullable();
            $table->index(['sales_return_id'], 'idx_sales_return_items_return');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_return_items');
    }
};
