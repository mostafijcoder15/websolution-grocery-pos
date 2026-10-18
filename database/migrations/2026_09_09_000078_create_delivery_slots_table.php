<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('delivery_slots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->integer('day_of_week')->nullable();
            $table->time('start_time');
            $table->time('end_time');
            $table->integer('max_orders')->nullable()->default(10);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'is_active'], 'idx_delivery_slots_lookup');
        });

        // CHECK (day_of_week BETWEEN 0 AND 6)
        DB::statement('ALTER TABLE delivery_slots ADD CONSTRAINT delivery_slots_day_of_week_check CHECK (day_of_week BETWEEN 0 AND 6)');
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_slots');
    }
};
