<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('taxes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->string('name', 255);
            $table->string('code', 50)->nullable();
            $table->decimal('rate', 15, 4)->nullable()->default(0);
            $table->string('type', 20)->nullable()->default('percentage');
            $table->boolean('is_compound')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id'], 'idx_taxes_company');
        });

        // CHECK constraint (enforced on MySQL 8.0.16+).
        DB::statement("ALTER TABLE taxes ADD CONSTRAINT taxes_type_check CHECK (type IN ('percentage', 'fixed'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('taxes');
    }
};
