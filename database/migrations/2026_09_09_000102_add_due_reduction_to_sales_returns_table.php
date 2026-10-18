<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Track how much of a sales return reduced the invoice due instead of
     * being paid out as cash/store credit. Together with refund_amount this
     * keeps every return reconcilable: refund_amount = cash_out + due_reduction.
     */
    public function up(): void
    {
        Schema::table('sales_returns', function (Blueprint $table): void {
            $table->decimal('due_reduction', 12, 2)->default(0)->after('refund_amount');
        });
    }

    public function down(): void
    {
        Schema::table('sales_returns', function (Blueprint $table): void {
            $table->dropColumn('due_reduction');
        });
    }
};
