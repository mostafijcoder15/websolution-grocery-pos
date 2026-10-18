<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Mirror the company-scoped email uniqueness: a phone number may
        // exist in different companies but must be unique within the same
        // company. Application-level validation remains the primary guard;
        // this constraint is the final protection against race conditions
        // and duplicate submissions.
        Schema::table('users', function (Blueprint $table) {
            $table->unique(['company_id', 'phone'], 'uniq_users_company_phone');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique('uniq_users_company_phone');
        });
    }
};
