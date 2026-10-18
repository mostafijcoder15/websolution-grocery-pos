<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('unit_conversions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('from_unit_id')->constrained('units')->restrictOnDelete();
            $table->foreignId('to_unit_id')->constrained('units')->restrictOnDelete();
            $table->decimal('factor', 15, 4);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'product_id', 'from_unit_id', 'to_unit_id'], 'uq_unit_conversions_prod_units');
            $table->index(['product_id'], 'idx_unit_conversions_product');
        });

        // CHECK constraints (enforced on MySQL 8.0.16+).
        DB::statement('ALTER TABLE unit_conversions ADD CONSTRAINT unit_conversions_factor_check CHECK (factor > 0)');
        DB::statement('ALTER TABLE unit_conversions ADD CONSTRAINT unit_conversions_from_to_check CHECK (from_unit_id <> to_unit_id)');
    }

    public function down(): void
    {
        Schema::dropIfExists('unit_conversions');
    }
};
