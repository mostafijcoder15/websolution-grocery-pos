<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('discount_applicables', function (Blueprint $table) {
            $table->id();
            $table->foreignId('discount_id')->constrained('discounts')->cascadeOnDelete();
            $table->bigInteger('applicable_id');
            $table->string('applicable_type', 50);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->unique(['discount_id', 'applicable_id', 'applicable_type'], 'uq_discount_applicables_unique');
            $table->index(['discount_id'], 'idx_discount_applicables_discount');
        });

        // CHECK (applicable_type IN ('product', 'category', 'customer'))
        DB::statement("ALTER TABLE discount_applicables ADD CONSTRAINT discount_applicables_applicable_type_check CHECK (applicable_type IN ('product', 'category', 'customer'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('discount_applicables');
    }
};
