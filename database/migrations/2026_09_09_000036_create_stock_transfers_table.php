<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_transfers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('transfer_no', 255);
            $table->foreignId('from_branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('from_warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('to_branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('to_warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->date('transfer_date');
            $table->date('expected_receive_date')->nullable();
            $table->date('received_date')->nullable();
            $table->string('status', 20)->nullable()->default('draft');
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['company_id', 'transfer_no']);
            $table->index(['company_id', 'from_warehouse_id', 'to_warehouse_id', 'status'], 'idx_stock_transfers_lookup');
        });

        // CHECK (source: status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'in_transit', 'received', 'partial', 'cancelled')))
        DB::statement("ALTER TABLE stock_transfers ADD CONSTRAINT chk_stock_transfers_status CHECK (status IN ('draft', 'in_transit', 'received', 'partial', 'cancelled'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_transfers');
    }
};
