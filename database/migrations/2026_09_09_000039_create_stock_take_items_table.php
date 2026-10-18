<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_take_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('stock_take_id')->constrained('stock_takes')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->decimal('system_quantity', 15, 3)->nullable()->default(0);
            $table->decimal('physical_quantity', 15, 3)->nullable()->default(0);
            $table->decimal('difference', 15, 3)->nullable()->default(0);
            $table->index(['stock_take_id'], 'idx_stock_take_items_take');
        });

        // CHECK (source: physical_quantity DECIMAL(15,3) DEFAULT 0 CHECK (physical_quantity >= 0))
        DB::statement('ALTER TABLE stock_take_items ADD CONSTRAINT chk_stock_take_items_physical_quantity CHECK (physical_quantity >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_take_items');
    }
};
