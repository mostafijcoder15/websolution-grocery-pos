<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expense_categories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('name', 255);
            $table->string('type', 20)->nullable()->default('operational');
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();

            $table->unique(['company_id', 'name']);
            $table->index(['company_id'], 'idx_expense_categories_company');
        });

        // Source: CHECK (type IN ('fixed', 'operational'))
        DB::statement(<<<'SQL'
            ALTER TABLE expense_categories ADD CONSTRAINT chk_expense_categories_type CHECK (type IN ('fixed', 'operational'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('expense_categories', function (Blueprint $table) {
            $table->dropIndex('idx_expense_categories_company');
        });
        Schema::dropIfExists('expense_categories');
    }
};
