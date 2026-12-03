import type { InertiaLinkProps } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    Archive,
    ArrowDownToLine,
    ArrowLeftRight,
    ArrowRightLeft,
    ArrowUpFromLine,
    Banknote,
    BarChart3,
    Bell,
    BookOpen,
    BriefcaseBusiness,
    Building2,
    ClipboardCheck,
    Coins,
    Boxes,
    CalendarClock,
    CreditCard,
    Factory,
    FileClock,
    FileText,
    Folder,
    Gift,
    History,
    Hourglass,
    IdCard,
    LayoutDashboard,
    LineChart,
    List,
    Megaphone,
    MessageSquare,
    Package,
    Plus,
    Percent,
    Printer,
    Receipt,
    Ruler,
    Settings,
    Shield,
    ShieldAlert,
    ShoppingBag,
    ShoppingCart,
    Star,
    Store,
    Tags,
    Ticket,
    TrendingUp,
    Truck,
    Undo2,
    Users,
    Wallet,
} from 'lucide-react';
import { dashboard } from '@/routes';

export type RoleSlug = 'admin' | 'manager' | 'cashier';

export type SidebarNavItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon: LucideIcon;
    /**
     * Permission required to see this item. The menu is hidden when the
     * signed-in user does not hold the grant inside their own company.
     */
    permission?: string;
    /** Role slugs allowed to see this item. Omitted = visible to everyone. */
    roles?: RoleSlug[];
    items?: SidebarNavItem[];
    /** Optional pill label (e.g. "SOON"). Rendered on the right when expanded. */
    badge?: string;
    /**
     * Planned (not yet implemented) entries render as non-clickable rows
     * with a SOON badge, so the menu never leads to a dead route.
     * Remove `badge` + `disabled` when the module goes live.
     */
    disabled?: boolean;
};

export type SidebarNavGroup = {
    label: string;
    items: SidebarNavItem[];
};

const allStaff: RoleSlug[] = ['admin', 'manager', 'cashier'];
const managers: RoleSlug[] = ['admin', 'manager'];
const admins: RoleSlug[] = ['admin'];

/** Marker for planned modules: SOON badge + non-clickable row. */
const soon = { badge: 'SOON', disabled: true } as const;

/**
 * Centralized sidebar navigation configuration.
 *
 * Follows docs/grocery-pos-module-roadmap.txt "Recommended menu structure".
 *
 * Menu activation policy:
 * - Functional module: normal menu item (modules 01-14 as implemented).
 * - Planned module: SOON badge + disabled row (never a dead link).
 * - Unauthorized module: hidden when the user lacks its permission
 *   (see useNavigation). Roles stay as a fallback for entries without a
 *   permission grant.
 *
 * Permission matrix:
 * - Admin: everything
 * - Manager: products, purchases, stock, reports (+ sales & customers)
 * - Cashier: POS, sales, customers
 *
 * Items without `roles` are visible to all authenticated users.
 */
