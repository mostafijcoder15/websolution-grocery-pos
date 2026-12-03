<?php

namespace App\Rbac;

/**
 * Single source of truth for the permission catalog.
 *
 * Permissions are system-managed (seeded, never user-created) and grouped
 * by the business modules that actually exist in the application. Only
 * slugs listed here can ever be assigned to a role, so permission IDs
 * coming from the browser are always validated against this catalog.
 *
 * @return array<int, array{group: string, label: string, permissions: array<int, array{slug: string, name: string, description: string}>}>
 */
final class PermissionCatalog
{
    public static function groups(): array
    {
        return [
            self::group('dashboard', 'Dashboard', [
                ['dashboard.view', 'View Dashboard', 'Access the main dashboard and operational overview.'],
            ]),
            self::group('companies', 'Companies', [
                ['companies.view', 'View Companies', 'View company profiles and settings.'],
                ['companies.create', 'Create Companies', 'Register new companies in the system.'],
                ['companies.update', 'Update Companies', 'Edit company details, domains and status.'],
                ['company.access_all_branches', 'Access All Branches', 'Bypass POS and report branch restrictions to see every branch of the company.'],
            ]),
            self::group('branches', 'Branches', [
                ['branches.view', 'View Branches', 'View branch profiles and operating status.'],
                ['branches.create', 'Create Branches', 'Open new branches for a company.'],
                ['branches.update', 'Update Branches', 'Edit branch details, managers and hours.'],
            ]),
            self::group('warehouses', 'Warehouses', [
                ['warehouses.view', 'View Warehouses', 'View warehouses and storage locations.'],
                ['warehouses.create', 'Create Warehouses', 'Add warehouses and locations.'],
                ['warehouses.update', 'Update Warehouses', 'Edit warehouses, defaults and status.'],
            ]),
            self::group('users', 'Users', [
                ['users.view', 'View Users', 'View staff accounts and access details.'],
                ['users.create', 'Create Users', 'Create staff login accounts.'],
                ['users.update', 'Update Users', 'Edit profiles, roles and branch assignment.'],
                ['users.delete', 'Delete Users', 'Soft-delete staff accounts (history preserved).'],
                ['users.status', 'Activate / Deactivate Users', 'Change account access status.'],
                ['users.reset_password', 'Reset Passwords', 'Reset passwords for staff accounts.'],
            ]),
            self::group('roles', 'Roles & Permissions', [
                ['roles.view', 'View Roles', 'View roles, permissions and assignments.'],
                ['roles.create', 'Create Roles', 'Create roles and duplicate existing ones.'],
                ['roles.update', 'Update Roles', 'Edit roles and assign permissions.'],
                ['roles.delete', 'Delete Roles', 'Delete custom roles without assigned users.'],
                ['roles.assign_users', 'Assign Users to Roles', 'Attach or detach users from roles.'],
            ]),
            self::group('currencies', 'Currencies', [
                ['currencies.view', 'View Currencies', 'View currencies and exchange rates.'],
                ['currencies.create', 'Create Currencies', 'Add new currencies.'],
                ['currencies.update', 'Update Currencies', 'Edit currencies and base currency.'],
                ['currencies.delete', 'Delete Currencies', 'Remove unused currencies.'],
            ]),
            self::group('categories', 'Categories', [
                ['categories.view', 'View Categories', 'View product categories and hierarchy.'],
                ['categories.create', 'Create Categories', 'Create product categories.'],
                ['categories.update', 'Update Categories', 'Edit categories, hierarchy and status.'],
                ['categories.delete', 'Delete Categories', 'Delete categories without children or products.'],
                ['categories.status', 'Change Category Status', 'Activate or deactivate categories.'],
            ]),
            self::group('brands', 'Brands', [
                ['brands.view', 'View Brands', 'View product brands and logos.'],
                ['brands.create', 'Create Brands', 'Create product brands.'],
                ['brands.update', 'Update Brands', 'Edit brands, logos and status.'],
                ['brands.delete', 'Delete Brands', 'Delete brands without associated products.'],
                ['brands.status', 'Change Brand Status', 'Activate or deactivate brands.'],
            ]),
            self::group('manufacturers', 'Manufacturers', [
                ['manufacturers.view', 'View Manufacturers', 'View product manufacturers and contacts.'],
                ['manufacturers.create', 'Create Manufacturers', 'Create product manufacturers.'],
                ['manufacturers.update', 'Update Manufacturers', 'Edit manufacturers, contacts and status.'],
                ['manufacturers.delete', 'Delete Manufacturers', 'Delete manufacturers without associated products.'],
                ['manufacturers.status', 'Change Manufacturer Status', 'Activate or deactivate manufacturers.'],
            ]),
            self::group('units', 'Units', [
                ['units.view', 'View Units', 'View measurement units and base types.'],
                ['units.create', 'Create Units', 'Create measurement units.'],
                ['units.update', 'Update Units', 'Edit units, precision and status.'],
                ['units.delete', 'Delete Units', 'Delete units without product or conversion usage.'],
                ['units.status', 'Change Unit Status', 'Activate or deactivate units.'],
            ]),
            self::group('unit_conversions', 'Unit Conversions', [
                ['unit_conversions.view', 'View Conversions', 'View unit conversion rules.'],
                ['unit_conversions.create', 'Create Conversions', 'Create company and product conversion rules.'],
                ['unit_conversions.update', 'Update Conversions', 'Edit conversion factors and scope.'],
                ['unit_conversions.delete', 'Delete Conversions', 'Delete unused conversion rules.'],
            ]),
            self::group('taxes', 'Taxes', [
                ['taxes.view', 'View Taxes', 'View company tax rates and assignments.'],
                ['taxes.create', 'Create Taxes', 'Create percentage and fixed taxes.'],
                ['taxes.update', 'Update Taxes', 'Edit tax details and rates.'],
                ['taxes.delete', 'Delete Taxes', 'Delete taxes that are not protected by financial history.'],
                ['taxes.status', 'Change Tax Status', 'Activate or deactivate taxes.'],
                ['taxes.assign', 'Assign Tax Products', 'Assign products to taxes.'],
            ]),
            self::group('products', 'Products', [
                ['products.view', 'View Products', 'View product catalog, pricing and stock info.'],
                ['products.create', 'Create Products', 'Create grocery products with pricing and attributes.'],
                ['products.update', 'Update Products', 'Edit product details, pricing and attributes.'],
                ['products.delete', 'Archive Products', 'Archive products without sales history.'],
                ['products.status', 'Change Product Status', 'Activate or deactivate products.'],
                ['products.restore', 'Restore Products', 'Restore archived products.'],
                ['products.view_reports', 'View Product Reports', 'Access product performance, margin and category rollups.'],
                ['products.export', 'Export Product Reports', 'Export the filtered product performance report to CSV.'],
            ]),
            self::group('product_prices', 'Product Pricing', [
                ['product_prices.view', 'View Product Pricing', 'View retail, wholesale and branch prices with history.'],
                ['product_prices.create', 'Create Product Prices', 'Create retail, wholesale and branch price entries.'],
                ['product_prices.update', 'Update Product Prices', 'Edit price entries, dates and status.'],
                ['product_prices.delete', 'Delete Product Prices', 'Delete draft or rejected price entries.'],
                ['product_prices.approve', 'Approve Product Prices', 'Approve or reject pending price entries.'],
            ]),
            self::group('promotions', 'Promotions', [
                ['promotions.view', 'View Promotions', 'View active and scheduled promotions.'],
                ['promotions.create', 'Create Promotions', 'Create percentage, fixed, BXGY and promotional price campaigns.'],
                ['promotions.update', 'Update Promotions', 'Edit promotion rules, dates and targets.'],
                ['promotions.delete', 'Delete Promotions', 'Remove promotions without redemption history.'],
                ['promotions.status', 'Change Promotion Status', 'Activate or deactivate promotions.'],
            ]),
            self::group('discounts', 'Discounts', [
                ['discounts.view', 'View Discounts', 'View percentage, fixed, bundle and buy X get Y discounts.'],
                ['discounts.create', 'Create Discounts', 'Create discounts with validity windows and usage limits.'],
                ['discounts.update', 'Update Discounts', 'Edit discount rules, limits and targeted items.'],
                ['discounts.delete', 'Delete Discounts', 'Remove discounts without usage history.'],
                ['discounts.status', 'Change Discount Status', 'Activate or deactivate discounts.'],
                ['discounts.assign', 'Assign Discount Targets', 'Choose the products, categories or customers a discount applies to.'],
            ]),
            self::group('loyalty', 'Loyalty', [
                ['loyalty.view', 'View Loyalty', 'View loyalty programs and member point balances.'],
                ['loyalty.manage', 'Manage Loyalty Programs', 'Create and edit earn and redemption rates.'],
                ['loyalty.adjust', 'Adjust Loyalty Points', 'Grant, deduct or expire points on a member account.'],
            ]),
            self::group('coupons', 'Coupons', [
                ['coupons.view', 'View Coupons', 'View single-use coupon codes and their discounts.'],
                ['coupons.create', 'Create Coupons', 'Issue coupon codes linked to a discount.'],
                ['coupons.update', 'Update Coupons', 'Re-issue or reset a used coupon.'],
                ['coupons.delete', 'Delete Coupons', 'Remove unused coupons.'],
            ]),
            self::group('suppliers', 'Suppliers', [
                ['suppliers.view', 'View Suppliers', 'View suppliers, linked products and ledger.'],
                ['suppliers.create', 'Create Suppliers', 'Add suppliers with opening balances.'],
                ['suppliers.update', 'Update Suppliers', 'Edit supplier details, contacts and terms.'],
                ['suppliers.delete', 'Delete Suppliers', 'Delete suppliers without linked business records.'],
                ['suppliers.status', 'Change Supplier Status', 'Activate or deactivate suppliers.'],
                ['suppliers.assign_products', 'Manage Supplier Products', 'Link products, costs and preferred suppliers.'],
                ['suppliers.view_reports', 'View Supplier Reports', 'Access supplier spend, ageing, payments and outstanding balance reports.'],
                ['suppliers.export', 'Export Supplier Reports', 'Export the filtered supplier report to CSV.'],
            ]),
            self::group('purchase_orders', 'Purchase Orders', [
                ['purchase_orders.view', 'View Purchase Orders', 'View purchase orders, items and receiving progress.'],
                ['purchase_orders.create', 'Create Purchase Orders', 'Create draft purchase orders with items.'],
                ['purchase_orders.update', 'Update Purchase Orders', 'Edit draft orders, items and totals.'],
                ['purchase_orders.delete', 'Delete Purchase Orders', 'Delete draft purchase orders.'],
                ['purchase_orders.status', 'Manage Order Status', 'Send, confirm and cancel purchase orders.'],
            ]),
            self::group('purchases', 'Purchases', [
                ['purchases.view', 'View Purchases', 'View purchase invoices, payments and returns.'],
                ['purchases.create', 'Create Purchases', 'Create purchase invoices with items.'],
                ['purchases.update', 'Update Purchases', 'Edit unpaid purchases without returns.'],
                ['purchases.delete', 'Cancel Purchases', 'Cancel unpaid purchases without returns.'],
                ['purchases.pay', 'Record Supplier Payments', 'Record payments against purchase dues.'],
                ['purchases.returns', 'Manage Purchase Returns', 'Create and cancel purchase returns.'],
                ['purchases.receive', 'Purchase Receiving', 'Receive purchase lines into warehouse stock with batches.'],
                ['purchases.view_reports', 'View Purchase Reports', 'Access purchase summaries, supplier and product breakdowns.'],
                ['purchases.export', 'Export Purchase Reports', 'Export the filtered purchases report to CSV.'],
            ]),
            self::group('stock', 'Stock Overview', [
                ['stock.view', 'View Stock Overview', 'View stock levels by product and warehouse with low, out and expiring alerts.'],
            ]),
            self::group('stock_adjustments', 'Stock Adjustments', [
                ['stock_adjustments.view', 'View Adjustments', 'View manual, damage and expiry stock adjustments.'],
                ['stock_adjustments.create', 'Create Adjustments', 'Create draft stock adjustments with items.'],
                ['stock_adjustments.approve', 'Approve Adjustments', 'Confirm drafts and apply them to warehouse stock.'],
                ['stock_adjustments.cancel', 'Cancel Adjustments', 'Cancel confirmed adjustments with reversing stock movements.'],
                ['stock_adjustments.delete', 'Delete Adjustments', 'Delete draft adjustments that were never applied.'],
            ]),
            self::group('stock_transfers', 'Stock Transfers', [
                ['stock_transfers.view', 'View Transfers', 'View warehouse stock transfers and receiving progress.'],
                ['stock_transfers.create', 'Create Transfers', 'Create draft transfer requests with items.'],
                ['stock_transfers.update', 'Update Transfers', 'Edit draft transfers before dispatch.'],
                ['stock_transfers.dispatch', 'Dispatch Transfers', 'Dispatch drafts and deduct source warehouse stock.'],
                ['stock_transfers.receive', 'Receive Transfers', 'Receive full or partial quantities at the destination.'],
                ['stock_transfers.cancel', 'Cancel Transfers', 'Cancel drafts or return in-transit stock to source.'],
                ['stock_transfers.delete', 'Delete Transfers', 'Delete draft transfers that were never dispatched.'],
            ]),
            self::group('stock_in', 'Stock In', [
                ['stock_in.view', 'View Stock In', 'View direct stock-in entries without purchase.'],
                ['stock_in.create', 'Create Stock In', 'Draft direct stock-in entries with batches.'],
                ['stock_in.post', 'Post Stock In', 'Post drafts and apply them to warehouse stock.'],
                ['stock_in.cancel', 'Cancel Stock In', 'Cancel posted entries with reversing stock movements.'],
                ['stock_in.delete', 'Delete Stock In', 'Delete draft stock-in entries that were never posted.'],
            ]),
            self::group('stock_out', 'Stock Out', [
                ['stock_out.view', 'View Stock Out', 'View manual inventory issue entries without sales.'],
                ['stock_out.create', 'Create Stock Out', 'Draft manual stock-out entries with batches.'],
                ['stock_out.confirm', 'Confirm Stock Out', 'Confirm drafts and deduct warehouse stock.'],
                ['stock_out.cancel', 'Cancel Stock Out', 'Cancel confirmed entries with reversing stock movements.'],
                ['stock_out.delete', 'Delete Stock Out', 'Delete draft stock-out entries that were never confirmed.'],
            ]),
            self::group('stock_movements', 'Stock Movements', [
                ['stock_movements.view', 'View Stock Movements', 'View the append-only stock movement audit trail by product, warehouse and reference.'],
                ['stock_movements.export', 'Export Stock Movements', 'Export the filtered stock movement history to CSV.'],
            ]),
            self::group('dead_stock', 'Dead Stock', [
                ['dead_stock.view', 'View Dead Stock', 'View slow-moving, obsolete and expired stock reports.'],
                ['dead_stock.generate', 'Generate Dead Stock Reports', 'Run dead stock detection snapshots from live stock levels.'],
                ['dead_stock.resolve', 'Resolve Dead Stock', 'Record clearance actions on dead stock lines.'],
                ['dead_stock.export', 'Export Dead Stock', 'Export the filtered dead stock report to CSV.'],
                ['dead_stock.view_reports', 'View Dead Stock Valuation', 'Access the live dead stock valuation report with inactivity periods.'],
                ['dead_stock.export_reports', 'Export Dead Stock Valuation', 'Export the live dead stock valuation report to CSV.'],
            ]),
            self::group('stock_takes', 'Stock Takes', [
                ['stock_takes.view', 'View Stock Takes', 'View stock takes, counts and variances.'],
                ['stock_takes.create', 'Create Stock Takes', 'Start stock takes with system quantity snapshots.'],
                ['stock_takes.count', 'Count Stock Takes', 'Enter physical counts and submit takes for approval.'],
                ['stock_takes.approve', 'Approve Stock Takes', 'Approve takes and apply variances to stock.'],
                ['stock_takes.cancel', 'Cancel Stock Takes', 'Cancel open takes without touching stock.'],
                ['stock_takes.delete', 'Delete Stock Takes', 'Delete unapproved stock takes.'],
            ]),
            self::group('batches', 'Batches', [
                ['batches.view', 'View Batches', 'View traceable batches by product and warehouse with expiry and QC state.'],
                ['batches.update', 'Update Batches', 'Edit batch storage, dates and supplier traceability.'],
                ['batches.qc', 'Manage Batch QC', 'Pass or fail batches on quality inspection.'],
                ['batches.status', 'Change Batch Status', 'Mark batches expired or written off.'],
                ['batches.export', 'Export Expiry Tracking', 'Export the filtered expiry tracking report to CSV.'],
            ]),
            self::group('customer_groups', 'Customer Groups', [
                ['customer_groups.view', 'View Customer Groups', 'View customer pricing and discount groups.'],
                ['customer_groups.create', 'Create Customer Groups', 'Create discount groups for customer classification.'],
                ['customer_groups.update', 'Update Customer Groups', 'Edit groups, discounts and default assignment.'],
                ['customer_groups.delete', 'Delete Customer Groups', 'Delete groups without assigned customers.'],
                ['customer_groups.status', 'Change Group Status', 'Activate or deactivate customer groups.'],
            ]),
            self::group('customers', 'Customers', [
                ['customers.view', 'View Customers', 'View customers, addresses and ledger.'],
                ['customers.create', 'Create Customers', 'Add customers with opening balances.'],
                ['customers.update', 'Update Customers', 'Edit customer details, groups and terms.'],
                ['customers.delete', 'Delete Customers', 'Soft-delete customers without sales history.'],
                ['customers.status', 'Change Customer Status', 'Activate or deactivate customers.'],
                ['customers.pay', 'Collect Customer Payments', 'Collect due payments and allocate them to sales.'],
                ['customers.view_reports', 'View Customer Reports', 'Access customer performance, collections and outstanding balances.'],
                ['customers.export', 'Export Customer Reports', 'Export the filtered customer report to CSV.'],
            ]),
            self::group('feedback', 'Customer Feedback', [
                ['feedback.view', 'View Feedback', 'View customer feedback, ratings and replies.'],
                ['feedback.create', 'Create Feedback', 'Submit customer feedback on behalf of customers.'],
                ['feedback.update', 'Update Feedback', 'Edit feedback details and change status.'],
                ['feedback.reply', 'Reply to Feedback', 'Reply to customer feedback and resolve it.'],
                ['feedback.delete', 'Delete Feedback', 'Delete feedback records where allowed.'],
            ]),
            self::group('gift_cards', 'Gift Cards', [
                ['gift_cards.view', 'View Gift Cards', 'View gift cards, balances and transaction ledgers.'],
                ['gift_cards.create', 'Create Gift Cards', 'Create gift card records.'],
                ['gift_cards.update', 'Update Gift Cards', 'Edit gift card details and expiry.'],
                ['gift_cards.issue', 'Issue Gift Cards', 'Issue new gift cards to customers.'],
                ['gift_cards.recharge', 'Recharge Gift Cards', 'Top up gift card balances.'],
                ['gift_cards.redeem', 'Redeem Gift Cards', 'Redeem gift cards against POS sales.'],
                ['gift_cards.block', 'Block / Unblock Gift Cards', 'Block or unblock gift cards.'],
                ['gift_cards.refund', 'Refund Gift Cards', 'Refund redeemed amounts back to gift cards.'],
                ['gift_cards.delete', 'Delete Gift Cards', 'Delete unused gift cards without transactions.'],
            ]),
            self::group('store_credits', 'Store Credits', [
                ['store_credits.view', 'View Store Credits', 'View customer store credit wallets and ledgers.'],
                ['store_credits.create', 'Create Store Credits', 'Issue store credit to customers.'],
                ['store_credits.adjust', 'Adjust Store Credits', 'Manually adjust customer store credit balances.'],
                ['store_credits.use', 'Use Store Credits', 'Apply store credit against POS sales.'],
                ['store_credits.refund', 'Refund to Store Credit', 'Refund sales returns as store credit.'],
                ['store_credits.delete', 'Delete Store Credits', 'Delete unused store credit records.'],
            ]),
            self::group('sales', 'Sales Management', [
                ['sales.view', 'View Sales', 'View all sales, sale details and payment history.'],
                ['sales.cancel', 'Cancel Sales', 'Cancel completed sales with stock and payment reversal.'],
                ['sales.payment', 'Collect Sale Due Payments', 'Record due payments against specific sales.'],
                ['sales.return', 'Manage Sales Returns', 'Create sales returns with stock restoration.'],
                ['sales.refund', 'Refund & Cancel Returns', 'Issue refunds and cancel completed returns.'],
                ['sales.export', 'Export Sales', 'Export sales, items, payments and returns to CSV.'],
                ['sales.view_reports', 'View Sales Reports', 'Access the sales reports and dashboard.'],
                ['sales.profit_loss', 'View Profit & Loss', 'Access the profit and loss statement with revenue, COGS and operating expenses.'],
                ['sales.payments_report', 'View Payments Report', 'Access the consolidated payments report across customer and supplier flows.'],
                ['sales.payments_export', 'Export Payments Report', 'Export the filtered payments register to CSV.'],
                ['sales.approve_return', 'Approve Sales Returns', 'Approve high-value returns held for review.'],
                ['sales.quotation', 'Manage Quotations', 'Create, edit and manage sales quotations.'],
                ['sales.quotation_convert', 'Convert Quotations', 'Convert quotations into POS sales.'],
            ]),
            self::group('return_reasons', 'Return Reasons', [
                ['return_reasons.view', 'View Return Reasons', 'View the return reason catalog used by sales returns.'],
                ['return_reasons.create', 'Create Return Reasons', 'Create return reasons for company use.'],
                ['return_reasons.update', 'Update Return Reasons', 'Edit return reasons and change their active status.'],
                ['return_reasons.delete', 'Delete Return Reasons', 'Delete return reasons that are not used by any return.'],
            ]),
            self::group('expenses', 'Expenses', [
                ['expenses.view', 'View Expenses', 'View expenses, approval status and receipts.'],
                ['expenses.create', 'Create Expenses', 'Create draft expenses with receipts.'],
                ['expenses.update', 'Update Expenses', 'Edit draft or rejected expenses.'],
                ['expenses.delete', 'Delete Expenses', 'Delete draft or rejected expenses (history preserved via soft deletes).'],
                ['expenses.submit', 'Submit Expenses', 'Submit draft or rejected expenses for approval.'],
                ['expenses.approve', 'Approve / Reject Expenses', 'Approve or reject pending expenses. Cannot approve own expenses.'],
                ['expenses.view_reports', 'View Expense Reports', 'Access expense summaries and grouped reports.'],
                ['expenses.export', 'Export Expenses', 'Export filtered expenses to CSV.'],
            ]),
            self::group('expense_categories', 'Expense Categories', [
                ['expense_categories.view', 'View Expense Categories', 'View fixed and operational expense categories.'],
                ['expense_categories.create', 'Create Expense Categories', 'Create company or branch expense categories.'],
                ['expense_categories.update', 'Update Expense Categories', 'Edit categories and change active status.'],
                ['expense_categories.delete', 'Delete Expense Categories', 'Delete categories without linked expenses.'],
            ]),
            self::group('employees', 'Employees', [
                ['employees.view', 'View Employees', 'View employee profiles and commission rates.'],
                ['employees.create', 'Create Employees', 'Add employee profiles linked to users.'],
                ['employees.update', 'Update Employees', 'Edit profiles, rates and active status.'],
                ['employees.delete', 'Delete Employees', 'Delete employees without unpaid commissions.'],
            ]),
            self::group('commissions', 'Employee Commissions', [
                ['commissions.view', 'View Commissions', 'View commission entries and payout status.'],
                ['commissions.create', 'Create Commissions', 'Record manual commission entries.'],
                ['commissions.update', 'Update Commissions', 'Edit pending commission entries.'],
                ['commissions.delete', 'Delete Commissions', 'Delete pending commission entries.'],
                ['commissions.approve', 'Approve Commissions', 'Approve pending commissions. Cannot approve own entries.'],
                ['commissions.pay', 'Pay Commissions', 'Mark approved commissions as paid.'],
                ['commissions.export', 'Export Commissions', 'Export filtered commissions to CSV.'],
            ]),
            self::group('cash_registers', 'Cash Registers', [
                ['cash_registers.view', 'View Cash Registers', 'View registers, sessions and closing summaries.'],
                ['cash_registers.create', 'Create Cash Registers', 'Add registers to branches.'],
                ['cash_registers.update', 'Update Cash Registers', 'Edit registers and change active status.'],
                ['cash_registers.delete', 'Delete Cash Registers', 'Delete registers without any sessions.'],
            ]),
            self::group('register_sessions', 'Register Sessions', [
                ['register_sessions.view', 'View Sessions', 'View session timelines and Z-reports.'],
                ['register_sessions.open', 'Open Sessions', 'Open a drawer session with opening cash.'],
                ['register_sessions.move', 'Record Cash Movements', 'Record cash in, out, drops and replenishments.'],
                ['register_sessions.close', 'Close Sessions', 'Count the drawer and close with reconciliation.'],
            ]),
            self::group('audit_logs', 'Audit Logs', [
                ['audit_logs.view', 'View Audit Logs', 'View the append-only audit trail of financial and master-data changes.'],
            ]),
            self::group('pos', 'POS / Sales Counter', [
                ['pos.view', 'View POS', 'Open the POS sales counter screen.'],
                ['pos.create', 'Complete POS Sales', 'Search, scan and complete POS sales.'],
                ['pos.discount', 'Apply POS Discounts', 'Apply item and order discounts within product limits.'],
                ['pos.discount_unlimited', 'Override Discount Limits', 'Exceed product maximum discount percentages.'],
                ['pos.change_price', 'Change POS Prices', 'Override the server-resolved selling price.'],
                ['pos.create_due', 'Create Due Sales', 'Complete sales with a due balance on customer credit.'],
                ['pos.hold_sale', 'Hold Sales', 'Temporarily hold and resume the current cart.'],
                ['pos.view_held_sales', 'View Held Sales', 'View held sales for the branch.'],
                ['pos.cancel_sale', 'Cancel / Void Sales', 'Cancel held sales and void POS transactions.'],
                ['pos.reprint_receipt', 'Reprint Receipts', 'View and reprint POS receipts.'],
                ['pos.refund', 'Refund POS Sales', 'Initiate refunds and returns against POS sales.'],
                ['pos.view_sales', 'View POS Sales', 'View recent POS sales for the branch.'],
            ]),
        ];
    }

