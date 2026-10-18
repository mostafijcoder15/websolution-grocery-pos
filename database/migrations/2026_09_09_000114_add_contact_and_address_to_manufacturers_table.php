<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Manufacturer contact and address details use dedicated structured
        // columns (mirroring the suppliers table convention) so contact,
        // city and address remain searchable and index-friendly instead of
        // being buried in the name field or an opaque JSON blob.
        // The company-scoped name uniqueness is the final protection
        // against race conditions; application-level validation remains
        // the primary guard.
        Schema::table('manufacturers', function (Blueprint $table) {
            $table->string('contact_person', 255)->nullable()->after('name');
            $table->string('phone', 50)->nullable()->after('contact_person');
            $table->string('email', 255)->nullable()->after('phone');
            $table->string('website', 500)->nullable()->after('email');
            $table->string('address', 500)->nullable()->after('website');
            $table->string('city', 100)->nullable()->after('address');
            $table->string('state', 100)->nullable()->after('city');
            $table->string('postal_code', 20)->nullable()->after('state');
            $table->string('country', 100)->nullable()->after('postal_code');
            $table->unique(['company_id', 'name'], 'manufacturers_company_id_name_unique');
            $table->index(['company_id', 'is_active'], 'idx_manufacturers_company_active');
        });
    }

    public function down(): void
    {
        Schema::table('manufacturers', function (Blueprint $table) {
            $table->dropIndex('idx_manufacturers_company_active');
            $table->dropUnique('manufacturers_company_id_name_unique');
            $table->dropColumn(['contact_person', 'phone', 'email', 'website', 'address', 'city', 'state', 'postal_code', 'country']);
        });
    }
};
