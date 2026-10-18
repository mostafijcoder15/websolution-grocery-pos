<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 255);
            $table->string('code', 100);
            $table->text('address')->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('tax_registration_number', 100)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->json('opening_hours')->nullable();
            // Deferred FK to users (fk_branches_manager) added in 000012 to break branches<->users circular dependency.
            // MySQL: unsigned to match users.id (BIGINT UNSIGNED) for the FK in 000012.
            $table->unsignedBigInteger('manager_id')->nullable();
            $table->boolean('is_main')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'code']);
            $table->index(['company_id'], 'idx_branches_company');
            $table->index(['company_id', 'is_active'], 'idx_branches_company_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('branches');
    }
};
