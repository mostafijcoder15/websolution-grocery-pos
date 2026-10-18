<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Coupon codes are operator-entered (e.g. 'WELCOME10'): a global unique
        // would let Company A's coupon block Company B from using the same
        // code. Scope uniqueness per company.
        Schema::table('coupons', function (Blueprint $table) {
            $table->dropUnique(['code']);
        });
        DB::statement('CREATE UNIQUE INDEX uq_coupons_company_code ON coupons (company_id, code)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX uq_coupons_company_code ON coupons');
        Schema::table('coupons', function (Blueprint $table) {
            $table->unique('code');
        });
    }
};
