<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales_returns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('sale_id')->nullable()->constrained('sales')->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('store_credit_id')->nullable()->constrained('store_credits')->nullOnDelete();
            $table->bigInteger('return_reason_id')->nullable();
            $table->string('return_no', 255);
            $table->date('return_date');
            $table->text('reason')->nullable();
            $table->boolean('id_verified')->nullable()->default(false);
            $table->decimal('subtotal', 12, 2)->nullable()->default(0);
            $table->decimal('tax', 12, 2)->nullable()->default(0);
            $table->decimal('total', 12, 2)->nullable()->default(0);
            $table->decimal('refund_amount', 12, 2)->nullable()->default(0);
            $table->string('refund_method', 20)->nullable()->default('original');
            $table->string('status', 20)->nullable()->default('completed');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'branch_id', 'return_no']);
            $table->index(['company_id', 'branch_id', 'sale_id', 'customer_id'], 'idx_sales_returns_lookup');
        });

        // CHECK (refund_method IN ('original', 'cash', 'store_credit', 'gift_card'))
        DB::statement("ALTER TABLE sales_returns ADD CONSTRAINT sales_returns_refund_method_check CHECK (refund_method IN ('original', 'cash', 'store_credit', 'gift_card'))");
        // CHECK (status IN ('draft', 'completed', 'cancelled'))
        DB::statement("ALTER TABLE sales_returns ADD CONSTRAINT sales_returns_status_check CHECK (status IN ('draft', 'completed', 'cancelled'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_returns');
    }
};
