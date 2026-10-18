<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kitchen_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('kitchen_order_id')->constrained('kitchen_orders')->cascadeOnDelete();
            $table->foreignId('sale_item_id')->constrained('sale_items')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->text('cooking_notes')->nullable();
            $table->string('status', 20)->nullable()->default('pending');
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['kitchen_order_id'], 'idx_kitchen_order_items_order');
        });

        // CHECK (status IN ('pending', 'preparing', 'ready'))
        DB::statement("ALTER TABLE kitchen_order_items ADD CONSTRAINT kitchen_order_items_status_check CHECK (status IN ('pending', 'preparing', 'ready'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('kitchen_order_items');
    }
};
