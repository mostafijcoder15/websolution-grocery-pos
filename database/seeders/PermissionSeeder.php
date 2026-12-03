<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Permission;
use App\Rbac\PermissionCatalog;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class PermissionSeeder extends Seeder
{
    /**
     * Synchronize the system permission catalog.
     *
     * Idempotent: safe to run multiple times. Only additive for role
     * assignments (syncWithoutDetaching) so customizations are never
     * wiped by re-seeding.
     */
    public function run(): void
    {
        DB::transaction(function (): void {
            $permissions = [];

            foreach (PermissionCatalog::groups() as $group) {
                foreach ($group['permissions'] as $entry) {
                    $permissions[$entry['slug']] = Permission::query()->updateOrCreate(
                        ['slug' => $entry['slug']],
                        ['name' => $entry['name'], 'group' => $group['group']],
                    );
                }
            }

            foreach (Company::query()->get(['id']) as $company) {
                $this->grantDefaults($company->id, $permissions);
            }
        });
    }

    /** @param array<string, Permission> $permissions */
    private function grantDefaults(int $companyId, array $permissions): void
    {
        $roles = DB::table('roles')
            ->where('company_id', $companyId)
            ->where('is_system', true)
            ->get(['id', 'slug']);

        $allIds = collect($permissions)->map->id->all();

        foreach ($roles as $role) {
            $ids = match ($role->slug) {
                'admin' => $allIds,
                'manager' => $this->slugsToIds($permissions, [
                    'dashboard.view', 'branches.view', 'branches.create', 'branches.update', 'warehouses.view', 'warehouses.create', 'warehouses.update', 'users.view', 'currencies.view',
                    'categories.view', 'categories.create', 'categories.update', 'categories.delete', 'categories.status',
                    'brands.view', 'brands.create', 'brands.update', 'brands.delete', 'brands.status',
                    'manufacturers.view', 'manufacturers.create', 'manufacturers.update', 'manufacturers.delete', 'manufacturers.status',
                    'units.view', 'units.create', 'units.update', 'units.delete', 'units.status',
                    'unit_conversions.view', 'unit_conversions.create', 'unit_conversions.update', 'unit_conversions.delete',
                    'taxes.view', 'taxes.create', 'taxes.update', 'taxes.delete', 'taxes.status', 'taxes.assign',
                    'products.view', 'products.create', 'products.update', 'products.delete', 'products.status', 'products.restore',
                    'product_prices.view', 'product_prices.create', 'product_prices.update', 'product_prices.delete', 'product_prices.approve',
                    'promotions.view', 'promotions.create', 'promotions.update', 'promotions.delete', 'promotions.status',
                    'discounts.view', 'discounts.create', 'discounts.update', 'discounts.delete', 'discounts.status', 'discounts.assign',
                    'coupons.view', 'coupons.create', 'coupons.update', 'coupons.delete',
                    'loyalty.view', 'loyalty.manage', 'loyalty.adjust',
                    'suppliers.view', 'suppliers.create', 'suppliers.update', 'suppliers.delete', 'suppliers.status', 'suppliers.assign_products',
                    'purchase_orders.view', 'purchase_orders.create', 'purchase_orders.update', 'purchase_orders.delete', 'purchase_orders.status',
                    'purchases.view', 'purchases.create', 'purchases.update', 'purchases.delete', 'purchases.pay', 'purchases.returns', 'purchases.receive', 'purchases.view_reports', 'purchases.export', 'products.view_reports', 'products.export', 'customers.view_reports', 'customers.export', 'suppliers.view_reports', 'suppliers.export', 'dead_stock.view_reports', 'dead_stock.export_reports', 'sales.profit_loss', 'sales.payments_report', 'sales.payments_export',
                    'stock.view',
                    'stock_in.view', 'stock_in.create', 'stock_in.post', 'stock_in.cancel', 'stock_in.delete',
                    'stock_out.view', 'stock_out.create', 'stock_out.confirm', 'stock_out.cancel', 'stock_out.delete',
                    'stock_adjustments.view', 'stock_adjustments.create', 'stock_adjustments.approve', 'stock_adjustments.cancel', 'stock_adjustments.delete',
                    'stock_transfers.view', 'stock_transfers.create', 'stock_transfers.update', 'stock_transfers.dispatch', 'stock_transfers.receive', 'stock_transfers.cancel', 'stock_transfers.delete',
                    'stock_takes.view', 'stock_takes.create', 'stock_takes.count', 'stock_takes.approve', 'stock_takes.cancel', 'stock_takes.delete',
                    'stock_movements.view', 'stock_movements.export',
                    'dead_stock.view', 'dead_stock.generate', 'dead_stock.resolve', 'dead_stock.export',
                    'batches.view', 'batches.update', 'batches.qc', 'batches.status', 'batches.export',
                    'customer_groups.view', 'customer_groups.create', 'customer_groups.update', 'customer_groups.delete', 'customer_groups.status',
                    'feedback.view', 'feedback.create', 'feedback.update', 'feedback.reply', 'feedback.delete',
                    'gift_cards.view', 'gift_cards.create', 'gift_cards.update', 'gift_cards.issue', 'gift_cards.recharge', 'gift_cards.redeem', 'gift_cards.block', 'gift_cards.refund', 'gift_cards.delete',
                    'store_credits.view', 'store_credits.create', 'store_credits.adjust', 'store_credits.use', 'store_credits.refund', 'store_credits.delete',
                    'customers.view', 'customers.create', 'customers.update', 'customers.delete', 'customers.status', 'customers.pay',
                    'pos.view', 'pos.create', 'pos.discount', 'pos.discount_unlimited', 'pos.change_price', 'pos.create_due', 'pos.hold_sale', 'pos.view_held_sales', 'pos.cancel_sale', 'pos.reprint_receipt', 'pos.refund', 'pos.view_sales',
                    'sales.view', 'sales.cancel', 'sales.payment', 'sales.return', 'sales.refund', 'sales.export', 'sales.view_reports', 'sales.quotation', 'sales.quotation_convert', 'sales.approve_return',
                    'return_reasons.view', 'return_reasons.create', 'return_reasons.update', 'return_reasons.delete',
                    'expenses.view', 'expenses.create', 'expenses.update', 'expenses.delete', 'expenses.submit', 'expenses.approve', 'expenses.view_reports', 'expenses.export',
                    'expense_categories.view', 'expense_categories.create', 'expense_categories.update', 'expense_categories.delete',
                    'employees.view', 'employees.create', 'employees.update', 'employees.delete',
                    'commissions.view', 'commissions.create', 'commissions.update', 'commissions.delete', 'commissions.approve', 'commissions.pay', 'commissions.export',
                    'cash_registers.view', 'cash_registers.create', 'cash_registers.update', 'cash_registers.delete',
                    'register_sessions.view', 'register_sessions.open', 'register_sessions.move', 'register_sessions.close',
                ]),
                'cashier' => $this->slugsToIds($permissions, ['dashboard.view', 'customers.view', 'customers.pay', 'gift_cards.view', 'store_credits.view', 'pos.view', 'pos.create', 'pos.hold_sale', 'pos.view_held_sales', 'pos.reprint_receipt', 'pos.view_sales', 'sales.view', 'sales.return']),
                default => [],
            };

            if ($ids === []) {
                continue;
            }

            DB::table('role_permissions')->upsert(
                array_map(fn (int $id): array => ['role_id' => $role->id, 'permission_id' => $id], $ids),
                ['role_id', 'permission_id'],
            );
        }
    }

    /** @param array<string, Permission> $permissions @param array<int, string> $slugs @return array<int, int> */
    private function slugsToIds(array $permissions, array $slugs): array
    {
        $ids = [];

        foreach ($slugs as $slug) {
            if (isset($permissions[$slug])) {
                $ids[] = $permissions[$slug]->id;
            }
        }

        return $ids;
    }
}
