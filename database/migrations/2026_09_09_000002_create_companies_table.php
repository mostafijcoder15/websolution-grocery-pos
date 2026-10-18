<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('companies', function (Blueprint $table) {
            $table->id();
            $table->string('name', 255);
            $table->string('legal_name', 255)->nullable();
            $table->string('tax_id', 100)->nullable();
            $table->string('email', 255)->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('phone_2', 50)->nullable();
            $table->string('website', 500)->nullable();
            $table->json('address')->nullable();
            $table->string('currency', 3)->nullable()->default('USD');
            $table->string('logo', 500)->nullable();
            $table->string('registration_number', 100)->nullable();
            $table->string('vat_number', 100)->nullable();
            $table->string('timezone', 50)->nullable()->default('UTC');
            $table->string('date_format', 20)->nullable()->default('YYYY-MM-DD');
            $table->integer('fiscal_year_start_month')->nullable()->default(1);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
        });

        // Laravel 13 Blueprint has no check() method, so the CHECK constraint uses raw SQL.
        DB::statement('ALTER TABLE companies ADD CONSTRAINT chk_companies_fiscal_year_start_month CHECK (fiscal_year_start_month BETWEEN 1 AND 12)');
    }

    public function down(): void
    {
        Schema::dropIfExists('companies');
    }
};
