<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE dead_stock_reports DROP CONSTRAINT chk_dead_stock_reports_status');
            DB::statement("ALTER TABLE dead_stock_reports ADD CONSTRAINT chk_dead_stock_reports_status CHECK (status IN ('slow_moving', 'obsolete', 'expired', 'never_sold'))");
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE dead_stock_reports DROP CONSTRAINT chk_dead_stock_reports_status');
            DB::statement("ALTER TABLE dead_stock_reports ADD CONSTRAINT chk_dead_stock_reports_status CHECK (status IN ('slow_moving', 'obsolete', 'expired'))");
        }
    }
};
