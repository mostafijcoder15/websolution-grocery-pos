<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Quotation sales context + rejected status.
     *
     * warehouse_id: fulfillment warehouse chosen at quote time (conversion
     * falls back to the POS-resolved warehouse when omitted).
     * reference/terms/other_charges: customer-facing quote attributes.
     * 'rejected' joins the status workflow (sent → rejected).
     */
    public function up(): void
    {
        Schema::table('quotations', function (Blueprint $table): void {
            $table->foreignId('warehouse_id')->nullable()->after('branch_id')->constrained('warehouses')->nullOnDelete();
            $table->string('reference', 255)->nullable()->after('converted_sale_id');
            $table->text('terms')->nullable()->after('note');
            $table->decimal('other_charges', 12, 2)->default(0)->after('tax');
            $table->index(['warehouse_id'], 'idx_quotations_warehouse');
            $table->index(['valid_until'], 'idx_quotations_valid_until');
        });

        DB::statement('ALTER TABLE quotations DROP CHECK quotations_status_check');
        DB::statement("ALTER TABLE quotations ADD CONSTRAINT quotations_status_check CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'expired', 'converted', 'cancelled'))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE quotations DROP CHECK quotations_status_check');
        DB::statement("ALTER TABLE quotations ADD CONSTRAINT quotations_status_check CHECK (status IN ('draft', 'sent', 'accepted', 'expired', 'converted', 'cancelled'))");

        Schema::table('quotations', function (Blueprint $table): void {
            $table->dropIndex('idx_quotations_warehouse');
            $table->dropIndex('idx_quotations_valid_until');
            $table->dropConstrainedForeignId('warehouse_id');
            $table->dropColumn(['reference', 'terms', 'other_charges']);
        });
    }
};
