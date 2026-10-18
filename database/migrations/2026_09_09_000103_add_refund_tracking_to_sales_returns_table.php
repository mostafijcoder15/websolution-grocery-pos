<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Partial-refund + return-type tracking.
     *
     * refunded_amount: cash actually paid out so far (<= refund cash share).
     *   Invariant: refund_amount = due_reduction + refunded_amount + credit.
     * is_full: the return consumed every returnable unit of the sale.
     *
     * Also widens refund_method with 'none' (no payout; the payable share
     * stays as shop credit tracked on the return itself).
     */
    public function up(): void
    {
        Schema::table('sales_returns', function (Blueprint $table): void {
            $table->decimal('refunded_amount', 12, 2)->default(0)->after('due_reduction');
            $table->boolean('is_full')->default(false)->after('refunded_amount');
        });

        DB::statement('ALTER TABLE sales_returns DROP CHECK sales_returns_refund_method_check');
        DB::statement("ALTER TABLE sales_returns ADD CONSTRAINT sales_returns_refund_method_check CHECK (refund_method IN ('original', 'cash', 'store_credit', 'gift_card', 'none'))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE sales_returns DROP CHECK sales_returns_refund_method_check');
        DB::statement("ALTER TABLE sales_returns ADD CONSTRAINT sales_returns_refund_method_check CHECK (refund_method IN ('original', 'cash', 'store_credit', 'gift_card'))");

        Schema::table('sales_returns', function (Blueprint $table): void {
            $table->dropColumn(['refunded_amount', 'is_full']);
        });
    }
};
