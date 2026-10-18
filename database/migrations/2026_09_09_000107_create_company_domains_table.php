<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Dedicated-domain mapping for multi-company SaaS.
        // Shared mode needs no row (company is resolved via companies.slug);
        // dedicated mode stores one row per custom domain.
        Schema::create('company_domains', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('domain', 255)->unique();
            $table->boolean('is_primary')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id'], 'idx_company_domains_company');
            $table->index(['company_id', 'is_active'], 'idx_company_domains_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('company_domains');
    }
};
