<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Backward-compatible extension of the existing roles table:
        // both columns are nullable/defaulted so existing rows are untouched.
        Schema::table('roles', function (Blueprint $table) {
            $table->text('description')->nullable()->after('slug');
            $table->boolean('is_active')->nullable()->default(true)->after('is_system');
            $table->index(['is_system'], 'idx_roles_system');
            $table->index(['is_active'], 'idx_roles_active');
        });
    }

    public function down(): void
    {
        Schema::table('roles', function (Blueprint $table) {
            $table->dropIndex('idx_roles_system');
            $table->dropIndex('idx_roles_active');
            $table->dropColumn(['description', 'is_active']);
        });
    }
};
