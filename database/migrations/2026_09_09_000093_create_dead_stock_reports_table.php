<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('dead_stock_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->date('report_date');
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('batches')->nullOnDelete();
            $table->date('last_sold_date')->nullable();
            $table->integer('days_since_sale')->nullable();
            $table->decimal('current_stock', 15, 3)->nullable()->default(0);
            $table->decimal('stock_value', 12, 2)->nullable()->default(0);
            $table->string('status', 20)->nullable();
            $table->text('action_taken')->nullable();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();

            $table->index(['company_id', 'branch_id', 'report_date', 'status'], 'idx_dead_stock_lookup');
            $table->index(['product_id'], 'idx_dead_stock_product');
        });

        // Source: CHECK (status IN ('slow_moving', 'obsolete', 'expired')) on a NULLABLE column
        DB::statement(<<<'SQL'
            ALTER TABLE dead_stock_reports ADD CONSTRAINT chk_dead_stock_reports_status CHECK (status IN ('slow_moving', 'obsolete', 'expired'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('dead_stock_reports', function (Blueprint $table) {
            $table->dropIndex('idx_dead_stock_lookup');
            $table->dropIndex('idx_dead_stock_product');
        });
        Schema::dropIfExists('dead_stock_reports');
    }
};
