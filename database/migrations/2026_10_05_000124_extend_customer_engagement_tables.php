<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Additive-only extension for the Customer Engagement modules
     * (Feedback, Gift Cards, Store Credits).
     *
     * No existing table or column is renamed, dropped or retyped.
     * Only new nullable columns, new indexes and widened CHECK
     * constraints (drop + re-add with the same name) are applied.
     */
    public function up(): void
    {
        Schema::table('gift_cards', function (Blueprint $table) {
            if (! Schema::hasColumn('gift_cards', 'branch_id')) {
                $table->foreignId('branch_id')->nullable()->after('company_id')->constrained('branches')->nullOnDelete();
            }
            if (! Schema::hasColumn('gift_cards', 'customer_id')) {
                $table->foreignId('customer_id')->nullable()->after('branch_id')->constrained('customers')->nullOnDelete();
            }
            if (! Schema::hasColumn('gift_cards', 'gift_card_code')) {
                $table->string('gift_card_code', 100)->nullable()->after('card_number')->unique();
            }
            if (! Schema::hasColumn('gift_cards', 'currency')) {
                $table->string('currency', 3)->nullable()->after('current_balance')->default('USD');
            }
            if (! Schema::hasColumn('gift_cards', 'notes')) {
                $table->text('notes')->nullable()->after('expires_at');
            }
            if (! Schema::hasColumn('gift_cards', 'created_by')) {
                $table->foreignId('created_by')->nullable()->after('notes')->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('gift_cards', 'updated_by')) {
                $table->foreignId('updated_by')->nullable()->after('created_by')->constrained('users')->nullOnDelete();
            }
        });

        Schema::table('gift_card_transactions', function (Blueprint $table) {
            if (! Schema::hasColumn('gift_card_transactions', 'branch_id')) {
                $table->foreignId('branch_id')->nullable()->after('company_id')->constrained('branches')->nullOnDelete();
            }
            if (! Schema::hasColumn('gift_card_transactions', 'reference_number')) {
                $table->string('reference_number', 100)->nullable()->after('balance_after');
            }
            if (! Schema::hasColumn('gift_card_transactions', 'notes')) {
                $table->text('notes')->nullable()->after('reference_note');
            }
        });

        if (! $this->indexExists('gift_card_transactions', 'uq_gctx_company_ref')) {
            Schema::table('gift_card_transactions', function (Blueprint $table) {
                $table->unique(['company_id', 'reference_number'], 'uq_gctx_company_ref');
            });
        }

        Schema::table('store_credits', function (Blueprint $table) {
            if (! Schema::hasColumn('store_credits', 'branch_id')) {
                $table->foreignId('branch_id')->nullable()->after('company_id')->constrained('branches')->nullOnDelete();
            }
            if (! Schema::hasColumn('store_credits', 'currency')) {
                $table->string('currency', 3)->nullable()->after('current_amount')->default('USD');
            }
            if (! Schema::hasColumn('store_credits', 'updated_by')) {
                $table->foreignId('updated_by')->nullable()->after('issued_by')->constrained('users')->nullOnDelete();
            }
        });

        Schema::table('store_credit_transactions', function (Blueprint $table) {
            if (! Schema::hasColumn('store_credit_transactions', 'branch_id')) {
                $table->foreignId('branch_id')->nullable()->after('company_id')->constrained('branches')->nullOnDelete();
            }
            if (! Schema::hasColumn('store_credit_transactions', 'customer_id')) {
                $table->foreignId('customer_id')->nullable()->after('store_credit_id')->constrained('customers')->nullOnDelete();
            }
            if (! Schema::hasColumn('store_credit_transactions', 'return_id')) {
                $table->foreignId('return_id')->nullable()->after('sale_id')->constrained('sales_returns')->nullOnDelete();
            }
            if (! Schema::hasColumn('store_credit_transactions', 'reference_number')) {
                $table->string('reference_number', 100)->nullable()->after('balance_after');
            }
            if (! Schema::hasColumn('store_credit_transactions', 'notes')) {
                $table->text('notes')->nullable()->after('reference_number');
            }
        });

        if (! $this->indexExists('store_credit_transactions', 'uq_sctx_company_ref')) {
            Schema::table('store_credit_transactions', function (Blueprint $table) {
                $table->unique(['company_id', 'reference_number'], 'uq_sctx_company_ref');
            });
        }

        Schema::table('customer_feedback', function (Blueprint $table) {
            if (! Schema::hasColumn('customer_feedback', 'product_id')) {
                $table->foreignId('product_id')->nullable()->after('customer_id')->constrained('products')->nullOnDelete();
            }
            if (! Schema::hasColumn('customer_feedback', 'subject')) {
                $table->string('subject', 255)->nullable()->after('feedback_type');
            }
            if (! Schema::hasColumn('customer_feedback', 'message')) {
                $table->text('message')->nullable()->after('subject');
            }
        });

        // Backfill the new message column from the legacy comment column.
        DB::table('customer_feedback')->whereNull('message')->update(['message' => DB::raw('`comment`')]);

        Schema::table('customers', function (Blueprint $table) {
            if (! Schema::hasColumn('customers', 'store_credit_balance')) {
                $table->decimal('store_credit_balance', 12, 2)->default(0)->after('current_balance');
            }
        });

        $this->replaceCheck('gift_cards', 'gift_cards_status_check', "status IN ('active', 'inactive', 'used', 'redeemed', 'expired', 'blocked')");
        $this->replaceCheck('gift_card_transactions', 'gift_card_transactions_type_check', "type IN ('issue', 'topup', 'recharge', 'redeem', 'redemption', 'refund', 'adjustment', 'expiry', 'expiry_adjustment')");
        $this->replaceCheck('store_credits', 'store_credits_status_check', "status IN ('active', 'used', 'expired', 'blocked')");
        $this->replaceCheck('store_credit_transactions', 'store_credit_transactions_type_check', "type IN ('issue', 'credit_added', 'return_credit', 'adjustment', 'redeem', 'credit_used', 'reversal', 'expire', 'expiry')");
        $this->replaceCheck('customer_feedback', 'chk_customer_feedback_status', "status IN ('open', 'pending', 'reviewed', 'responded', 'resolved', 'rejected', 'closed')");
        $this->replaceCheck('customer_feedback', 'chk_customer_feedback_type', "feedback_type IN ('service', 'product', 'delivery', 'overall', 'branch', 'experience', 'staff', 'order')");
    }

    public function down(): void
    {
        $this->replaceCheck('gift_cards', 'gift_cards_status_check', "status IN ('active', 'used', 'expired', 'blocked')");
        $this->replaceCheck('gift_card_transactions', 'gift_card_transactions_type_check', "type IN ('issue', 'redeem', 'topup', 'refund', 'expiry_adjustment')");
        $this->replaceCheck('store_credits', 'store_credits_status_check', "status IN ('active', 'used', 'expired')");
        $this->replaceCheck('store_credit_transactions', 'store_credit_transactions_type_check', "type IN ('issue', 'redeem', 'expire')");
        $this->replaceCheck('customer_feedback', 'chk_customer_feedback_status', "status IN ('open', 'responded', 'closed')");
        $this->replaceCheck('customer_feedback', 'chk_customer_feedback_type', "feedback_type IN ('service', 'product', 'delivery', 'overall')");

        Schema::table('customers', function (Blueprint $table) {
            if (Schema::hasColumn('customers', 'store_credit_balance')) {
                $table->dropColumn('store_credit_balance');
            }
        });

        Schema::table('customer_feedback', function (Blueprint $table) {
            if (Schema::hasColumn('customer_feedback', 'message')) {
                $table->dropColumn('message');
            }
            if (Schema::hasColumn('customer_feedback', 'subject')) {
                $table->dropColumn('subject');
            }
            if (Schema::hasColumn('customer_feedback', 'product_id')) {
                $table->dropConstrainedForeignId('product_id');
            }
        });

        if ($this->indexExists('store_credit_transactions', 'uq_sctx_company_ref')) {
            Schema::table('store_credit_transactions', function (Blueprint $table) {
                $table->dropUnique('uq_sctx_company_ref');
            });
        }

        Schema::table('store_credit_transactions', function (Blueprint $table) {
            foreach (['notes', 'reference_number', 'return_id', 'customer_id', 'branch_id'] as $column) {
                if (Schema::hasColumn('store_credit_transactions', $column)) {
                    if (in_array($column, ['return_id', 'customer_id', 'branch_id'], true)) {
                        $table->dropConstrainedForeignId($column);
                    } else {
                        $table->dropColumn($column);
                    }
                }
            }
        });

        Schema::table('store_credits', function (Blueprint $table) {
            if (Schema::hasColumn('store_credits', 'updated_by')) {
                $table->dropConstrainedForeignId('updated_by');
            }
            if (Schema::hasColumn('store_credits', 'currency')) {
                $table->dropColumn('currency');
            }
            if (Schema::hasColumn('store_credits', 'branch_id')) {
                $table->dropConstrainedForeignId('branch_id');
            }
        });

        if ($this->indexExists('gift_card_transactions', 'uq_gctx_company_ref')) {
            Schema::table('gift_card_transactions', function (Blueprint $table) {
                $table->dropUnique('uq_gctx_company_ref');
            });
        }

        Schema::table('gift_card_transactions', function (Blueprint $table) {
            foreach (['notes', 'reference_number', 'branch_id'] as $column) {
                if (Schema::hasColumn('gift_card_transactions', $column)) {
                    if ($column === 'branch_id') {
                        $table->dropConstrainedForeignId($column);
                    } else {
                        $table->dropColumn($column);
                    }
                }
            }
        });

        Schema::table('gift_cards', function (Blueprint $table) {
            foreach (['updated_by', 'created_by'] as $column) {
                if (Schema::hasColumn('gift_cards', $column)) {
                    $table->dropConstrainedForeignId($column);
                }
            }
            if (Schema::hasColumn('gift_cards', 'notes')) {
                $table->dropColumn('notes');
            }
            if (Schema::hasColumn('gift_cards', 'currency')) {
                $table->dropColumn('currency');
            }
            if (Schema::hasColumn('gift_cards', 'gift_card_code')) {
                $table->dropColumn('gift_card_code');
            }
            if (Schema::hasColumn('gift_cards', 'customer_id')) {
                $table->dropConstrainedForeignId('customer_id');
            }
            if (Schema::hasColumn('gift_cards', 'branch_id')) {
                $table->dropConstrainedForeignId('branch_id');
            }
        });
    }

    private function replaceCheck(string $table, string $constraint, string $expression): void
    {
        if (DB::getDriverName() !== 'mysql') {
            return;
        }

        try {
            DB::statement("ALTER TABLE `{$table}` DROP CHECK `{$constraint}`");
        } catch (Throwable) {
            // Constraint may not exist (e.g. partial migrate) — continue.
        }

        DB::statement("ALTER TABLE `{$table}` ADD CONSTRAINT `{$constraint}` CHECK ({$expression})");
    }

    private function indexExists(string $table, string $index): bool
    {
        try {
            foreach (Schema::getIndexes($table) as $existing) {
                if (($existing['name'] ?? null) === $index) {
                    return true;
                }
            }
        } catch (Throwable) {
            return false;
        }

        return false;
    }
};
