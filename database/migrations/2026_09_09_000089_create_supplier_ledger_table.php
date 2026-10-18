<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_ledger', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            $table->string('type', 50);
            $table->string('reference_type', 50)->nullable();
            $table->bigInteger('reference_id')->nullable();
            $table->decimal('amount', 12, 2);
            $table->decimal('balance_before', 12, 2)->nullable()->default(0);
            $table->decimal('balance_after', 12, 2)->nullable()->default(0);
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();

            $table->index(['supplier_id'], 'idx_supplier_ledger_supplier');
            $table->index(['company_id', 'supplier_id', 'created_at'], 'idx_supplier_ledger_company');
        });

        // Source: CHECK (type IN ('purchase', 'payment', 'credit', 'debit', 'adjustment', 'opening'))
        DB::statement(<<<'SQL'
            ALTER TABLE supplier_ledger ADD CONSTRAINT chk_supplier_ledger_type CHECK (type IN ('purchase', 'payment', 'credit', 'debit', 'adjustment', 'opening'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('supplier_ledger', function (Blueprint $table) {
            $table->dropIndex('idx_supplier_ledger_supplier');
            $table->dropIndex('idx_supplier_ledger_company');
        });
        Schema::dropIfExists('supplier_ledger');
    }
};
