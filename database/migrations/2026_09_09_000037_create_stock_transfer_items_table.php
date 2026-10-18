<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_transfer_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('stock_transfer_id')->constrained('stock_transfers')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('received_quantity', 15, 3)->nullable()->default(0);
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->text('note')->nullable();
            $table->index(['stock_transfer_id'], 'idx_stock_transfer_items_transfer');
        });

        // CHECK (source: quantity DECIMAL(15,3) NOT NULL CHECK (quantity > 0))
        DB::statement('ALTER TABLE stock_transfer_items ADD CONSTRAINT chk_stock_transfer_items_quantity CHECK (quantity > 0)');
        // CHECK (source: received_quantity DECIMAL(15,3) DEFAULT 0 CHECK (received_quantity >= 0))
        DB::statement('ALTER TABLE stock_transfer_items ADD CONSTRAINT chk_stock_transfer_items_received_quantity CHECK (received_quantity >= 0)');
        // CHECK (source: unit_cost DECIMAL(15,4) DEFAULT 0 CHECK (unit_cost >= 0))
        DB::statement('ALTER TABLE stock_transfer_items ADD CONSTRAINT chk_stock_transfer_items_unit_cost CHECK (unit_cost >= 0)');
        // CHECK (source: CHECK (received_quantity <= quantity))
        DB::statement('ALTER TABLE stock_transfer_items ADD CONSTRAINT chk_stock_transfer_items_received_lte_quantity CHECK (received_quantity <= quantity)');
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_transfer_items');
    }
};
