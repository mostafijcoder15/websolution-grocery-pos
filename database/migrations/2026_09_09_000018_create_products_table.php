<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->foreignId('category_id')->constrained()->restrictOnDelete();
            $table->foreignId('brand_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('manufacturer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('parent_product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('code', 255);
            $table->string('sku', 100)->nullable();
            $table->string('name', 255);
            $table->string('slug', 255)->nullable();
            $table->foreignId('unit_id')->constrained()->restrictOnDelete();
            $table->foreignId('purchase_unit_id')->nullable()->constrained('units')->nullOnDelete();
            $table->foreignId('tax_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('cost_price', 15, 4)->nullable()->default(0);
            $table->decimal('price', 15, 4)->nullable()->default(0);
            $table->decimal('wholesale_price', 15, 4)->nullable()->default(0);
            $table->decimal('discount_price', 15, 4)->nullable();
            $table->decimal('min_stock', 15, 3)->nullable()->default(0);
            $table->decimal('reorder_level', 15, 3)->nullable()->default(0);
            $table->boolean('track_batch')->nullable()->default(false);
            $table->boolean('has_expiry')->nullable()->default(false);
            $table->boolean('is_weighable')->nullable()->default(false);
            $table->decimal('tare_weight', 10, 3)->nullable()->default(0);
            $table->integer('shelf_life_days')->nullable();
            $table->decimal('min_selling_quantity', 15, 3)->nullable()->default(1);
            $table->decimal('max_discount_percent', 5, 2)->nullable();
            $table->decimal('weight', 15, 3)->nullable();
            $table->string('image', 500)->nullable();
            $table->json('gallery')->nullable();
            $table->text('description')->nullable();
            $table->string('barcode_format', 20)->nullable();
            $table->boolean('is_serialized')->nullable()->default(false);
            $table->boolean('tax_inclusive')->nullable()->default(false);
            $table->boolean('print_barcode_on_label')->nullable()->default(false);
            $table->integer('min_age_required')->nullable();
            $table->string('restricted_sale_hours', 50)->nullable();
            $table->decimal('storage_temp_min', 5, 1)->nullable();
            $table->decimal('storage_temp_max', 5, 1)->nullable();
            $table->string('origin_country', 100)->nullable();
            $table->boolean('organic_certified')->nullable()->default(false);
            $table->boolean('halal_certified')->nullable()->default(false);
            $table->json('contains_allergens')->nullable();
            $table->json('nutrition_info')->nullable();
            $table->boolean('seasonal')->nullable()->default(false);
            $table->date('season_start')->nullable();
            $table->date('season_end')->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->boolean('featured')->nullable()->default(false);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'code']);
            $table->index(['company_id'], 'idx_products_company');
            $table->index(['category_id'], 'idx_products_category');
            $table->index(['brand_id'], 'idx_products_brand');
            $table->index(['unit_id'], 'idx_products_unit');
            $table->index(['company_id', 'slug'], 'idx_products_slug');
            $table->index(['company_id', 'category_id', 'brand_id', 'is_active', 'code', 'name'], 'idx_products_lookup');
        });

        // CHECK constraints (enforced on MySQL 8.0.16+).
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_cost_price_check CHECK (cost_price >= 0)');
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_price_check CHECK (price >= 0)');
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_wholesale_price_check CHECK (wholesale_price >= 0)');
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_min_stock_check CHECK (min_stock >= 0)');
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_reorder_level_check CHECK (reorder_level >= 0)');

        // BTREE indexes on products(name) and products(code) for search (same names).
        DB::statement('CREATE INDEX idx_products_name_trgm ON products (name)');
        DB::statement('CREATE INDEX idx_products_code_trgm ON products (code)');

        // Composite BTREE index for active-product lookup.
        DB::statement('CREATE INDEX idx_products_active ON products (company_id, is_active)');
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
