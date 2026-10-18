<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_addresses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->string('label', 50)->nullable()->default('home');
            $table->text('address_line1');
            $table->text('address_line2')->nullable();
            $table->string('city', 100)->nullable();
            $table->string('state', 100)->nullable();
            $table->string('postal_code', 20)->nullable();
            $table->string('country', 100)->nullable()->default('US');
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('contact_name', 255)->nullable();
            $table->boolean('is_default')->nullable()->default(false);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();
            $table->index(['customer_id'], 'idx_customer_addresses_customer');
        });

        // CHECK (label IN ('home', 'office', 'other'))
        DB::statement("ALTER TABLE customer_addresses ADD CONSTRAINT customer_addresses_label_check CHECK (label IN ('home', 'office', 'other'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_addresses');
    }
};
