<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Historical snapshots: a quotation must render exactly what was quoted
     * even if the product, SKU or unit is renamed later. Live relations
     * stay for navigation; these columns are the printed truth.
     */
    public function up(): void
    {
        Schema::table('quotation_items', function (Blueprint $table): void {
            $table->string('product_name', 255)->nullable()->after('product_id');
            $table->string('sku', 100)->nullable()->after('product_name');
            $table->string('unit_name', 50)->nullable()->after('unit_id');
        });
    }

    public function down(): void
    {
        Schema::table('quotation_items', function (Blueprint $table): void {
            $table->dropColumn(['product_name', 'sku', 'unit_name']);
        });
    }
};
