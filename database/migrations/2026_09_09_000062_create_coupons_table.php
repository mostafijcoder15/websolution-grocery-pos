<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('coupons', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->foreignId('discount_id')->nullable()->constrained('discounts')->cascadeOnDelete();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->boolean('is_used')->nullable()->default(false);
            $table->timestamp('used_on')->nullable();
            $table->foreignId('used_by_customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['company_id'], 'idx_coupons_company');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('coupons');
    }
};
