<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('return_reasons', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 255);
            $table->string('category', 50)->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id'], 'idx_return_reasons_company');
        });

        // CHECK (category IN ('quality', 'expiry', 'wrong_item', 'changed_mind', 'damaged', 'allergy', 'other'))
        DB::statement("ALTER TABLE return_reasons ADD CONSTRAINT return_reasons_category_check CHECK (category IN ('quality', 'expiry', 'wrong_item', 'changed_mind', 'damaged', 'allergy', 'other'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('return_reasons');
    }
};
