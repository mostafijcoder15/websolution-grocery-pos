<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add fee + discount columns for Sales Return calculation fix.
     * - discount: pro-rata line discount reversed on the return
     * - restocking_fee / restocking_fee_rate: optional % fee deducted
     */
    public function up(): void
    {
        Schema::table('sales_returns', function (Blueprint $table): void {
            if (! Schema::hasColumn('sales_returns', 'discount')) {
                $table->decimal('discount', 12, 2)->default(0)->after('subtotal');
            }

            if (! Schema::hasColumn('sales_returns', 'restocking_fee')) {
                $table->decimal('restocking_fee', 12, 2)->default(0)->after('refunded_amount');
            }

            if (! Schema::hasColumn('sales_returns', 'restocking_fee_rate')) {
                $table->decimal('restocking_fee_rate', 12, 2)->default(0)->after('restocking_fee');
            }
        });
    }

    public function down(): void
    {
        Schema::table('sales_returns', function (Blueprint $table): void {
            if (Schema::hasColumn('sales_returns', 'discount')) {
                $table->dropColumn('discount');
            }

            if (Schema::hasColumn('sales_returns', 'restocking_fee')) {
                $table->dropColumn('restocking_fee');
            }

            if (Schema::hasColumn('sales_returns', 'restocking_fee_rate')) {
                $table->dropColumn('restocking_fee_rate');
            }
        });
    }
};
