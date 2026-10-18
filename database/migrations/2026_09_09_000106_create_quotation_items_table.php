<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quotation_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('quotation_id')->constrained('quotations')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignId('unit_id')->constrained('units')->restrictOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_price', 12, 2)->nullable()->default(0);
            $table->decimal('discount', 12, 2)->nullable()->default(0);
            $table->string('discount_type', 20)->nullable();
            $table->decimal('tax_rate', 8, 4)->nullable()->default(0);
            $table->decimal('tax_amount', 12, 2)->nullable()->default(0);
            $table->decimal('line_total', 12, 2)->nullable()->default(0);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['quotation_id'], 'idx_quotation_items_quotation');
            $table->index(['product_id'], 'idx_quotation_items_product');
            $table->index(['quotation_id', 'product_id'], 'idx_quotation_items_lookup');
        });

        // Company isolation is enforced at the application layer (see 000102).
    }

    public function down(): void
    {
        Schema::dropIfExists('quotation_items');
    }
};
