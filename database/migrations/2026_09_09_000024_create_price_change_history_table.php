<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Source has only created_at (no updated_at) — do NOT add updated_at.
        Schema::create('price_change_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->string('price_type', 20);
            $table->decimal('old_price', 15, 4);
            $table->decimal('new_price', 15, 4);
            $table->text('change_reason')->nullable();
            $table->date('effective_date')->nullable();
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['product_id'], 'idx_price_history_product');
            $table->index(['company_id', 'created_at'], 'idx_price_history_company');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('price_change_history');
    }
};
