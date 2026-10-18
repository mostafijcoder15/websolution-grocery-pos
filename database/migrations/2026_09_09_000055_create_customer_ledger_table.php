<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_ledger', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->string('type', 50);
            $table->string('reference_type', 50)->nullable();
            $table->bigInteger('reference_id')->nullable();
            $table->decimal('amount', 12, 2);
            $table->decimal('balance_before', 12, 2)->nullable()->default(0);
            $table->decimal('balance_after', 12, 2)->nullable()->default(0);
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->index(['customer_id'], 'idx_customer_ledger_customer');
            $table->index(['company_id', 'customer_id', 'created_at'], 'idx_customer_ledger_company');
        });

        // CHECK (type IN ('sale', 'payment', 'credit', 'debit', 'adjustment', 'opening'))
        DB::statement("ALTER TABLE customer_ledger ADD CONSTRAINT customer_ledger_type_check CHECK (type IN ('sale', 'payment', 'credit', 'debit', 'adjustment', 'opening'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_ledger');
    }
};
