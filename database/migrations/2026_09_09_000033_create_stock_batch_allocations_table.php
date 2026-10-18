<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_batch_allocations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->string('allocatable_type', 255);
            $table->bigInteger('allocatable_id');
            $table->foreignId('batch_id')->constrained('batches')->restrictOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['allocatable_type', 'allocatable_id', 'batch_id'], 'idx_stock_batch_alloc_lookup');
            $table->index(['batch_id'], 'idx_stock_batch_alloc_batch');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_batch_allocations');
    }
};
