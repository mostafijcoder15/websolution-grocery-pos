<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kitchen_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('sale_id')->constrained('sales')->cascadeOnDelete();
            $table->string('order_ticket_no', 100);
            $table->string('station', 50);
            $table->string('status', 20)->nullable()->default('pending');
            $table->string('priority', 20)->nullable()->default('normal');
            $table->timestamp('estimated_ready_at')->nullable();
            $table->timestamp('actual_ready_at')->nullable();
            $table->text('special_instructions')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'station', 'status'], 'idx_kitchen_orders_lookup');
        });

        // CHECK (station IN ('deli', 'bakery', 'butcher', 'hot_food', 'juice_bar', 'custom'))
        DB::statement("ALTER TABLE kitchen_orders ADD CONSTRAINT kitchen_orders_station_check CHECK (station IN ('deli', 'bakery', 'butcher', 'hot_food', 'juice_bar', 'custom'))");
        // CHECK (status IN ('pending', 'preparing', 'ready', 'picked_up', 'cancelled'))
        DB::statement("ALTER TABLE kitchen_orders ADD CONSTRAINT kitchen_orders_status_check CHECK (status IN ('pending', 'preparing', 'ready', 'picked_up', 'cancelled'))");
        // CHECK (priority IN ('normal', 'rush', 'vip'))
        DB::statement("ALTER TABLE kitchen_orders ADD CONSTRAINT kitchen_orders_priority_check CHECK (priority IN ('normal', 'rush', 'vip'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('kitchen_orders');
    }
};
