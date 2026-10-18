<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->foreignId('group_id')->nullable()->constrained('customer_groups')->nullOnDelete();
            $table->string('name', 255);
            $table->string('phone', 50)->nullable();
            $table->string('email', 255)->nullable();
            $table->json('address')->nullable();
            $table->integer('loyalty_points')->nullable()->default(0);
            $table->decimal('credit_limit', 12, 2)->nullable();
            $table->decimal('current_balance', 12, 2)->nullable()->default(0);
            $table->decimal('total_spent', 15, 2)->nullable()->default(0);
            $table->integer('total_visits')->nullable()->default(0);
            $table->timestamp('last_visit_at')->nullable();
            $table->decimal('opening_balance', 12, 2)->nullable()->default(0);
            $table->date('opening_balance_date')->nullable();
            $table->date('date_of_birth')->nullable();
            $table->string('gender', 20)->nullable();
            $table->string('tax_number', 100)->nullable();
            $table->string('vip_tier', 20)->nullable()->default('standard');
            $table->foreignId('preferred_branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('preferred_payment_method', 50)->nullable();
            $table->integer('credit_terms_days')->nullable()->default(0);
            $table->string('referral_code', 50)->nullable()->unique();
            $table->foreignId('referred_by_customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->index(['company_id'], 'idx_customers_company');
            $table->index(['company_id', 'phone'], 'idx_customers_phone');
            $table->index(['company_id', 'vip_tier'], 'idx_customers_vip');
            $table->index(['company_id', 'last_visit_at'], 'idx_customers_last_visit');
        });

        // CHECK (loyalty_points >= 0)
        DB::statement('ALTER TABLE customers ADD CONSTRAINT customers_loyalty_points_check CHECK (loyalty_points >= 0)');
        // CHECK (vip_tier IN ('standard', 'silver', 'gold', 'platinum'))
        DB::statement("ALTER TABLE customers ADD CONSTRAINT customers_vip_tier_check CHECK (vip_tier IN ('standard', 'silver', 'gold', 'platinum'))");
        // BTREE index on customers(name) for name search.
        DB::statement('CREATE INDEX idx_customers_name_trgm ON customers (name)');
    }

    public function down(): void
    {
        Schema::dropIfExists('customers');
    }
};
