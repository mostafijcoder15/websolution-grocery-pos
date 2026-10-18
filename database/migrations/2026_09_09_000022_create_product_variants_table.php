<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_variants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('name', 100)->nullable();
            $table->string('sku_suffix', 50)->nullable();
            $table->decimal('cost_price', 15, 4)->nullable();
            $table->decimal('selling_price', 15, 4)->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['product_id'], 'idx_product_variants_product');
        });

        // CHECK constraints (enforced on MySQL 8.0.16+).
        DB::statement('ALTER TABLE product_variants ADD CONSTRAINT product_variants_cost_price_check CHECK (cost_price >= 0)');
        DB::statement('ALTER TABLE product_variants ADD CONSTRAINT product_variants_selling_price_check CHECK (selling_price >= 0)');

        // UNIQUE on (product_id, sku_suffix); MySQL treats NULLs as distinct,
        // so multiple NULL suffixes stay allowed.
        DB::statement('CREATE UNIQUE INDEX uq_product_variants_product_sku_suffix ON product_variants (product_id, sku_suffix)');
    }

    public function down(): void
    {
        Schema::dropIfExists('product_variants');
    }
};
