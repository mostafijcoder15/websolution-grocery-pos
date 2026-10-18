<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_adjustments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->string('reference_type', 20)->nullable()->default('manual');
            $table->bigInteger('reference_id')->nullable();
            $table->text('reason')->nullable();
            $table->string('status', 20)->nullable()->default('draft');
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'warehouse_id', 'status'], 'idx_stock_adjustments_lookup');
        });

        // CHECK (source: reference_type VARCHAR(20) DEFAULT 'manual' CHECK (reference_type IN ('manual', 'stock_take', 'damaged', 'expired')))
        DB::statement("ALTER TABLE stock_adjustments ADD CONSTRAINT chk_stock_adjustments_reference_type CHECK (reference_type IN ('manual', 'stock_take', 'damaged', 'expired'))");
        // CHECK (source: status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'approved')))
        DB::statement("ALTER TABLE stock_adjustments ADD CONSTRAINT chk_stock_adjustments_status CHECK (status IN ('draft', 'approved'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_adjustments');
    }
};
