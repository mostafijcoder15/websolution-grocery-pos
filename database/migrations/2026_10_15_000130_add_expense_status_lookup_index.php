<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Additive, non-destructive index for the expense dashboard and report
     * aggregates, which filter by company, status and expense date. No
     * columns or existing indexes are modified.
     */
    public function up(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->index(['company_id', 'status', 'expense_date'], 'idx_expenses_status_lookup');
        });
    }

    public function down(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropIndex('idx_expenses_status_lookup');
        });
    }
};
