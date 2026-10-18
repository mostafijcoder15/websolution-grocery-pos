<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employees', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->string('employee_code', 100);
            $table->string('designation', 255)->nullable();
            $table->string('department', 255)->nullable();
            $table->date('hire_date')->nullable();
            $table->decimal('salary', 12, 2)->nullable();
            $table->json('bank_details')->nullable();
            $table->string('pin_code', 10)->nullable();
            $table->decimal('commission_rate', 5, 2)->nullable()->default(0);
            $table->string('photo', 500)->nullable();
            $table->string('emergency_contact_name', 255)->nullable();
            $table->string('emergency_contact_phone', 50)->nullable();
            $table->string('national_id', 100)->nullable();
            $table->decimal('max_discount_allowed', 5, 2)->nullable()->default(0);
            $table->boolean('max_void_allowed')->nullable()->default(false);
            $table->boolean('can_open_drawer')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'employee_code']);
            $table->index(['company_id'], 'idx_employees_company');
            $table->index(['branch_id'], 'idx_employees_branch');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employees');
    }
};
