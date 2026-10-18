<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_feedback', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('sale_id')->nullable()->constrained('sales')->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->smallInteger('rating')->nullable();
            $table->string('feedback_type', 20)->nullable();
            $table->text('comment')->nullable();
            $table->text('response')->nullable();
            $table->foreignId('responded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('responded_at')->nullable();
            $table->string('status', 20)->nullable()->default('open');
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();

            $table->index(['company_id', 'branch_id', 'status'], 'idx_customer_feedback_lookup');
            $table->index(['company_id', 'rating'], 'idx_customer_feedback_rating');
        });

        // Source: CHECK (rating BETWEEN 1 AND 5)
        DB::statement(<<<'SQL'
            ALTER TABLE customer_feedback ADD CONSTRAINT chk_customer_feedback_rating CHECK (rating BETWEEN 1 AND 5)
        SQL);
        // Source: CHECK (feedback_type IN ('service', 'product', 'delivery', 'overall'))
        DB::statement(<<<'SQL'
            ALTER TABLE customer_feedback ADD CONSTRAINT chk_customer_feedback_type CHECK (feedback_type IN ('service', 'product', 'delivery', 'overall'))
        SQL);
        // Source: CHECK (status IN ('open', 'responded', 'closed'))
        DB::statement(<<<'SQL'
            ALTER TABLE customer_feedback ADD CONSTRAINT chk_customer_feedback_status CHECK (status IN ('open', 'responded', 'closed'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('customer_feedback', function (Blueprint $table) {
            $table->dropIndex('idx_customer_feedback_lookup');
            $table->dropIndex('idx_customer_feedback_rating');
        });
        Schema::dropIfExists('customer_feedback');
    }
};
