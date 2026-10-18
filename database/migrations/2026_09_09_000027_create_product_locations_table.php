<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Source has only created_at (no updated_at) — do NOT add updated_at.
        Schema::create('product_locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('location_id')->constrained('warehouse_locations')->cascadeOnDelete();
            $table->boolean('is_primary')->nullable()->default(false);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->unique(['product_id', 'location_id']);
            $table->index(['product_id'], 'idx_product_locations_product');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_locations');
    }
};
