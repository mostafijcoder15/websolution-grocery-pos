<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // NOTE: source lines 380-381 carry two extra CHECKs
        // (effective_to >= effective_from, effective_from IS NOT NULL) plus a
        // Section-28 extras (effective_from NOT NULL + branch_scope check) are applied in 2026_09_09_000103.
        // Only the base table is built here.
        Schema::create('product_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('price_type', 20)->nullable()->default('retail');
            $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->date('effective_from')->nullable();
            $table->date('effective_to')->nullable();
            $table->decimal('price', 15, 4)->nullable()->default(0);
            $table->string('status', 20)->nullable()->default('approved');
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['product_id'], 'idx_product_prices_product');
            $table->index(['product_id', 'price_type', 'branch_id'], 'idx_product_prices_lookup');
        });

        // CHECK constraints (enforced on MySQL 8.0.16+).
        DB::statement("ALTER TABLE product_prices ADD CONSTRAINT product_prices_price_type_check CHECK (price_type IN ('retail', 'wholesale', 'branch'))");
        DB::statement('ALTER TABLE product_prices ADD CONSTRAINT product_prices_price_check CHECK (price >= 0)');
        DB::statement("ALTER TABLE product_prices ADD CONSTRAINT product_prices_status_check CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('product_prices');
    }
};
