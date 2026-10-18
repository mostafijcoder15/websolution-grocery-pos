<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_ins', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->string('source_type', 20);
            $table->date('entry_date');
            $table->text('note')->nullable();
            $table->string('status', 20)->default('draft');
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('posted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('posted_at')->nullable();
            $table->timestamps();

            $table->index(['company_id', 'branch_id', 'warehouse_id', 'status'], 'idx_stock_ins_lookup');
        });

        DB::statement("ALTER TABLE stock_ins ADD CONSTRAINT chk_stock_ins_source_type CHECK (source_type IN ('opening', 'gift', 'production', 'found', 'other'))");
        DB::statement("ALTER TABLE stock_ins ADD CONSTRAINT chk_stock_ins_status CHECK (status IN ('draft', 'posted'))");

        Schema::create('stock_in_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('stock_in_id')->constrained('stock_ins')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->string('batch_no', 255);
            $table->date('manufacturing_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->date('best_before_date')->nullable();
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_cost', 15, 4)->nullable()->default(0);
            $table->timestamps();

            $table->index(['stock_in_id'], 'idx_stock_in_items_parent');
        });

        DB::statement('ALTER TABLE stock_in_items ADD CONSTRAINT chk_stock_in_items_quantity CHECK (quantity > 0)');
        DB::statement('ALTER TABLE stock_in_items ADD CONSTRAINT chk_stock_in_items_unit_cost CHECK (unit_cost >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_in_items');
        Schema::dropIfExists('stock_ins');
    }
};
