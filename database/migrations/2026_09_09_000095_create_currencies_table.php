<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('currencies', function (Blueprint $table) {
            $table->id();
            $table->string('code', 3)->unique();
            $table->string('name', 100);
            $table->string('symbol', 10)->nullable();
            $table->integer('decimal_places')->nullable()->default(2);
            $table->boolean('is_base')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
        });

        // NOTE: source defines NO indexes on currencies ( UNIQUE on code is a
        // constraint, not a CREATE INDEX) — preserved exactly.
    }

    public function down(): void
    {
        Schema::dropIfExists('currencies');
    }
};
