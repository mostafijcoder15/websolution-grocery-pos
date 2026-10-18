<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('register_session_id')->constrained('cash_register_sessions')->restrictOnDelete();
            $table->foreignId('cashier_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('sale_no', 255);
            $table->date('sale_date');
            $table->string('currency_code', 3)->nullable()->default('USD');
            $table->decimal('currency_rate', 15, 6)->nullable()->default(1);
            $table->string('status', 20)->nullable()->default('completed');
            $table->string('payment_status', 20)->nullable()->default('paid');
            $table->decimal('subtotal', 12, 2)->nullable()->default(0);
            $table->decimal('total_discount', 12, 2)->nullable()->default(0);
            $table->decimal('total_tax', 12, 2)->nullable()->default(0);
            $table->decimal('total', 12, 2)->nullable()->default(0);
            $table->decimal('paid_amount', 12, 2)->nullable()->default(0);
            $table->decimal('due_amount', 12, 2)->nullable()->default(0);
            $table->decimal('change_amount', 12, 2)->nullable()->default(0);
            $table->integer('total_items_count')->nullable()->default(0);
            $table->decimal('total_weight', 15, 3)->nullable()->default(0);
            $table->timestamp('held_at')->nullable();
            $table->foreignId('held_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('hold_reason')->nullable();
            $table->string('channel', 20)->nullable()->default('pos');
            $table->foreignId('original_sale_id')->nullable()->constrained('sales')->nullOnDelete();
            $table->timestamp('return_allowed_until')->nullable();
            $table->string('device_id', 100)->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'branch_id', 'sale_no']);
            $table->index(['company_id', 'branch_id', 'sale_no', 'sale_date', 'customer_id', 'cashier_id', 'status'], 'idx_sales_lookup');
            $table->index(['company_id', 'branch_id', 'sale_date'], 'idx_sales_company_branch_date');
            $table->index(['sale_date'], 'idx_sales_date');
            $table->index(['company_id', 'status'], 'idx_sales_status');
            $table->index(['customer_id'], 'idx_sales_customer');
            $table->index(['cashier_id'], 'idx_sales_cashier');
        });

        // CHECK (status IN ('completed', 'hold', 'cancelled', 'returned'))
        DB::statement("ALTER TABLE sales ADD CONSTRAINT sales_status_check CHECK (status IN ('completed', 'hold', 'cancelled', 'returned'))");
        // CHECK (payment_status IN ('paid', 'partial', 'unpaid', 'overpaid'))
        DB::statement("ALTER TABLE sales ADD CONSTRAINT sales_payment_status_check CHECK (payment_status IN ('paid', 'partial', 'unpaid', 'overpaid'))");
        // CHECK (channel IN ('pos', 'online', 'phone', 'delivery'))
        DB::statement("ALTER TABLE sales ADD CONSTRAINT sales_channel_check CHECK (channel IN ('pos', 'online', 'phone', 'delivery'))");
        // CHECK (due_amount >= 0)
        DB::statement('ALTER TABLE sales ADD CONSTRAINT sales_due_amount_check CHECK (due_amount >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('sales');
    }
};
