<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->string('reference_type', 50);
            $table->bigInteger('reference_id')->nullable();
            $table->string('reference_no', 255)->nullable();
            $table->string('movement_type', 10);
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->decimal('balance_after', 15, 3)->nullable()->default(0);
            $table->text('reason')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['product_id'], 'idx_stock_movements_product');
            $table->index(['warehouse_id'], 'idx_stock_movements_warehouse');
            $table->index(['company_id', 'warehouse_id', 'product_id', 'reference_type', 'reference_id', 'created_at'], 'idx_stock_movements_lookup');
            $table->index(['company_id', 'created_at'], 'idx_stock_movements_date');
        });

        // CHECK (source: movement_type VARCHAR(10) NOT NULL CHECK (movement_type IN ('IN', 'OUT', 'ADJUST')))
        DB::statement("ALTER TABLE stock_movements ADD CONSTRAINT chk_stock_movements_movement_type CHECK (movement_type IN ('IN', 'OUT', 'ADJUST'))");
        // CHECK (source: quantity DECIMAL(15,3) NOT NULL CHECK (quantity > 0))
        DB::statement('ALTER TABLE stock_movements ADD CONSTRAINT chk_stock_movements_quantity CHECK (quantity > 0)');
        // CHECK (source: unit_cost DECIMAL(15,4) DEFAULT 0 CHECK (unit_cost >= 0))
        DB::statement('ALTER TABLE stock_movements ADD CONSTRAINT chk_stock_movements_unit_cost CHECK (unit_cost >= 0)');
        // CHECK (source: balance_after DECIMAL(15,3) DEFAULT 0 CHECK (balance_after >= 0))
        DB::statement('ALTER TABLE stock_movements ADD CONSTRAINT chk_stock_movements_balance_after CHECK (balance_after >= 0)');
        // NOTE: section-28 idx_stock_movements_product_date is applied in 2026_09_09_000103.
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};
