<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Cross-tenant hardening for the auth boundary: a user of Company A
        // must not be assignable a role of Company B. The composite FKs make
        // user_id <=> company_id and role_id <=> company_id tenant-consistent
        // at the database level (requires the supporting unique keys below;
        // InnoDB FKs need the referenced columns indexed as a leftmost prefix).
        Schema::table('users', function (Blueprint $table) {
            $table->unique(['id', 'company_id'], 'uq_users_id_company');
        });
        Schema::table('roles', function (Blueprint $table) {
            $table->unique(['id', 'company_id'], 'uq_roles_id_company');
        });

        Schema::table('user_roles', function (Blueprint $table) {
            $table->unsignedBigInteger('company_id')->nullable()->after('role_id');
        });

        // Backfill from the owning user (safe on empty tables: zero rows).
        DB::statement('UPDATE user_roles ur JOIN users u ON u.id = ur.user_id SET ur.company_id = u.company_id');

        DB::statement('ALTER TABLE user_roles MODIFY COLUMN company_id BIGINT UNSIGNED NOT NULL');

        Schema::table('user_roles', function (Blueprint $table) {
            $table->dropForeign(['user_id']);
            $table->dropForeign(['role_id']);
        });

        DB::statement('ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_user_company FOREIGN KEY (user_id, company_id) REFERENCES users (id, company_id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_role_company FOREIGN KEY (role_id, company_id) REFERENCES roles (id, company_id) ON DELETE CASCADE');

        Schema::table('user_roles', function (Blueprint $table) {
            $table->index(['company_id'], 'idx_user_roles_company');
        });
    }

    public function down(): void
    {
        Schema::table('user_roles', function (Blueprint $table) {
            $table->dropIndex('idx_user_roles_company');
        });
        DB::statement('ALTER TABLE user_roles DROP FOREIGN KEY fk_user_roles_user_company');
        DB::statement('ALTER TABLE user_roles DROP FOREIGN KEY fk_user_roles_role_company');
        Schema::table('user_roles', function (Blueprint $table) {
            $table->foreign('user_id', 'user_roles_user_id_foreign')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('role_id', 'user_roles_role_id_foreign')->references('id')->on('roles')->cascadeOnDelete();
            $table->dropColumn('company_id');
        });
        Schema::table('roles', function (Blueprint $table) {
            $table->dropUnique('uq_roles_id_company');
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique('uq_users_id_company');
        });
    }
};
