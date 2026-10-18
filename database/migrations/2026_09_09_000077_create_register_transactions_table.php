<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('register_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('session_id')->constrained('cash_register_sessions')->cascadeOnDelete();
            $table->string('type', 20);
            $table->bigInteger('reference_id')->nullable();
            $table->decimal('amount', 12, 2);
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'session_id', 'type'], 'idx_register_tx_lookup');
        });

        // CHECK (type IN ('sale_cash', 'cash_in', 'cash_out', 'expense', 'refund', 'cash_drop', 'cash_replenishment'))
        DB::statement("ALTER TABLE register_transactions ADD CONSTRAINT register_transactions_type_check CHECK (type IN ('sale_cash', 'cash_in', 'cash_out', 'expense', 'refund', 'cash_drop', 'cash_replenishment'))");
        // CHECK (amount >= 0)
        DB::statement('ALTER TABLE register_transactions ADD CONSTRAINT register_transactions_amount_check CHECK (amount >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('register_transactions');
    }
};
