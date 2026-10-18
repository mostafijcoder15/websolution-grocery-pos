<?php

use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Intentionally a no-op (kept for ordering).
        // MySQL has no PostgreSQL-style row-level security. Company isolation
        // is enforced at the application layer through policies and filters.
    }

    public function down(): void
    {
        // No-op (see up()).
    }
};
