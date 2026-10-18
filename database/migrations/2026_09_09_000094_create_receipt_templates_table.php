<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('receipt_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('name', 255);
            $table->string('type', 20)->nullable()->default('thermal_80mm');
            $table->text('header_text')->nullable();
            $table->text('footer_text')->nullable();
            $table->boolean('show_logo')->nullable()->default(true);
            $table->boolean('show_tax_breakdown')->nullable()->default(true);
            $table->json('custom_fields')->nullable();
            $table->boolean('is_default')->nullable()->default(false);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();

            $table->index(['company_id'], 'idx_receipt_templates_company');
        });

        // Source: CHECK (type IN ('thermal_58mm', 'thermal_80mm', 'A4', 'digital'))
        DB::statement(<<<'SQL'
            ALTER TABLE receipt_templates ADD CONSTRAINT chk_receipt_templates_type CHECK (type IN ('thermal_58mm', 'thermal_80mm', 'A4', 'digital'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('receipt_templates', function (Blueprint $table) {
            $table->dropIndex('idx_receipt_templates_company');
        });
        Schema::dropIfExists('receipt_templates');
    }
};
