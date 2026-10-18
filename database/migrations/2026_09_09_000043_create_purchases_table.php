<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
            $table->foreignId('purchase_order_id')->nullable()->constrained('purchase_orders')->nullOnDelete();
            $table->string('purchase_no', 255);
            $table->string('reference_no', 255)->nullable();
            $table->date('purchase_date');
            $table->date('received_date')->nullable();
            $table->string('currency_code', 3)->nullable()->default('USD');
            $table->decimal('currency_rate', 15, 6)->nullable()->default(1);
            $table->decimal('subtotal', 12, 2)->nullable()->default(0);
            $table->decimal('discount', 12, 2)->nullable()->default(0);
            $table->decimal('tax', 12, 2)->nullable()->default(0);
            $table->decimal('shipping_cost', 12, 2)->nullable()->default(0);
            $table->decimal('other_charges', 12, 2)->nullable()->default(0);
            $table->decimal('total', 12, 2)->nullable()->default(0);
            $table->decimal('paid_amount', 12, 2)->nullable()->default(0);
            $table->decimal('due_amount', 12, 2)->nullable()->default(0);
            $table->date('due_date')->nullable();
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'branch_id', 'purchase_no']);
            $table->index(['company_id', 'branch_id', 'supplier_id', 'purchase_date'], 'idx_purchases_lookup');
        });

        // CHECK (source: CHECK (due_amount >= 0))
        DB::statement('ALTER TABLE purchases ADD CONSTRAINT chk_purchases_due_amount CHECK (due_amount >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('purchases');
    }
};
