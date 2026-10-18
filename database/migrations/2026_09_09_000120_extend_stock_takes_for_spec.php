<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_take_sequences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last_no')->default(0);
            $table->timestamps();

            $table->unique(['company_id', 'year']);
        });

        Schema::table('stock_takes', function (Blueprint $table) {
            $table->string('stock_take_no', 30)->nullable()->after('id');
            $table->date('take_date')->nullable()->after('warehouse_id');
            $table->text('notes')->nullable()->after('take_date');
            $table->foreignId('cancelled_by')->nullable()->after('approved_by')->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable()->after('cancelled_by');
            $table->text('cancel_reason')->nullable()->after('cancelled_at');

            $table->unique(['company_id', 'stock_take_no'], 'uq_stock_takes_company_no');
            $table->index(['take_date'], 'idx_stock_takes_date');
        });

        Schema::table('stock_take_items', function (Blueprint $table) {
            $table->decimal('unit_cost', 15, 4)->default(0)->after('difference');
            $table->decimal('difference_value', 15, 2)->default(0)->after('unit_cost');
        });

        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE stock_takes DROP CONSTRAINT chk_stock_takes_status');
            DB::statement("ALTER TABLE stock_takes ADD CONSTRAINT chk_stock_takes_status CHECK (status IN ('in_progress', 'pending_approval', 'approved', 'cancelled'))");
            DB::statement('ALTER TABLE stock_take_items ADD CONSTRAINT chk_stock_take_items_unit_cost CHECK (unit_cost >= 0)');
            DB::statement('ALTER TABLE stock_take_items ADD CONSTRAINT chk_stock_take_items_diff_value CHECK (difference_value >= 0)');
        }
    }

    public function down(): void
    {
        Schema::table('stock_take_items', function (Blueprint $table) {
            $table->dropColumn(['unit_cost', 'difference_value']);
        });

        Schema::table('stock_takes', function (Blueprint $table) {
            $table->dropUnique('uq_stock_takes_company_no');
            $table->dropIndex('idx_stock_takes_date');
            $table->dropColumn(['stock_take_no', 'take_date', 'notes', 'cancelled_by', 'cancelled_at', 'cancel_reason']);
        });

        Schema::dropIfExists('stock_take_sequences');
    }
};
