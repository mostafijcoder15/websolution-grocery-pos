<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exchange_rates', function (Blueprint $table) {
            $table->id();
            $table->string('from_currency', 3);
            $table->string('to_currency', 3);
            $table->decimal('rate', 15, 6);
            $table->timestamp('effective_from');
            $table->timestamp('effective_to')->nullable();
            $table->string('source', 100)->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();

            $table->index(['from_currency', 'to_currency', 'effective_from'], 'idx_exchange_rates_lookup');
        });

        // Source: CHECK (from_currency != to_currency)
        DB::statement(<<<'SQL'
            ALTER TABLE exchange_rates ADD CONSTRAINT chk_exchange_rates_from_to CHECK (from_currency != to_currency)
        SQL);
    }

    public function down(): void
    {
        Schema::table('exchange_rates', function (Blueprint $table) {
            $table->dropIndex('idx_exchange_rates_lookup');
        });
        Schema::dropIfExists('exchange_rates');
    }
};
