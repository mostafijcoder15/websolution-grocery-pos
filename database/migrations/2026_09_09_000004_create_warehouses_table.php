<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('warehouses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('name', 255);
            $table->string('code', 100);
            $table->string('type', 20)->nullable()->default('store');
            $table->text('address')->nullable();
            $table->string('phone', 50)->nullable();
            // Deferred FK to users (fk_warehouses_manager) added in 000012 to break warehouses<->users circular dependency.
            // MySQL: unsigned to match users.id (BIGINT UNSIGNED) for the FK in 000012.
            $table->unsignedBigInteger('manager_id')->nullable();
            $table->decimal('capacity', 15, 3)->nullable();
            $table->string('temperature_zone', 50)->nullable()->default('ambient');
            $table->boolean('is_default')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'code']);
            $table->index(['company_id'], 'idx_warehouses_company');
            $table->index(['branch_id'], 'idx_warehouses_branch');
        });

        // Laravel 13 Blueprint has no check() method, so CHECK constraints use raw SQL.
        DB::statement("ALTER TABLE warehouses ADD CONSTRAINT chk_warehouses_type CHECK (type IN ('store', 'cold', 'central'))");
        DB::statement("ALTER TABLE warehouses ADD CONSTRAINT chk_warehouses_temperature_zone CHECK (temperature_zone IN ('ambient', 'refrigerated', 'frozen'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('warehouses');
    }
};
