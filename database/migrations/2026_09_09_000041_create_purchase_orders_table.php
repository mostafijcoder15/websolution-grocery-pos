<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
            $table->string('po_no', 255);
            $table->date('order_date');
            $table->date('expected_date')->nullable();
            $table->string('status', 20)->nullable()->default('draft');
            $table->decimal('subtotal', 12, 2)->nullable()->default(0);
            $table->decimal('discount', 12, 2)->nullable()->default(0);
            $table->decimal('tax', 12, 2)->nullable()->default(0);
            $table->decimal('total', 12, 2)->nullable()->default(0);
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'branch_id', 'po_no']);
            $table->index(['company_id', 'branch_id', 'supplier_id', 'status'], 'idx_purchase_orders_lookup');
        });

        // CHECK (source: status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'confirmed', 'partially_received', 'received', 'cancelled')))
        DB::statement("ALTER TABLE purchase_orders ADD CONSTRAINT chk_purchase_orders_status CHECK (status IN ('draft', 'sent', 'confirmed', 'partially_received', 'received', 'cancelled'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_orders');
    }
};
