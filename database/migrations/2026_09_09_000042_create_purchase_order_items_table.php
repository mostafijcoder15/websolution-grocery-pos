<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('purchase_order_id')->constrained('purchase_orders')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('received_quantity', 15, 3)->nullable()->default(0);
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->decimal('line_total', 12, 2)->nullable()->default(0);
            $table->text('note')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['purchase_order_id'], 'idx_purchase_order_items_order');
        });

        // CHECK (source: quantity DECIMAL(15,3) NOT NULL CHECK (quantity > 0))
        DB::statement('ALTER TABLE purchase_order_items ADD CONSTRAINT chk_purchase_order_items_quantity CHECK (quantity > 0)');
        // CHECK (source: received_quantity DECIMAL(15,3) DEFAULT 0 CHECK (received_quantity >= 0))
        DB::statement('ALTER TABLE purchase_order_items ADD CONSTRAINT chk_purchase_order_items_received_quantity CHECK (received_quantity >= 0)');
        // CHECK (source: unit_cost DECIMAL(15,4) DEFAULT 0 CHECK (unit_cost >= 0))
        DB::statement('ALTER TABLE purchase_order_items ADD CONSTRAINT chk_purchase_order_items_unit_cost CHECK (unit_cost >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_order_items');
    }
};
