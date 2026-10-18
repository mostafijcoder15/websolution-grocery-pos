<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('register_session_id')->nullable()->constrained('cash_register_sessions')->nullOnDelete();
            $table->string('party_type', 255)->nullable();
            $table->bigInteger('party_id')->nullable();
            $table->string('payment_method', 20)->nullable()->default('cash');
            $table->decimal('amount', 12, 2);
            $table->string('direction', 10)->nullable()->default('in');
            $table->string('currency_code', 3)->nullable()->default('USD');
            $table->decimal('exchange_rate', 15, 6)->nullable()->default(1);
            $table->string('reference_no', 255)->nullable();
            $table->foreignId('paid_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('paid_at')->nullable()->useCurrent();
            $table->string('status', 20)->nullable()->default('completed');
            $table->string('card_last_four', 4)->nullable();
            $table->string('card_type', 20)->nullable();
            $table->string('gateway_transaction_id', 255)->nullable();
            $table->string('wallet_provider', 50)->nullable();
            $table->string('split_group_id', 100)->nullable();
            $table->string('cheque_number', 50)->nullable();
            $table->string('bank_name', 255)->nullable();
            $table->string('received_from', 255)->nullable();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->index(['company_id', 'branch_id', 'party_type', 'party_id', 'payment_method', 'paid_at'], 'idx_payments_lookup');
            $table->index(['register_session_id'], 'idx_payments_session');
            $table->index(['company_id', 'status', 'paid_at'], 'idx_payments_status');
        });

        // CHECK (payment_method IN ('cash', 'card', 'mobile', 'bank', 'gift_card', 'store_credit', 'other'))
        DB::statement("ALTER TABLE payments ADD CONSTRAINT payments_payment_method_check CHECK (payment_method IN ('cash', 'card', 'mobile', 'bank', 'gift_card', 'store_credit', 'other'))");
        // CHECK (amount >= 0)
        DB::statement('ALTER TABLE payments ADD CONSTRAINT payments_amount_check CHECK (amount >= 0)');
        // CHECK (direction IN ('in', 'out'))
        DB::statement("ALTER TABLE payments ADD CONSTRAINT payments_direction_check CHECK (direction IN ('in', 'out'))");
        // CHECK (status IN ('pending', 'completed', 'failed', 'refunded', 'cancelled'))
        DB::statement("ALTER TABLE payments ADD CONSTRAINT payments_status_check CHECK (status IN ('pending', 'completed', 'failed', 'refunded', 'cancelled'))");
        // BTREE index on payments(split_group_id) for split-group lookup.
        DB::statement('CREATE INDEX idx_payments_split ON payments (split_group_id)');
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
