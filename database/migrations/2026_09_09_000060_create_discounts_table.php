<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('discounts', function (Blueprint $table) {
            $table->id();
            $table->string('name', 255);
            $table->text('description')->nullable();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('discount_type', 50);
            $table->decimal('discount_value', 12, 2);
            $table->string('applicable_on', 50)->nullable()->default('all');
            $table->decimal('min_purchase_amount', 12, 2)->nullable()->default(0);
            $table->decimal('max_discount_amount', 12, 2)->nullable();
            $table->date('valid_from');
            $table->date('valid_until');
            $table->integer('usage_count')->nullable()->default(0);
            $table->integer('max_usage_count')->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id'], 'idx_discounts_company');
            $table->index(['valid_from', 'valid_until'], 'idx_discounts_validity');
        });

        // CHECK (discount_type IN ('percentage', 'fixed_amount', 'buy_x_get_y', 'bundle'))
        DB::statement("ALTER TABLE discounts ADD CONSTRAINT discounts_discount_type_check CHECK (discount_type IN ('percentage', 'fixed_amount', 'buy_x_get_y', 'bundle'))");
        // CHECK (applicable_on IN ('products', 'categories', 'customers', 'all'))
        DB::statement("ALTER TABLE discounts ADD CONSTRAINT discounts_applicable_on_check CHECK (applicable_on IN ('products', 'categories', 'customers', 'all'))");
        // CHECK (valid_until >= valid_from)
        DB::statement('ALTER TABLE discounts ADD CONSTRAINT discounts_valid_until_check CHECK (valid_until >= valid_from)');
    }

    public function down(): void
    {
        Schema::dropIfExists('discounts');
    }
};