    /** @return array<string, string> slug => name */
    public static function slugs(): array
    {
        $slugs = [];

        foreach (self::groups() as $group) {
            foreach ($group['permissions'] as $permission) {
                $slugs[$permission['slug']] = $permission['name'];
            }
        }

        return $slugs;
    }

    public static function groupLabel(string $group): string
    {
        foreach (self::groups() as $entry) {
            if ($entry['group'] === $group) {
                return $entry['label'];
            }
        }

        return ucwords(str_replace(['-', '_'], ' ', $group));
    }

    /** @return array<string, mixed> */
    public static function describe(string $slug): ?array
    {
        foreach (self::groups() as $group) {
            foreach ($group['permissions'] as $permission) {
                if ($permission['slug'] === $slug) {
                    return [...$permission, 'group' => $group['group'], 'group_label' => $group['label']];
                }
            }
        }

        return null;
    }

    /**
     * @param  array<int, array{0: string, 1: string, 2?: string}>  $permissions
     * @return array{group: string, label: string, permissions: array<int, array{slug: string, name: string, description: string}>}
     */
    private static function group(string $group, string $label, array $permissions): array
    {
        return [
            'group' => $group,
            'label' => $label,
            'permissions' => array_map(fn (array $entry): array => [
                'slug' => $entry[0],
                'name' => $entry[1],
                'description' => $entry[2] ?? '',
            ], $permissions),
        ];
    }
}
