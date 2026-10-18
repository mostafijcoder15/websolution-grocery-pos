<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('store_credits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->string('code', 100)->unique();
            $table->decimal('initial_amount', 12, 2);
            $table->decimal('current_amount', 12, 2);
            $table->string('status', 20)->nullable()->default('active');
            $table->text('reason')->nullable();
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('issued_at')->nullable()->useCurrent();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id'], 'idx_store_credits_company');
            $table->index(['customer_id'], 'idx_store_credits_customer');
        });

        // CHECK (initial_amount >= 0)
        DB::statement('ALTER TABLE store_credits ADD CONSTRAINT store_credits_initial_amount_check CHECK (initial_amount >= 0)');
        // CHECK (current_amount >= 0)
        DB::statement('ALTER TABLE store_credits ADD CONSTRAINT store_credits_current_amount_check CHECK (current_amount >= 0)');
        // CHECK (status IN ('active', 'used', 'expired'))
        DB::statement("ALTER TABLE store_credits ADD CONSTRAINT store_credits_status_check CHECK (status IN ('active', 'used', 'expired'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('store_credits');
    }
};
