<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Deferred from 000003/000004 to break the branches<->users circular dependency.
        Schema::table('branches', function (Blueprint $table) {
            $table->foreign('manager_id', 'fk_branches_manager')->references('id')->on('users')->nullOnDelete();
        });

        Schema::table('warehouses', function (Blueprint $table) {
            $table->foreign('manager_id', 'fk_warehouses_manager')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('branches', function (Blueprint $table) {
            $table->dropForeign('fk_branches_manager');
        });

        Schema::table('warehouses', function (Blueprint $table) {
            $table->dropForeign('fk_warehouses_manager');
        });
    }
};
