<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Tables that own an updated_at column (65 tables, each verified).
     */
    private function triggerTables(): array
    {
        return [
            'companies', 'branches', 'warehouses', 'settings', 'users', 'roles',
            'permissions', 'role_permissions', 'user_roles', 'employees',
            'categories', 'brands', 'manufacturers', 'units', 'taxes', 'products',
            'product_barcodes', 'product_prices', 'product_taxes', 'product_variants',
            'unit_conversions', 'batches', 'suppliers', 'supplier_products',
            'stock_levels', 'stock_adjustments', 'stock_transfers', 'stock_takes',
            'stock_count_schedules', 'purchase_orders', 'purchase_order_items',
            'purchases', 'purchase_receivings', 'purchase_returns',
            'customer_groups', 'customers', 'customer_addresses',
            'loyalty_programs', 'promotions', 'discounts',
            'gift_cards', 'store_credits', 'cash_registers', 'cash_register_sessions',
            'sales', 'sales_returns', 'payments', 'home_deliveries', 'pre_orders',
            'pre_order_items', 'kitchen_orders', 'kitchen_order_items',
            'employee_shifts', 'employee_commissions', 'expense_categories', 'expenses',
            'customer_feedback', 'notification_rules', 'dead_stock_reports',
            'receipt_templates', 'passkeys', 'password_reset_otps',
            'delivery_slots', 'warehouse_locations',
            'return_reasons',
        ];
    }

    public function up(): void
    {
        // Each trigger carries its body inline (single-statement triggers need
        // no DELIMITER handling over PDO). updated_at is set to the database
        // timestamp on every UPDATE, including raw SQL updates that bypass
        // Eloquent.
        foreach ($this->triggerTables() as $table) {
            DB::statement(
                "CREATE TRIGGER update_{$table}_updated_at BEFORE UPDATE ON {$table} FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP"
            );
        }
    }

    public function down(): void
    {
        foreach ($this->triggerTables() as $table) {
            DB::statement("DROP TRIGGER IF EXISTS update_{$table}_updated_at");
        }
    }
};
