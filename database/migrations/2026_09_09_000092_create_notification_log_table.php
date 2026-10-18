<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // NOTE: source table name is singular `notification_log` — preserved exactly.
        Schema::create('notification_log', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('rule_id')->nullable()->constrained('notification_rules')->nullOnDelete();
            $table->string('entity_type', 100)->nullable();
            $table->bigInteger('entity_id')->nullable();
            $table->text('message');
            $table->string('status', 20)->nullable()->default('sent');
            $table->timestamp('sent_at')->useCurrent()->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();

            $table->index(['company_id', 'created_at'], 'idx_notification_log_company');
            $table->index(['entity_type', 'entity_id'], 'idx_notification_log_entity');
        });

        // Source: CHECK (status IN ('sent', 'failed', 'read'))
        DB::statement(<<<'SQL'
            ALTER TABLE notification_log ADD CONSTRAINT chk_notification_log_status CHECK (status IN ('sent', 'failed', 'read'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('notification_log', function (Blueprint $table) {
            $table->dropIndex('idx_notification_log_company');
            $table->dropIndex('idx_notification_log_entity');
        });
        Schema::dropIfExists('notification_log');
    }
};
