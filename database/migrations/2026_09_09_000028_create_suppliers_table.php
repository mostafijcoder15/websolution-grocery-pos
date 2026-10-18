<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('name', 255);
            $table->string('contact_name', 255)->nullable();
            $table->string('email', 255)->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('tax_id', 100)->nullable();
            $table->json('address')->nullable();
            $table->decimal('opening_balance', 12, 2)->nullable()->default(0);
            $table->date('opening_balance_date')->nullable();
            $table->decimal('current_balance', 12, 2)->nullable()->default(0);
            $table->decimal('credit_limit', 12, 2)->nullable();
            $table->integer('payment_terms_days')->nullable()->default(0);
            $table->integer('lead_time_days')->nullable()->default(0);
            $table->decimal('minimum_order_amount', 12, 2)->nullable();
            $table->decimal('quality_rating', 3, 2)->nullable();
            $table->decimal('on_time_delivery_rate', 5, 2)->nullable();
            $table->string('bank_name', 255)->nullable();
            $table->string('bank_account_number', 100)->nullable();
            $table->string('bank_routing_number', 100)->nullable();
            $table->string('payment_method_preference', 50)->nullable();
            $table->string('website', 500)->nullable();
            $table->text('notes')->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->index(['company_id'], 'idx_suppliers_company');
            $table->index(['company_id', 'is_active'], 'idx_suppliers_company_active');
        });

        // BTREE index on suppliers(name) for name search.
        DB::statement('CREATE INDEX idx_suppliers_name_trgm ON suppliers (name)');
    }

    public function down(): void
    {
        Schema::dropIfExists('suppliers');
    }
};
