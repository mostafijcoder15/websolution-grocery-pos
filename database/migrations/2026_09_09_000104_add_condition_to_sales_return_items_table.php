<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Per-line return condition + stock action.
     *
     * Only 'resalable' lines restore sellable stock (stock_action=restock).
     * Anything else is physically segregated (stock_action=quarantine) and
     * never touches stock levels, batches or sellable movements, so a
     * future quarantine-location feature can consume these rows directly.
     */
    public function up(): void
    {
        Schema::table('sales_return_items', function (Blueprint $table): void {
            $table->string('condition', 20)->default('resalable')->after('reason');
            $table->string('stock_action', 20)->default('restock')->after('condition');
        });
    }

    public function down(): void
    {
        Schema::table('sales_return_items', function (Blueprint $table): void {
            $table->dropColumn(['condition', 'stock_action']);
        });
    }
};
