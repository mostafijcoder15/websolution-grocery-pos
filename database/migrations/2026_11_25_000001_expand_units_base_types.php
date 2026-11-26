<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Units are now grouped by what they measure: quantity (count), packing
     * multiples, weight, volume and length. "discrete" was the old name for
     * quantity, so existing rows are renamed instead of introducing a second
     * count-based type that could never convert to the old one.
     */
    public function up(): void
    {
        if (! Schema::hasTable('units')) {
            return;
        }

        $driver = DB::connection()->getDriverName();

        if ($driver === 'mysql') {
            $this->dropBaseTypeCheck();
            DB::statement("UPDATE units SET base_type = 'quantity' WHERE base_type = 'discrete'");
            DB::statement("ALTER TABLE units MODIFY base_type VARCHAR(20) NULL DEFAULT 'quantity'");
            DB::statement("ALTER TABLE units ADD CONSTRAINT units_base_type_check CHECK (base_type IN ('quantity', 'weight', 'volume', 'length', 'packaging'))");
        }

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE units DROP CONSTRAINT IF EXISTS units_base_type_check');
            DB::statement("UPDATE units SET base_type = 'quantity' WHERE base_type = 'discrete'");
            DB::statement("ALTER TABLE units ALTER COLUMN base_type SET DEFAULT 'quantity'");
            DB::statement("ALTER TABLE units ADD CONSTRAINT units_base_type_check CHECK (base_type IN ('quantity', 'weight', 'volume', 'length', 'packaging'))");
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('units')) {
            return;
        }

        $driver = DB::connection()->getDriverName();

        if ($driver === 'mysql') {
            $this->dropBaseTypeCheck();
            DB::statement("UPDATE units SET base_type = 'discrete' WHERE base_type IN ('quantity', 'length', 'packaging')");
            DB::statement("ALTER TABLE units MODIFY base_type VARCHAR(20) NULL DEFAULT 'discrete'");
            DB::statement("ALTER TABLE units ADD CONSTRAINT units_base_type_check CHECK (base_type IN ('discrete', 'weight', 'volume'))");
        }

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE units DROP CONSTRAINT IF EXISTS units_base_type_check');
            DB::statement("UPDATE units SET base_type = 'discrete' WHERE base_type IN ('quantity', 'length', 'packaging')");
            DB::statement("ALTER TABLE units ALTER COLUMN base_type SET DEFAULT 'discrete'");
            DB::statement("ALTER TABLE units ADD CONSTRAINT units_base_type_check CHECK (base_type IN ('discrete', 'weight', 'volume'))");
        }
    }

    /**
     * MySQL and MariaDB disagree on how a CHECK constraint is dropped.
     */
    private function dropBaseTypeCheck(): void
    {
        $connection = DB::connection();
        $isMariaDb = method_exists($connection, 'isMaria') && $connection->isMaria();

        $sql = $isMariaDb
            ? 'ALTER TABLE units DROP CONSTRAINT units_base_type_check'
            : 'ALTER TABLE units DROP CHECK units_base_type_check';

        DB::statement($sql);
    }
};
