<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->string('action', 255);
            $table->string('entity_type', 255);
            $table->bigInteger('entity_id')->nullable();
            $table->json('old_data')->nullable();
            $table->json('new_data')->nullable();
            $table->string('ip_address', 255)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();

            $table->index(['company_id', 'branch_id', 'user_id'], 'idx_audit_logs_lookup');
            $table->index(['entity_type', 'entity_id'], 'idx_audit_logs_entity');
            $table->index(['company_id', 'created_at'], 'idx_audit_logs_date');
        });
    }

    public function down(): void
    {
        Schema::table('audit_logs', function (Blueprint $table) {
            $table->dropIndex('idx_audit_logs_lookup');
            $table->dropIndex('idx_audit_logs_entity');
            $table->dropIndex('idx_audit_logs_date');
        });
        Schema::dropIfExists('audit_logs');
    }
};
