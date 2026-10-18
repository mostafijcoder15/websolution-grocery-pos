<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('units', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->string('name', 255);
            $table->string('short_code', 50)->nullable();
            $table->string('base_type', 20)->nullable()->default('discrete');
            $table->integer('decimal_places')->nullable()->default(0);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'short_code']);
            $table->index(['company_id'], 'idx_units_company');
        });

        // CHECK constraint (enforced on MySQL 8.0.16+).
        DB::statement("ALTER TABLE units ADD CONSTRAINT units_base_type_check CHECK (base_type IN ('discrete', 'weight', 'volume'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('units');
    }
};
