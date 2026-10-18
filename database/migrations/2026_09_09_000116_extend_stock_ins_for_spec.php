<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_in_sequences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last_no')->default(0);
            $table->timestamps();

            $table->unique(['company_id', 'year']);
        });

        Schema::table('stock_ins', function (Blueprint $table) {
            $table->string('stock_in_no', 30)->nullable()->after('id');
            $table->foreignId('supplier_id')->nullable()->after('warehouse_id')->constrained('suppliers')->nullOnDelete();
            $table->string('reference_number', 100)->nullable()->after('entry_date');
            $table->decimal('subtotal', 15, 2)->nullable()->default(0)->after('note');
            $table->decimal('discount_amount', 15, 2)->nullable()->default(0)->after('subtotal');
            $table->decimal('tax_amount', 15, 2)->nullable()->default(0)->after('discount_amount');
            $table->decimal('grand_total', 15, 2)->nullable()->default(0)->after('tax_amount');
            $table->foreignId('cancelled_by')->nullable()->after('posted_at')->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable()->after('cancelled_by');
            $table->text('cancel_reason')->nullable()->after('cancelled_at');

            $table->unique(['company_id', 'stock_in_no'], 'uq_stock_ins_company_no');
            $table->index(['supplier_id'], 'idx_stock_ins_supplier');
        });

        // Existing rows only know draft/posted; extend lifecycle with cancelled.
        DB::statement('ALTER TABLE stock_ins DROP CONSTRAINT chk_stock_ins_status');
        DB::statement("ALTER TABLE stock_ins ADD CONSTRAINT chk_stock_ins_status CHECK (status IN ('draft', 'posted', 'cancelled'))");

        Schema::table('stock_in_items', function (Blueprint $table) {
            $table->decimal('free_quantity', 15, 3)->nullable()->default(0)->after('quantity');
            $table->decimal('discount_amount', 15, 2)->nullable()->default(0)->after('unit_cost');
            $table->decimal('tax_rate', 5, 2)->nullable()->after('discount_amount');
            $table->decimal('tax_amount', 15, 2)->nullable()->default(0)->after('tax_rate');
            $table->decimal('line_total', 15, 2)->nullable()->default(0)->after('tax_amount');
        });

        DB::statement('ALTER TABLE stock_in_items ADD CONSTRAINT chk_stock_in_items_free_qty CHECK (free_quantity >= 0)');
        DB::statement('ALTER TABLE stock_in_items ADD CONSTRAINT chk_stock_in_items_discount CHECK (discount_amount >= 0)');
        DB::statement('ALTER TABLE stock_in_items ADD CONSTRAINT chk_stock_in_items_tax CHECK (tax_amount >= 0)');
    }

    public function down(): void
    {
        Schema::table('stock_in_items', function (Blueprint $table) {
            $table->dropColumn(['free_quantity', 'discount_amount', 'tax_rate', 'tax_amount', 'line_total']);
        });

        Schema::table('stock_ins', function (Blueprint $table) {
            $table->dropUnique('uq_stock_ins_company_no');
            $table->dropIndex('idx_stock_ins_supplier');
            $table->dropColumn(['stock_in_no', 'supplier_id', 'reference_number', 'subtotal', 'discount_amount', 'tax_amount', 'grand_total', 'cancelled_by', 'cancelled_at', 'cancel_reason']);
        });

        DB::statement('ALTER TABLE stock_ins DROP CONSTRAINT chk_stock_ins_status');
        DB::statement("ALTER TABLE stock_ins ADD CONSTRAINT chk_stock_ins_status CHECK (status IN ('draft', 'posted'))");

        Schema::dropIfExists('stock_in_sequences');
    }
};
