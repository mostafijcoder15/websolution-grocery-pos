<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('register_session_id')->nullable()->constrained('cash_register_sessions')->nullOnDelete();
            $table->foreignId('category_id')->constrained('expense_categories')->restrictOnDelete();
            $table->string('payment_method', 50)->nullable();
            $table->decimal('amount', 12, 2)->nullable()->default(0);
            $table->date('expense_date');
            $table->string('reference', 255)->nullable();
            $table->string('receipt_image', 500)->nullable();
            $table->boolean('recurring')->nullable()->default(false);
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 20)->nullable()->default('approved');
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();

            $table->index(['company_id', 'branch_id', 'category_id', 'expense_date'], 'idx_expenses_lookup');
        });

        // Source: CHECK (amount >= 0)
        DB::statement(<<<'SQL'
            ALTER TABLE expenses ADD CONSTRAINT chk_expenses_amount CHECK (amount >= 0)
        SQL);
        // Source: CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected'))
        DB::statement(<<<'SQL'
            ALTER TABLE expenses ADD CONSTRAINT chk_expenses_status CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropIndex('idx_expenses_lookup');
        });
        Schema::dropIfExists('expenses');
    }
};
