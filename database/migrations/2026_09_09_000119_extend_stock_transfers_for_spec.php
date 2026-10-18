<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_transfer_sequences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last_no')->default(0);
            $table->timestamps();

            $table->unique(['company_id', 'year']);
        });

        Schema::table('stock_transfers', function (Blueprint $table) {
            $table->foreignId('dispatched_by')->nullable()->after('created_by')->constrained('users')->nullOnDelete();
            $table->timestamp('dispatched_at')->nullable()->after('dispatched_by');
            $table->foreignId('cancelled_by')->nullable()->after('received_by')->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable()->after('cancelled_by');
            $table->text('cancel_reason')->nullable()->after('cancelled_at');

            $table->index(['transfer_date'], 'idx_stock_transfers_date');
        });

        Schema::table('stock_transfer_items', function (Blueprint $table) {
            $table->decimal('damaged_quantity', 15, 3)->default(0)->after('received_quantity');
        });

        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE stock_transfer_items DROP CONSTRAINT chk_stock_transfer_items_received_lte_quantity');
            DB::statement('ALTER TABLE stock_transfer_items ADD CONSTRAINT chk_stock_transfer_items_damaged_qty CHECK (damaged_quantity >= 0)');
            DB::statement('ALTER TABLE stock_transfer_items ADD CONSTRAINT chk_stock_transfer_items_recv_dmg_lte_qty CHECK (received_quantity + damaged_quantity <= quantity)');
        }
    }

    public function down(): void
    {
        Schema::table('stock_transfer_items', function (Blueprint $table) {
            $table->dropColumn(['damaged_quantity']);
        });

        Schema::table('stock_transfers', function (Blueprint $table) {
            $table->dropIndex('idx_stock_transfers_date');
            $table->dropColumn(['dispatched_by', 'dispatched_at', 'cancelled_by', 'cancelled_at', 'cancel_reason']);
        });

        Schema::dropIfExists('stock_transfer_sequences');
    }
};
