<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('store_credit_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('store_credit_id')->constrained('store_credits')->cascadeOnDelete();
            $table->bigInteger('sale_id')->nullable();
            $table->string('type', 20);
            $table->decimal('amount', 12, 2);
            $table->decimal('balance_before', 12, 2)->nullable()->default(0);
            $table->decimal('balance_after', 12, 2)->nullable()->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['store_credit_id'], 'idx_store_credit_tx_store_credit');
        });

        // CHECK (type IN ('issue', 'redeem', 'expire'))
        DB::statement("ALTER TABLE store_credit_transactions ADD CONSTRAINT store_credit_transactions_type_check CHECK (type IN ('issue', 'redeem', 'expire'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('store_credit_transactions');
    }
};
