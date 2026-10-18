<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_register_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('register_id')->constrained('cash_registers')->restrictOnDelete();
            $table->foreignId('opened_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('opened_at')->nullable()->useCurrent();
            $table->decimal('opening_cash', 12, 2)->nullable()->default(0);
            $table->decimal('expected_cash', 12, 2)->nullable()->default(0);
            $table->decimal('actual_cash', 12, 2)->nullable()->default(0);
            $table->decimal('closing_cash', 12, 2)->nullable()->default(0);
            $table->decimal('difference', 12, 2)->nullable()->default(0);
            $table->decimal('total_card_sales', 12, 2)->nullable()->default(0);
            $table->decimal('total_mobile_sales', 12, 2)->nullable()->default(0);
            $table->decimal('total_bank_transfer', 12, 2)->nullable()->default(0);
            $table->decimal('total_credit_sales', 12, 2)->nullable()->default(0);
            $table->decimal('total_gift_card_redeemed', 12, 2)->nullable()->default(0);
            $table->decimal('cash_drop_total', 12, 2)->nullable()->default(0);
            $table->decimal('cash_replenishment', 12, 2)->nullable()->default(0);
            $table->integer('total_sales_count')->nullable()->default(0);
            $table->integer('total_returns_count')->nullable()->default(0);
            $table->decimal('total_returns_amount', 12, 2)->nullable()->default(0);
            $table->string('status', 20)->nullable()->default('open');
            $table->timestamp('closed_at')->nullable();
            $table->foreignId('closed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'register_id', 'status'], 'idx_cash_reg_sessions_lookup');
        });

        // CHECK (opening_cash >= 0)
        DB::statement('ALTER TABLE cash_register_sessions ADD CONSTRAINT cash_register_sessions_opening_cash_check CHECK (opening_cash >= 0)');
        // CHECK (status IN ('open', 'closed'))
        DB::statement("ALTER TABLE cash_register_sessions ADD CONSTRAINT cash_register_sessions_status_check CHECK (status IN ('open', 'closed'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_register_sessions');
    }
};
