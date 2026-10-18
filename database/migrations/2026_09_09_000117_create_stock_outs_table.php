<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_out_sequences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last_no')->default(0);
            $table->timestamps();

            $table->unique(['company_id', 'year']);
        });

        Schema::create('stock_outs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->string('stock_out_no', 30)->nullable();
            $table->string('reason_type', 30);
            $table->date('stock_out_date');
            $table->string('reference_number', 100)->nullable();
            $table->text('notes')->nullable();
            $table->decimal('total_quantity', 15, 3)->default(0);
            $table->decimal('total_value', 15, 2)->default(0);
            $table->string('status', 20)->default('draft');
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->text('cancel_reason')->nullable();
            $table->timestamps();

            $table->unique(['company_id', 'stock_out_no'], 'uq_stock_outs_company_no');
            $table->index(['company_id', 'branch_id', 'warehouse_id', 'status'], 'idx_stock_outs_lookup');
            $table->index(['company_id', 'reason_type'], 'idx_stock_outs_reason');
        });

        Schema::create('stock_out_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('stock_out_id')->constrained('stock_outs')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->foreignId('unit_id')->nullable()->constrained('units')->nullOnDelete();
            $table->string('batch_number', 255)->nullable();
            $table->date('expiry_date')->nullable();
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_cost', 15, 4)->default(0);
            $table->decimal('line_total', 15, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['stock_out_id'], 'idx_stock_out_items_parent');
            $table->index(['company_id', 'product_id'], 'idx_stock_out_items_product');
        });

        if (DB::getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE stock_outs ADD CONSTRAINT chk_stock_outs_status CHECK (status IN ('draft', 'confirmed', 'cancelled'))");
            DB::statement("ALTER TABLE stock_outs ADD CONSTRAINT chk_stock_outs_reason CHECK (reason_type IN ('damage', 'expired', 'internal_use', 'sample', 'lost', 'adjustment', 'transfer_out', 'other'))");
            DB::statement('ALTER TABLE stock_out_items ADD CONSTRAINT chk_stock_out_items_quantity CHECK (quantity > 0)');
            DB::statement('ALTER TABLE stock_out_items ADD CONSTRAINT chk_stock_out_items_unit_cost CHECK (unit_cost >= 0)');
            DB::statement('ALTER TABLE stock_out_items ADD CONSTRAINT chk_stock_out_items_line_total CHECK (line_total >= 0)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_out_items');
        Schema::dropIfExists('stock_outs');
        Schema::dropIfExists('stock_out_sequences');
    }
};
