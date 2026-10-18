<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_registers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->string('name', 255);
            $table->string('code', 100);
            $table->string('location', 255)->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['branch_id', 'code']);
            $table->index(['company_id', 'branch_id'], 'idx_cash_registers_company');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_registers');
    }
};
