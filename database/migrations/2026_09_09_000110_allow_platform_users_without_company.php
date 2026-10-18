<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Allow platform-level super-admins: NULL company_id marks a user that
        // belongs to no tenant. Column type is unchanged (BIGINT UNSIGNED), so
        // the existing FK to companies is preserved by MODIFY.
        DB::statement('ALTER TABLE users MODIFY COLUMN company_id BIGINT UNSIGNED NULL');
    }

    public function down(): void
    {
        // Fails protectively if NULL-company rows exist (delete or reassign
        // platform users before rolling back).
        DB::statement('ALTER TABLE users MODIFY COLUMN company_id BIGINT UNSIGNED NOT NULL');
    }
};
