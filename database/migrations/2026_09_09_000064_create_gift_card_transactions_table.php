<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gift_card_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('gift_card_id')->constrained('gift_cards')->cascadeOnDelete();
            $table->bigInteger('sale_id')->nullable();
            $table->string('type', 20);
            $table->decimal('amount', 12, 2);
            $table->decimal('balance_before', 12, 2)->nullable()->default(0);
            $table->decimal('balance_after', 12, 2)->nullable()->default(0);
            $table->text('reference_note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['gift_card_id'], 'idx_gift_card_tx_gift_card');
            $table->index(['company_id', 'created_at'], 'idx_gift_card_tx_company');
        });

        // CHECK (type IN ('issue', 'redeem', 'topup', 'refund', 'expiry_adjustment'))
        DB::statement("ALTER TABLE gift_card_transactions ADD CONSTRAINT gift_card_transactions_type_check CHECK (type IN ('issue', 'redeem', 'topup', 'refund', 'expiry_adjustment'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('gift_card_transactions');
    }
};
