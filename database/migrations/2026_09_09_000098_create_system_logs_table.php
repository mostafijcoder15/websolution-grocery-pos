<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('system_logs', function (Blueprint $table) {
            $table->id();
            $table->string('level', 50);
            $table->text('message');
            $table->json('context')->nullable();
            $table->text('trace')->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('company_id')->nullable()->constrained('companies')->cascadeOnDelete();
            $table->timestamp('created_at')->nullable()->useCurrent();

            $table->index(['level'], 'idx_system_logs_level');
            $table->index(['company_id', 'created_at'], 'idx_system_logs_date');
        });

        // Source: CHECK (level IN ('error', 'warning', 'info', 'debug'))
        DB::statement(<<<'SQL'
            ALTER TABLE system_logs ADD CONSTRAINT chk_system_logs_level CHECK (level IN ('error', 'warning', 'info', 'debug'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('system_logs', function (Blueprint $table) {
            $table->dropIndex('idx_system_logs_level');
            $table->dropIndex('idx_system_logs_date');
        });
        Schema::dropIfExists('system_logs');
    }
};
