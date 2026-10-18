<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('type', 50);
            $table->string('channel', 20)->nullable()->default('in_app');
            $table->decimal('threshold_value', 15, 3)->nullable();
            $table->json('recipients')->nullable();
            $table->boolean('is_active')->nullable()->default(true);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();

            $table->index(['company_id'], 'idx_notification_rules_company');
        });

        // Source: CHECK (type IN ('low_stock', 'expiry_alert', 'credit_limit', 'delivery_delay', 'price_change', 'new_order'))
        DB::statement(<<<'SQL'
            ALTER TABLE notification_rules ADD CONSTRAINT chk_notification_rules_type CHECK (type IN ('low_stock', 'expiry_alert', 'credit_limit', 'delivery_delay', 'price_change', 'new_order'))
        SQL);
        // Source: CHECK (channel IN ('in_app', 'email', 'sms', 'push'))
        DB::statement(<<<'SQL'
            ALTER TABLE notification_rules ADD CONSTRAINT chk_notification_rules_channel CHECK (channel IN ('in_app', 'email', 'sms', 'push'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('notification_rules', function (Blueprint $table) {
            $table->dropIndex('idx_notification_rules_company');
        });
        Schema::dropIfExists('notification_rules');
    }
};
