<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_barcodes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('code', 255);
            $table->string('type', 20)->nullable()->default('primary');
            $table->foreignId('unit_id')->nullable()->constrained()->nullOnDelete();
            $table->boolean('is_primary')->nullable()->default(false);
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->unique(['product_id', 'code']);
            $table->index(['product_id'], 'idx_product_barcodes_product');
            // Virtual generated columns emulate active-only uniqueness (MySQL
            // UNIQUE permits multiple NULLs, so inactive rows stay unrestricted).
            $table->string('code_active', 255)->nullable()->virtualAs('IF(is_active, code, NULL)');
            $table->unsignedBigInteger('primary_product')->nullable()->virtualAs('IF(is_primary AND is_active, product_id, NULL)');
        });

        // CHECK constraint (enforced on MySQL 8.0.16+).
        DB::statement("ALTER TABLE product_barcodes ADD CONSTRAINT product_barcodes_type_check CHECK (type IN ('primary', 'supplier', 'internal', 'plu', 'carton'))");

        // BTREE index on product_barcodes(code) for code search (same name).
        DB::statement('CREATE INDEX idx_product_barcodes_code_trgm ON product_barcodes (code)');

        // UNIQUE on the generated columns above (one active code per scope,
        // one primary barcode per product).
        DB::statement('CREATE UNIQUE INDEX uq_product_barcodes_active_code ON product_barcodes (code_active)');
        DB::statement('CREATE UNIQUE INDEX uq_product_barcodes_primary ON product_barcodes (primary_product)');
    }

    public function down(): void
    {
        Schema::dropIfExists('product_barcodes');
    }
};
