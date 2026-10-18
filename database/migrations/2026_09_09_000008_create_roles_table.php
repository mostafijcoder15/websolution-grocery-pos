<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 255);
            $table->string('slug', 255);
            $table->string('guard', 50)->nullable()->default('web');
            $table->boolean('is_system')->nullable()->default(false);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'slug']);
            $table->index(['company_id'], 'idx_roles_company');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('roles');
    }
};
