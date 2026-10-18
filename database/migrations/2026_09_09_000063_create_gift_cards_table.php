<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gift_cards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('card_number', 100)->unique();
            $table->string('pin_hash', 255);
            $table->decimal('initial_value', 12, 2);
            $table->decimal('current_balance', 12, 2);
            $table->foreignId('issued_to_customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('issued_by_user_id')->constrained('users')->restrictOnDelete();
            $table->string('status', 20)->nullable()->default('active');
            $table->timestamp('issued_at')->nullable()->useCurrent();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('redeemed_at')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id'], 'idx_gift_cards_company');
            $table->index(['card_number'], 'idx_gift_cards_number');
            $table->index(['issued_to_customer_id'], 'idx_gift_cards_customer');
        });

        // CHECK (initial_value >= 0)
        DB::statement('ALTER TABLE gift_cards ADD CONSTRAINT gift_cards_initial_value_check CHECK (initial_value >= 0)');
        // CHECK (current_balance >= 0)
        DB::statement('ALTER TABLE gift_cards ADD CONSTRAINT gift_cards_current_balance_check CHECK (current_balance >= 0)');
        // CHECK (status IN ('active', 'used', 'expired', 'blocked'))
        DB::statement("ALTER TABLE gift_cards ADD CONSTRAINT gift_cards_status_check CHECK (status IN ('active', 'used', 'expired', 'blocked'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('gift_cards');
    }
};
