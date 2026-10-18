<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_receivings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('purchase_id')->constrained('purchases')->cascadeOnDelete();
            $table->date('received_date');
            $table->foreignId('received_by')->constrained('users')->restrictOnDelete();
            $table->string('status', 20)->nullable()->default('in_progress');
            $table->text('note')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'warehouse_id', 'purchase_id'], 'idx_purchase_receivings_lookup');
        });

        // CHECK (source: status VARCHAR(20) DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')))
        DB::statement("ALTER TABLE purchase_receivings ADD CONSTRAINT chk_purchase_receivings_status CHECK (status IN ('in_progress', 'completed'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_receivings');
    }
};
