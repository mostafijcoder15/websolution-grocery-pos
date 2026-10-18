<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pre_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
            $table->string('pre_order_no', 255);
            $table->date('scheduled_date');
            $table->date('requested_delivery_date')->nullable();
            $table->string('status', 20)->nullable()->default('pending');
            $table->decimal('subtotal', 12, 2)->nullable()->default(0);
            $table->decimal('total_discount', 12, 2)->nullable()->default(0);
            $table->decimal('total_tax', 12, 2)->nullable()->default(0);
            $table->decimal('total', 12, 2)->nullable()->default(0);
            $table->decimal('paid_amount', 12, 2)->nullable()->default(0);
            $table->decimal('due_amount', 12, 2)->nullable()->default(0);
            $table->decimal('deposit_amount', 12, 2)->nullable()->default(0);
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'branch_id', 'pre_order_no']);
            $table->index(['company_id', 'branch_id', 'customer_id', 'status'], 'idx_pre_orders_lookup');
            $table->index(['company_id', 'scheduled_date'], 'idx_pre_orders_date');
        });

        // CHECK (status IN ('pending', 'confirmed', 'partially_fulfilled', 'fulfilled', 'cancelled'))
        DB::statement("ALTER TABLE pre_orders ADD CONSTRAINT pre_orders_status_check CHECK (status IN ('pending', 'confirmed', 'partially_fulfilled', 'fulfilled', 'cancelled'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('pre_orders');
    }
};
