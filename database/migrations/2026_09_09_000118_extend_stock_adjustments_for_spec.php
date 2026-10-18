<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_adjustment_sequences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last_no')->default(0);
            $table->timestamps();

            $table->unique(['company_id', 'year']);
        });

        Schema::table('stock_adjustments', function (Blueprint $table) {
            $table->string('adjustment_no', 30)->nullable()->after('id');
            $table->date('adjustment_date')->nullable()->after('reference_id');
            $table->string('reference_number', 100)->nullable()->after('adjustment_date');
            $table->text('notes')->nullable()->after('reason');
            $table->unsignedInteger('total_items')->default(0)->after('notes');
            $table->decimal('total_increase_quantity', 15, 3)->default(0)->after('total_items');
            $table->decimal('total_decrease_quantity', 15, 3)->default(0)->after('total_increase_quantity');
            $table->decimal('total_adjustment_value', 15, 2)->default(0)->after('total_decrease_quantity');
            $table->foreignId('confirmed_by')->nullable()->after('approved_by')->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable()->after('confirmed_by');
            $table->foreignId('cancelled_by')->nullable()->after('confirmed_at')->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable()->after('cancelled_by');
            $table->text('cancel_reason')->nullable()->after('cancelled_at');

            $table->unique(['company_id', 'adjustment_no'], 'uq_stock_adjustments_company_no');
            $table->index(['adjustment_date'], 'idx_stock_adjustments_date');
        });

        Schema::table('stock_adjustment_items', function (Blueprint $table) {
            $table->foreignId('unit_id')->nullable()->after('batch_id')->constrained('units')->nullOnDelete();
            $table->decimal('system_quantity', 15, 3)->nullable()->after('unit_id');
            $table->decimal('physical_quantity', 15, 3)->nullable()->after('system_quantity');
            $table->string('adjustment_type', 10)->nullable()->after('physical_quantity');
            $table->decimal('line_value', 15, 2)->default(0)->after('unit_cost');
        });

        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE stock_adjustments DROP CONSTRAINT chk_stock_adjustments_status');
            DB::statement("ALTER TABLE stock_adjustments ADD CONSTRAINT chk_stock_adjustments_status CHECK (status IN ('draft', 'approved', 'confirmed', 'cancelled'))");

            DB::statement('ALTER TABLE stock_adjustments DROP CONSTRAINT chk_stock_adjustments_reference_type');
            DB::statement("ALTER TABLE stock_adjustments ADD CONSTRAINT chk_stock_adjustments_reference_type CHECK (reference_type IN ('manual', 'stock_take', 'physical_count', 'damaged', 'expired', 'lost', 'found', 'data_correction', 'opening_balance', 'other'))");

            DB::statement("ALTER TABLE stock_adjustment_items ADD CONSTRAINT chk_stock_adj_items_adj_type CHECK (adjustment_type IS NULL OR adjustment_type IN ('increase', 'decrease'))");
            DB::statement('ALTER TABLE stock_adjustment_items ADD CONSTRAINT chk_stock_adj_items_line_value CHECK (line_value >= 0)');
        }
    }

    public function down(): void
    {
        Schema::table('stock_adjustment_items', function (Blueprint $table) {
            $table->dropColumn(['unit_id', 'system_quantity', 'physical_quantity', 'adjustment_type', 'line_value']);
        });

        Schema::table('stock_adjustments', function (Blueprint $table) {
            $table->dropUnique('uq_stock_adjustments_company_no');
            $table->dropIndex('idx_stock_adjustments_date');
            $table->dropColumn(['adjustment_no', 'adjustment_date', 'reference_number', 'notes', 'total_items', 'total_increase_quantity', 'total_decrease_quantity', 'total_adjustment_value', 'confirmed_by', 'confirmed_at', 'cancelled_by', 'cancelled_at', 'cancel_reason']);
        });

        Schema::dropIfExists('stock_adjustment_sequences');
    }
};
