<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // URL-safe company identifier for shared-mode resolution
        // (subdomain / path / login disambiguation). Globally unique: two
        // companies can share a name, never a slug.
        Schema::table('companies', function (Blueprint $table) {
            $table->string('slug', 100)->unique()->after('name');
        });
    }

    public function down(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->dropUnique(['slug']);
            $table->dropColumn('slug');
        });
    }
};
