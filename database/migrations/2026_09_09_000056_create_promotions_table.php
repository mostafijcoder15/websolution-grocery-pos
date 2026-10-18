<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('promotions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('name', 255);
            $table->text('description')->nullable();
            $table->string('type', 20)->nullable()->default('percentage');
            $table->decimal('value', 15, 4)->nullable()->default(0);
            $table->integer('buy_quantity')->nullable();
            $table->integer('get_quantity')->nullable();
            $table->decimal('get_discount_percent', 5, 2)->nullable();
            $table->integer('min_quantity')->nullable();
            $table->decimal('min_amount', 12, 2)->nullable();
            $table->date('start_date');
            $table->date('end_date');
            $table->boolean('stackable')->nullable()->default(false);
            $table->integer('priority')->nullable()->default(0);
            $table->integer('max_uses_total')->nullable();
            $table->integer('max_uses_per_customer')->nullable();
            $table->integer('current_uses')->nullable()->default(0);
            $table->boolean('is_active')->nullable()->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['company_id', 'branch_id', 'is_active', 'start_date', 'end_date'], 'idx_promotions_lookup');
        });

        // CHECK (type IN ('percentage', 'fixed', 'bxgy', 'promotional_price'))
        DB::statement("ALTER TABLE promotions ADD CONSTRAINT promotions_type_check CHECK (type IN ('percentage', 'fixed', 'bxgy', 'promotional_price'))");
        // CHECK (end_date >= start_date)
        DB::statement('ALTER TABLE promotions ADD CONSTRAINT promotions_end_date_check CHECK (end_date >= start_date)');
    }

    public function down(): void
    {
        Schema::dropIfExists('promotions');
    }
};
