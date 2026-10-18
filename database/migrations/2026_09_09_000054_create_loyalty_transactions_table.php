<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loyalty_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->foreignId('program_id')->constrained('loyalty_programs')->restrictOnDelete();
            // Deferred FK to sales (fk_loyalty_tx_sale) added in 000070.
            // MySQL: unsigned to match sales.id (BIGINT UNSIGNED) for the FK in 000070.
            $table->unsignedBigInteger('sale_id')->nullable();
            $table->integer('points')->nullable()->default(0);
            $table->string('type', 20)->nullable()->default('earn');
            $table->integer('balance_after')->nullable()->default(0);
            $table->text('note')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['company_id', 'customer_id', 'program_id'], 'idx_loyalty_tx_lookup');
            $table->index(['customer_id', 'created_at'], 'idx_loyalty_tx_customer_date');
        });

        // CHECK (type IN ('earn', 'redeem', 'expire', 'adjust'))
        DB::statement("ALTER TABLE loyalty_transactions ADD CONSTRAINT loyalty_transactions_type_check CHECK (type IN ('earn', 'redeem', 'expire', 'adjust'))");
        // CHECK (balance_after >= 0)
        DB::statement('ALTER TABLE loyalty_transactions ADD CONSTRAINT loyalty_transactions_balance_after_check CHECK (balance_after >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('loyalty_transactions');
    }
};
