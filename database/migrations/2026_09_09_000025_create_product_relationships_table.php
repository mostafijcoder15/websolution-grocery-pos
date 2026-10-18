<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Source has only created_at (no updated_at) — do NOT add updated_at.
        Schema::create('product_relationships', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('related_product_id')->constrained('products')->cascadeOnDelete();
            $table->string('relationship_type', 20);
            $table->integer('priority')->nullable()->default(0);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->unique(['product_id', 'related_product_id', 'relationship_type'], 'uq_product_relationships_unique');
            $table->index(['product_id'], 'idx_product_rel_product');
            $table->index(['related_product_id'], 'idx_product_rel_related');
        });

        // CHECK constraint (enforced on MySQL 8.0.16+).
        DB::statement("ALTER TABLE product_relationships ADD CONSTRAINT product_relationships_type_check CHECK (relationship_type IN ('cross_sell', 'upsell', 'frequently_bought', 'substitute', 'complementary'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('product_relationships');
    }
};
