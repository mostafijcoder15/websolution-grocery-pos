<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_takes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->string('status', 20)->nullable()->default('in_progress');
            $table->foreignId('started_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at')->nullable()->useCurrent();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'warehouse_id', 'status'], 'idx_stock_takes_lookup');
        });

        // CHECK (source: status VARCHAR(20) DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'pending_approval', 'approved')))
        DB::statement("ALTER TABLE stock_takes ADD CONSTRAINT chk_stock_takes_status CHECK (status IN ('in_progress', 'pending_approval', 'approved'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_takes');
    }
};
