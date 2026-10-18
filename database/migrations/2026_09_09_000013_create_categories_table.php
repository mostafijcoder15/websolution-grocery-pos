<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->foreignId('parent_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('name', 255);
            $table->string('slug', 255)->nullable();
            $table->string('image', 500)->nullable();
            $table->string('icon', 100)->nullable();
            $table->integer('level')->nullable()->default(0);
            $table->integer('sort_order')->nullable()->default(0);
            $table->string('tax_profile', 50)->nullable();
            $table->boolean('require_expiry_entry')->nullable()->default(false);
            $table->boolean('require_batch_entry')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'parent_id', 'name']);
            $table->index(['company_id'], 'idx_categories_company');
            $table->index(['company_id', 'parent_id', 'is_active'], 'idx_categories_company_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('categories');
    }
};
