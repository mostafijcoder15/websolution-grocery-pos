<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quotations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('quote_no', 255);
            $table->date('quote_date');
            $table->date('valid_until')->nullable();
            $table->string('currency_code', 3)->nullable()->default('USD');
            $table->decimal('currency_rate', 15, 6)->nullable()->default(1);
            $table->string('status', 20)->nullable()->default('draft');
            $table->decimal('subtotal', 12, 2)->nullable()->default(0);
            $table->decimal('discount', 12, 2)->nullable()->default(0);
            $table->decimal('tax', 12, 2)->nullable()->default(0);
            $table->decimal('total', 12, 2)->nullable()->default(0);
            $table->foreignId('converted_sale_id')->nullable()->constrained('sales')->nullOnDelete();
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->softDeletes();
            $table->unique(['company_id', 'branch_id', 'quote_no']);
            $table->index(['company_id', 'branch_id', 'quote_no', 'quote_date', 'customer_id', 'status'], 'idx_quotations_lookup');
            $table->index(['company_id', 'status'], 'idx_quotations_status');
            $table->index(['customer_id'], 'idx_quotations_customer');
        });

        // CHECK (status IN ('draft', 'sent', 'accepted', 'expired', 'converted', 'cancelled'))
        DB::statement("ALTER TABLE quotations ADD CONSTRAINT quotations_status_check CHECK (status IN ('draft', 'sent', 'accepted', 'expired', 'converted', 'cancelled'))");
        // CHECK (valid_until >= quote_date)
        DB::statement('ALTER TABLE quotations ADD CONSTRAINT quotations_valid_until_check CHECK (valid_until IS NULL OR valid_until >= quote_date)');

        // Company isolation is enforced at the application layer (see 000102).

        // Auto-touch updated_at on every UPDATE (see 000101).
        DB::statement('CREATE TRIGGER update_quotations_updated_at BEFORE UPDATE ON quotations FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP');
    }

    public function down(): void
    {
        DB::statement('DROP TRIGGER IF EXISTS update_quotations_updated_at');
        Schema::dropIfExists('quotations');
    }
};
