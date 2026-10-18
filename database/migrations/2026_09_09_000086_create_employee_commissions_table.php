<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_commissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('sale_id')->nullable()->constrained('sales')->nullOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('commission_type', 20)->nullable()->default('percentage');
            $table->decimal('sale_amount', 12, 2)->nullable()->default(0);
            $table->decimal('commission_rate', 5, 2)->nullable()->default(0);
            $table->decimal('commission_amount', 12, 2)->nullable()->default(0);
            $table->string('status', 20)->nullable()->default('pending');
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();

            $table->index(['company_id', 'branch_id', 'employee_id', 'status'], 'idx_employee_commissions_lookup');
            $table->index(['period_start', 'period_end'], 'idx_employee_commissions_period');
        });

        // Source: CHECK (commission_type IN ('percentage', 'fixed'))
        DB::statement(<<<'SQL'
            ALTER TABLE employee_commissions ADD CONSTRAINT chk_employee_commissions_type CHECK (commission_type IN ('percentage', 'fixed'))
        SQL);
        // Source: CHECK (status IN ('pending', 'approved', 'paid'))
        DB::statement(<<<'SQL'
            ALTER TABLE employee_commissions ADD CONSTRAINT chk_employee_commissions_status CHECK (status IN ('pending', 'approved', 'paid'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('employee_commissions', function (Blueprint $table) {
            $table->dropIndex('idx_employee_commissions_lookup');
            $table->dropIndex('idx_employee_commissions_period');
        });
        Schema::dropIfExists('employee_commissions');
    }
};
