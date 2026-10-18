<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            // Deferred FK to purchase_items (breaks batches <-> purchase_items circle, added in file 45)
            // MySQL: unsigned to match purchase_items.id (BIGINT UNSIGNED) for the FK in 000045.
            $table->unsignedBigInteger('purchase_item_id')->nullable();
            $table->string('batch_no', 255);
            $table->date('manufacturing_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->date('best_before_date')->nullable();
            $table->decimal('received_qty', 15, 3)->nullable()->default(0);
            $table->decimal('remaining_qty', 15, 3)->nullable()->default(0);
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->string('storage_location', 255)->nullable();
            $table->string('qc_status', 20)->nullable()->default('pending');
            $table->foreignId('qc_checked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('qc_checked_at')->nullable();
            $table->string('status', 20)->nullable()->default('active');
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'product_id', 'warehouse_id', 'batch_no']);
            $table->index(['warehouse_id'], 'idx_batches_warehouse');
            $table->index(['expiry_date'], 'idx_batches_expiry');
            $table->index(['product_id', 'warehouse_id', 'expiry_date'], 'idx_batches_product_warehouse');
        });

        // CHECK (source: received_qty DECIMAL(15,3) DEFAULT 0 CHECK (received_qty >= 0))
        DB::statement('ALTER TABLE batches ADD CONSTRAINT chk_batches_received_qty CHECK (received_qty >= 0)');
        // CHECK (source: remaining_qty DECIMAL(15,3) DEFAULT 0 CHECK (remaining_qty >= 0))
        DB::statement('ALTER TABLE batches ADD CONSTRAINT chk_batches_remaining_qty CHECK (remaining_qty >= 0)');
        // CHECK (source: unit_cost DECIMAL(15,4) DEFAULT 0 CHECK (unit_cost >= 0))
        DB::statement('ALTER TABLE batches ADD CONSTRAINT chk_batches_unit_cost CHECK (unit_cost >= 0)');
        // CHECK (source: qc_status VARCHAR(20) DEFAULT \'pending\' CHECK (qc_status IN (\'pending\', \'passed\', \'failed\')))')
        DB::statement("ALTER TABLE batches ADD CONSTRAINT chk_batches_qc_status CHECK (qc_status IN ('pending', 'passed', 'failed'))");
        // CHECK (source: status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'expired', 'written_off')))')
        DB::statement("ALTER TABLE batches ADD CONSTRAINT chk_batches_status CHECK (status IN ('active', 'exhausted', 'expired', 'written_off'))");
        // CHECK (source: CHECK (remaining_qty <= received_qty))
        DB::statement('ALTER TABLE batches ADD CONSTRAINT chk_batches_remaining_lte_received CHECK (remaining_qty <= received_qty)');
        // Composite BTREE index for FEFO batch lookup.
        DB::statement('CREATE INDEX idx_batches_fefo ON batches (product_id, warehouse_id, expiry_date, remaining_qty)');
        // NOTE: section-28 chk_batches_dates + idx_batches_active_fefo are applied in 2026_09_09_000103.
    }

    public function down(): void
    {
        Schema::dropIfExists('batches');
    }
};