export const navigationGroups: SidebarNavGroup[] = [
    {
        label: 'Overview',
        items: [
            {
                title: 'Dashboard',
                href: dashboard(),
                permission: 'dashboard.view',
                icon: LayoutDashboard,
            },
        ],
    },
    {
        label: 'Sales',
        items: [
            {
                title: 'Sales',
                href: '/pos',
                permission: 'pos.view',
                icon: ShoppingCart,
                roles: allStaff,
                items: [
                    {
                        title: 'Add Sale (POS)',
                        href: '/pos',
                        permission: 'pos.view',
                        icon: ShoppingCart,
                        roles: allStaff,
                    },
                    {
                        title: 'Sales List',
                        href: '/sales',
                        permission: 'pos.view_sales',
                        icon: Receipt,
                        roles: allStaff,
                    },
                    {
                        title: 'Sale Returns',
                        href: '/sales-returns',
                        permission: 'sales.return',
                        icon: Undo2,
                        roles: allStaff,
                    },
                    {
                        title: 'Create Return',
                        href: '/sales-returns/create',
                        permission: 'sales.return',
                        icon: Undo2,
                        roles: allStaff,
                    },
                    {
                        title: 'Return Reports',
                        href: '/sales-returns/report',
                        permission: 'sales.view_reports',
                        icon: BarChart3,
                        roles: managers,
                    },
                    {
                        title: 'Cash Registers',
                        href: '/cash-registers',
                        permission: 'cash_registers.view',
                        icon: Store,
                        roles: managers,
                    },
                    {
                        title: 'Register Sessions',
                        href: '/cash-registers/sessions',
                        permission: 'register_sessions.view',
                        icon: History,
                        roles: managers,
                    },
                    {
                        title: 'Payments',
                        href: '/customers/payments',
                        permission: 'customers.view',
                        icon: Banknote,
                        roles: managers,
                    },
                    {
                        title: 'Customer Due',
                        href: '/customers/due',
                        permission: 'customers.view',
                        icon: Wallet,
                        roles: allStaff,
                    },
                    {
                        title: 'Sales Reports',
                        href: '/reports/sales',
                        permission: 'sales.view_reports',
                        icon: BarChart3,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Quotations',
        items: [
            {
                title: 'Quotations',
                href: '/quotations',
                permission: 'sales.quotation',
                icon: FileText,
                roles: managers,
                items: [
                    {
                        title: 'New Quotation',
                        href: '/quotations/create',
                        permission: 'sales.quotation',
                        icon: Plus,
                        roles: managers,
                    },
                    {
                        title: 'Quotations List',
                        href: '/quotations',
                        permission: 'sales.quotation',
                        icon: FileText,
                        roles: managers,
                    },
                    {
                        title: 'Quotation Reports',
                        href: '/quotations/report',
                        permission: 'sales.view_reports',
                        icon: BarChart3,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Products',
        items: [
            {
                title: 'Products',
                href: '/products',
                permission: 'products.view',
                icon: Package,
                roles: managers,
                items: [
                    {
                        title: 'Add Product',
                        href: '/products/create',
                        permission: 'products.create',
                        icon: Plus,
                        roles: managers,
                    },
                    {
                        title: 'Product List',
                        href: '/products',
                        permission: 'products.view',
                        icon: Package,
                        roles: managers,
                    },
                    {
                        title: 'Print Labels',
                        href: '/products/print-labels',
                        permission: 'products.view',
                        icon: Printer,
                        roles: managers,
                    },
                    {
                        title: 'Categories',
                        href: '/categories',
                        permission: 'categories.view',
                        icon: Folder,
                        roles: managers,
                    },
                    {
                        title: 'Brands',
                        href: '/brands',
                        permission: 'brands.view',
                        icon: Tags,
                        roles: managers,
                    },
                    {
                        title: 'Manufacturers',
                        href: '/manufacturers',
                        permission: 'manufacturers.view',
                        icon: Factory,
                        roles: managers,
                    },
                    {
                        title: 'Units',
                        href: '/units',
                        permission: 'units.view',
                        icon: Ruler,
                        roles: managers,
                    },
                    {
                        title: 'Unit Conversions',
                        href: '/unit-conversions',
                        permission: 'unit_conversions.view',
                        icon: ArrowLeftRight,
                        roles: managers,
                    },
                    {
                        title: 'Taxes',
                        href: '/taxes',
                        permission: 'taxes.view',
                        icon: Percent,
                        roles: managers,
                    },
                    {
                        title: 'Product Pricing',
                        href: '/product-prices',
                        permission: 'product_prices.view',
                        icon: Tags,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Warehouse',
        items: [
            {
                title: 'Warehouse',
                href: '/warehouses',
                permission: 'warehouses.view',
                icon: Store,
                roles: managers,
                items: [
                    {
                        title: 'Add Warehouse',
                        href: '/warehouses/create',
                        permission: 'warehouses.create',
                        icon: Plus,
                        roles: managers,
                    },
                    {
                        title: 'Warehouse List',
                        href: '/warehouses',
                        permission: 'warehouses.view',
                        icon: Store,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Inventory',
        items: [
            {
                title: 'Inventory',
                href: '/inventory',
                permission: 'stock.view',
                icon: Boxes,
                roles: managers,
                items: [
                    {
                        title: 'Overview',
                        href: '/inventory',
                        permission: 'stock.view',
                        icon: LayoutDashboard,
                        roles: managers,
                    },
                    {
                        title: 'Batches',
                        href: '/inventory/batches',
                        permission: 'batches.view',
                        icon: Package,
                        roles: managers,
                    },
                    {
                        title: 'Stock In',
                        href: '/inventory/stock-in',
                        permission: 'stock_in.view',
                        icon: ArrowDownToLine,
                        roles: managers,
                    },
                    {
                        title: 'Stock Out',
                        href: '/inventory/stock-out',
                        permission: 'stock_out.view',
                        icon: ArrowUpFromLine,
                        roles: managers,
                    },
                    {
                        title: 'Adjustments',
                        href: '/inventory/adjustments',
                        permission: 'stock_adjustments.view',
                        icon: ArrowLeftRight,
                        roles: managers,
                    },
                    {
                        title: 'Transfers',
                        href: '/inventory/transfers',
                        permission: 'stock_transfers.view',
                        icon: ArrowRightLeft,
                        roles: managers,
                    },
                    {
                        title: 'Stock Takes',
                        href: '/inventory/stock-takes',
                        permission: 'stock_takes.view',
                        icon: ClipboardCheck,
                        roles: managers,
                    },
                    {
                        title: 'Stock Movements',
                        href: '/inventory/movements',
                        permission: 'stock_movements.view',
                        icon: History,
                        roles: managers,
                    },
                    {
                        title: 'Expiry',
                        href: '/inventory/expiry',
                        permission: 'batches.view',
                        icon: CalendarClock,
                        roles: managers,
                    },
                    {
                        title: 'Dead Stock',
                        href: '/inventory/dead-stock',
                        permission: 'dead_stock.view',
                        icon: ShieldAlert,
                        roles: managers,
                    },
                    {
                        title: 'Stock Alerts',
                        href: '/inventory/alerts',
                        permission: 'stock.view',
                        icon: Bell,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Purchases',
        items: [
            {
                title: 'Purchases',
                href: '/suppliers',
                permission: 'suppliers.view',
                icon: ShoppingBag,
                roles: managers,
                items: [
                    {
                        title: 'Suppliers',
                        href: '/suppliers',
                        permission: 'suppliers.view',
                        icon: Truck,
                        roles: managers,
                    },
                    {
                        title: 'New Purchase',
                        href: '/purchases/create',
                        permission: 'purchases.create',
                        icon: Plus,
                        roles: managers,
                    },
                    {
                        title: 'Purchase List',
                        href: '/purchases',
                        permission: 'purchases.view',
                        icon: Archive,
                        roles: managers,
                    },
                    {
                        title: 'Purchase Returns',
                        href: '/purchase-returns',
                        permission: 'purchases.view',
                        icon: Undo2,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Customers',
        items: [
            {
                title: 'Customers',
                href: '/customers',
                permission: 'customers.view',
                icon: Users,
                roles: allStaff,
                items: [
                    {
                        title: 'All Customers',
                        href: '/customers',
                        permission: 'customers.view',
                        icon: Users,
                        roles: allStaff,
                    },
                    {
                        title: 'Customer Groups',
                        href: '/customers/groups',
                        permission: 'customer_groups.view',
                        icon: Users,
                        roles: managers,
                    },
                    {
                        title: 'Customer Due',
                        href: '/customers/due',
                        permission: 'customers.view',
                        icon: Wallet,
                        roles: allStaff,
                    },
                    {
                        title: 'Due Aging',
                        href: '/customers/aging',
                        permission: 'customers.view',
                        icon: Hourglass,
                        roles: managers,
                    },
                    {
                        title: 'Customer Payments',
                        href: '/customers/payments',
                        permission: 'customers.view',
                        icon: Banknote,
                        roles: allStaff,
                    },
                    {
                        title: 'Customer Ledger',
                        href: '/customers/ledger',
                        permission: 'customers.view',
                        icon: BookOpen,
                        roles: managers,
                    },
                    {
                        title: 'Customer Feedback',
                        href: '/feedback',
                        permission: 'feedback.view',
                        icon: MessageSquare,
                        roles: managers,
                    },
                    {
                        title: 'Gift Cards',
                        href: '/gift-cards',
                        permission: 'gift_cards.view',
                        icon: Gift,
                        roles: allStaff,
                    },
                    {
                        title: 'Store Credits',
                        href: '/store-credits',
                        permission: 'store_credits.view',
                        icon: CreditCard,
                        roles: allStaff,
                    },
                ],
            },
        ],
    },
    {
        label: 'Marketing',
        items: [
            {
                title: 'Marketing',
                href: '/promotions',
                permission: 'promotions.view',
                icon: Megaphone,
                roles: managers,
                items: [
                    {
                        title: 'Promotions',
                        href: '/promotions',
                        permission: 'promotions.view',
                        icon: Megaphone,
                        roles: managers,
                    },
                    {
                        title: 'Discounts',
                        href: '/discounts',
                        permission: 'discounts.view',
                        icon: Percent,
                        roles: managers,
                    },
                    {
                        title: 'Coupons',
                        href: '/coupons',
                        permission: 'coupons.view',
                        icon: Ticket,
                        roles: managers,
                    },
                    {
                        title: 'Loyalty Program',
                        href: '/loyalty',
                        permission: 'loyalty.view',
                        icon: Star,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Expenses',
        items: [
            {
                title: 'Expenses',
                href: '/expenses',
                permission: 'expenses.view',
                icon: CreditCard,
                roles: managers,
                items: [
                    {
                        title: 'Add Expense',
                        href: '/expenses/create',
                        permission: 'expenses.create',
                        icon: CreditCard,
                        roles: managers,
                    },
                    {
                        title: 'Expense List',
                        href: '/expenses',
                        permission: 'expenses.view',
                        icon: CreditCard,
                        roles: managers,
                    },
                    {
                        title: 'Expense Categories',
                        href: '/expense-categories',
                        permission: 'expense_categories.view',
                        icon: List,
                        roles: managers,
                    },
                    {
                        title: 'Expense Reports',
                        href: '/expenses/report',
                        permission: 'expenses.view_reports',
                        icon: BarChart3,
                        roles: managers,
                    },
                    {
                        title: 'Employee Commissions',
                        href: '/expenses/commissions',
                        permission: 'commissions.view',
                        icon: Wallet,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Reports',
        items: [
            {
                title: 'Reports',
                href: '/reports/sales',
                permission: 'sales.view_reports',
                icon: BarChart3,
                roles: managers,
                items: [
                    {
                        title: 'Sales',
                        href: '/reports/sales',
                        permission: 'sales.view_reports',
                        icon: BarChart3,
                        roles: managers,
                    },
                    {
                        title: 'Purchases',
                        href: '/reports/purchases',
                        permission: 'purchases.view_reports',
                        icon: LineChart,
                        roles: managers,
                    },
                    {
                        title: 'Payments',
                        href: '/reports/payments',
                        permission: 'sales.payments_report',
                        icon: Banknote,
                        roles: managers,
                    },
                    {
                        title: 'Expenses',
                        href: '/expenses/report',
                        permission: 'expenses.view_reports',
                        icon: Receipt,
                        roles: managers,
                    },
                    {
                        title: 'Inventory',
                        href: '/inventory',
                        permission: 'stock.view',
                        icon: Boxes,
                        roles: managers,
                    },
                    {
                        title: 'Stock Movements',
                        href: '/inventory/movements',
                        permission: 'stock_movements.view',
                        icon: History,
                        roles: managers,
                    },
                    {
                        title: 'Profit & Loss',
                        href: '/reports/profit-loss',
                        permission: 'sales.profit_loss',
                        icon: TrendingUp,
                        roles: managers,
                    },
                    {
                        title: 'Customers',
                        href: '/reports/customers',
                        permission: 'customers.view_reports',
                        icon: Users,
                        roles: managers,
                    },
                    {
                        title: 'Suppliers',
                        href: '/reports/suppliers',
                        permission: 'suppliers.view_reports',
                        icon: Truck,
                        roles: managers,
                    },
                    {
                        title: 'Products',
                        href: '/reports/products',
                        permission: 'products.view_reports',
                        icon: Package,
                        roles: managers,
                    },
                    {
                        title: 'Expiry',
                        href: '/inventory/expiry',
                        permission: 'batches.view',
                        icon: CalendarClock,
                        roles: managers,
                    },
                    {
                        title: 'Dead Stock',
                        href: '/reports/dead-stock',
                        permission: 'dead_stock.view_reports',
                        icon: ShieldAlert,
                        roles: managers,
                    },
                ],
            },
        ],
    },
    {
        label: 'Settings',
        items: [
            {
                title: 'Settings',
                href: '/return-reasons',
                permission: 'return_reasons.view',
                icon: Settings,
                roles: managers,
                items: [
                    {
                        title: 'Return Reasons',
                        href: '/return-reasons',
                        permission: 'return_reasons.view',
                        icon: Undo2,
                        roles: managers,
                    },
                    {
                        title: 'Employees',
                        href: '/employees',
                        permission: 'employees.view',
                        icon: IdCard,
                        roles: managers,
                    },
                    {
                        title: 'Currencies',
                        href: '/admin/currencies',
                        permission: 'currencies.view',
                        icon: Coins,
                        roles: admins,
                    },
                    {
                        title: 'Audit Logs',
                        href: '/admin/audit-logs',
                        permission: 'audit_logs.view',
                        icon: FileClock,
                        roles: admins,
                    },
                ],
            },
        ],
    },
    {
        label: 'Management',
        items: [
            {
                title: 'Management',
                href: '/admin/company',
                permission: 'companies.view',
                icon: BriefcaseBusiness,
                roles: managers,
                items: [
                    {
                        title: 'Company',
                        href: '/admin/company',
                        permission: 'companies.view',
                        icon: Building2,
                        roles: admins,
                    },
                    {
                        title: 'Branches',
                        href: '/admin/branches',
                        permission: 'branches.view',
                        icon: Store,
                        roles: managers,
                    },
                    {
                        title: 'Users',
                        href: '/admin/users',
                        permission: 'users.view',
                        icon: Users,
                        roles: admins,
                    },
                    {
                        title: 'Roles & Permissions',
                        href: '/admin/roles',
                        permission: 'roles.view',
                        icon: Shield,
                        roles: admins,
                    },
                    {
                        title: 'Notifications',
                        href: '/admin/notifications',
                        icon: Bell,
                        roles: admins,
                        ...soon,
                    },
                ],
            },
        ],
    },
];
