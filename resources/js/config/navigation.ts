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
    Building2,
    ClipboardCheck,
    ClipboardList,
    Coins,
    Boxes,
    CalendarCheck,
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
    MapPin,
    Package,
    PackageCheck,
    Percent,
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
 * - Unauthorized module: hidden via roles (see useNavigation).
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
                icon: ShoppingCart,
                roles: allStaff,
                items: [
                    {
                        title: 'New Sale (POS)',
                        href: '/pos',
                        icon: ShoppingCart,
                        roles: allStaff,
                    },
                    {
                        title: 'All Sales',
                        href: '/sales',
                        icon: Receipt,
                        roles: allStaff,
                    },
                    {
                        title: 'Sale Returns',
                        href: '/sales-returns',
                        icon: Undo2,
                        roles: allStaff,
                    },
                    {
                        title: 'Create Return',
                        href: '/sales-returns/create',
                        icon: Undo2,
                        roles: allStaff,
                    },
                    {
                        title: 'Return Reports',
                        href: '/sales-returns/report',
                        icon: BarChart3,
                        roles: managers,
                    },
                    {
                        title: 'Quotations',
                        href: '/quotations',
                        icon: FileText,
                        roles: managers,
                    },
                    {
                        title: 'Create Quotation',
                        href: '/quotations/create',
                        icon: FileText,
                        roles: managers,
                    },
                    {
                        title: 'Quotation Reports',
                        href: '/quotations/report',
                        icon: BarChart3,
                        roles: managers,
                    },
                    {
                        title: 'Pre-Orders',
                        href: '/pre-orders',
                        icon: CalendarCheck,
                        roles: allStaff,
                        ...soon,
                    },
                    {
                        title: 'Deliveries',
                        href: '/deliveries',
                        icon: Truck,
                        roles: allStaff,
                        ...soon,
                    },
                    {
                        title: 'Cash Registers',
                        href: '/cash-registers',
                        icon: Store,
                        roles: managers,
                    },
                    {
                        title: 'Register Sessions',
                        href: '/cash-registers/sessions',
                        icon: History,
                        roles: managers,
                    },
                    {
                        title: 'Payments',
                        href: '/customers/payments',
                        icon: Banknote,
                        roles: managers,
                    },
                    {
                        title: 'Customer Due',
                        href: '/customers/due',
                        icon: Wallet,
                        roles: allStaff,
                    },
                    {
                        title: 'Sales Reports',
                        href: '/reports/sales',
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
                icon: Package,
                roles: managers,
                items: [
                    {
                        title: 'All Products',
                        href: '/products',
                        icon: Package,
                        roles: managers,
                    },
                    {
                        title: 'Categories',
                        href: '/categories',
                        icon: Folder,
                        roles: managers,
                    },
                    {
                        title: 'Brands',
                        href: '/brands',
                        icon: Tags,
                        roles: managers,
                    },
                    {
                        title: 'Manufacturers',
                        href: '/manufacturers',
                        icon: Factory,
                        roles: managers,
                    },
                    {
                        title: 'Units',
                        href: '/units',
                        icon: Ruler,
                        roles: managers,
                    },
                    {
                        title: 'Unit Conversions',
                        href: '/unit-conversions',
                        icon: ArrowLeftRight,
                        roles: managers,
                    },
                    {
                        title: 'Taxes',
                        href: '/taxes',
                        icon: Percent,
                        roles: managers,
                    },
                    {
                        title: 'Product Pricing',
                        href: '/product-prices',
                        icon: Tags,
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
                href: '/warehouses',
                icon: Boxes,
                roles: managers,
                items: [
                    {
                        title: 'Overview',
                        href: '/inventory',
                        icon: LayoutDashboard,
                        roles: managers,
                    },
                    {
                        title: 'Warehouses',
                        href: '/warehouses',
                        icon: Store,
                        roles: managers,
                    },
                    {
                        title: 'Warehouse Locations',
                        href: '/warehouses/locations',
                        icon: MapPin,
                        roles: managers,
                    },
                    {
                        title: 'Batches',
                        href: '/inventory/batches',
                        icon: Package,
                        roles: managers,
                    },
                    {
                        title: 'Stock In',
                        href: '/inventory/stock-in',
                        icon: ArrowDownToLine,
                        roles: managers,
                    },
                    {
                        title: 'Stock Out',
                        href: '/inventory/stock-out',
                        icon: ArrowUpFromLine,
                        roles: managers,
                    },
                    {
                        title: 'Adjustments',
                        href: '/inventory/adjustments',
                        icon: ArrowLeftRight,
                        roles: managers,
                    },
                    {
                        title: 'Transfers',
                        href: '/inventory/transfers',
                        icon: ArrowRightLeft,
                        roles: managers,
                    },
                    {
                        title: 'Stock Takes',
                        href: '/inventory/stock-takes',
                        icon: ClipboardCheck,
                        roles: managers,
                    },
                    {
                        title: 'Stock Movements',
                        href: '/inventory/movements',
                        icon: History,
                        roles: managers,
                    },
                    {
                        title: 'Expiry',
                        href: '/inventory/expiry',
                        icon: CalendarClock,
                        roles: managers,
                    },
                    {
                        title: 'Dead Stock',
                        href: '/inventory/dead-stock',
                        icon: ShieldAlert,
                        roles: managers,
                    },
                    {
                        title: 'Stock Alerts',
                        href: '/inventory/alerts',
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
                icon: ShoppingBag,
                roles: managers,
                items: [
                    {
                        title: 'Suppliers',
                        href: '/suppliers',
                        icon: Truck,
                        roles: managers,
                    },
                    {
                        title: 'Purchase Orders',
                        href: '/purchase-orders',
                        icon: ClipboardList,
                        roles: managers,
                    },
                    {
                        title: 'Goods Receiving',
                        href: '/purchase-receivings',
                        icon: PackageCheck,
                        roles: managers,
                    },
                    {
                        title: 'All Purchases',
                        href: '/purchases',
                        icon: Archive,
                        roles: managers,
                    },
                    {
                        title: 'Purchase Returns',
                        href: '/purchase-returns',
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
                icon: Users,
                roles: allStaff,
                items: [
                    {
                        title: 'All Customers',
                        href: '/customers',
                        icon: Users,
                        roles: allStaff,
                    },
                    {
                        title: 'Customer Groups',
                        href: '/customers/groups',
                        icon: Users,
                        roles: managers,
                    },
                    {
                        title: 'Customer Due',
                        href: '/customers/due',
                        icon: Wallet,
                        roles: allStaff,
                    },
                    {
                        title: 'Due Aging',
                        href: '/customers/aging',
                        icon: Hourglass,
                        roles: managers,
                    },
                    {
                        title: 'Customer Payments',
                        href: '/customers/payments',
                        icon: Banknote,
                        roles: allStaff,
                    },
                    {
                        title: 'Customer Ledger',
                        href: '/customers/ledger',
                        icon: BookOpen,
                        roles: managers,
                    },
                    {
                        title: 'Customer Feedback',
                        href: '/feedback',
                        icon: MessageSquare,
                        roles: managers,
                    },
                    {
                        title: 'Gift Cards',
                        href: '/gift-cards',
                        icon: Gift,
                        roles: allStaff,
                    },
                    {
                        title: 'Store Credits',
                        href: '/store-credits',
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
                icon: Megaphone,
                roles: managers,
                items: [
                    {
                        title: 'Promotions',
                        href: '/promotions',
                        icon: Megaphone,
                        roles: managers,
                    },
                    {
                        title: 'Discounts',
                        href: '/discounts',
                        icon: Percent,
                        roles: managers,
                    },
                    {
                        title: 'Coupons',
                        href: '/coupons',
                        icon: Ticket,
                        roles: managers,
                    },
                    {
                        title: 'Loyalty Program',
                        href: '/loyalty',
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
                icon: CreditCard,
                roles: managers,
                items: [
                    {
                        title: 'All Expenses',
                        href: '/expenses',
                        icon: CreditCard,
                        roles: managers,
                    },
                    {
                        title: 'Add Expense',
                        href: '/expenses/create',
                        icon: CreditCard,
                        roles: managers,
                    },
                    {
                        title: 'Expense Categories',
                        href: '/expense-categories',
                        icon: List,
                        roles: managers,
                    },
                    {
                        title: 'Expense Reports',
                        href: '/expenses/report',
                        icon: BarChart3,
                        roles: managers,
                    },
                    {
                        title: 'Employee Commissions',
                        href: '/expenses/commissions',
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
                icon: BarChart3,
                roles: managers,
                items: [
                    {
                        title: 'Sales',
                        href: '/reports/sales',
                        icon: BarChart3,
                        roles: managers,
                    },
                    {
                        title: 'Purchases',
                        href: '/reports/purchases',
                        icon: LineChart,
                        roles: managers,
                    },
                    {
                        title: 'Payments',
                        href: '/reports/payments',
                        icon: Banknote,
                        roles: managers,
                    },
                    {
                        title: 'Expenses',
                        href: '/expenses/report',
                        icon: Receipt,
                        roles: managers,
                    },
                    {
                        title: 'Inventory',
                        href: '/inventory',
                        icon: Boxes,
                        roles: managers,
                    },
                    {
                        title: 'Stock Movements',
                        href: '/inventory/movements',
                        icon: History,
                        roles: managers,
                    },
                    {
                        title: 'Profit & Loss',
                        href: '/reports/profit-loss',
                        icon: TrendingUp,
                        roles: managers,
                    },
                    {
                        title: 'Customers',
                        href: '/reports/customers',
                        icon: Users,
                        roles: managers,
                    },
                    {
                        title: 'Suppliers',
                        href: '/reports/suppliers',
                        icon: Truck,
                        roles: managers,
                        ...soon,
                    },
                    {
                        title: 'Products',
                        href: '/reports/products',
                        icon: Package,
                        roles: managers,
                    },
                    {
                        title: 'Expiry',
                        href: '/inventory/expiry',
                        icon: CalendarClock,
                        roles: managers,
                    },
                    {
                        title: 'Dead Stock',
                        href: '/reports/dead-stock',
                        icon: ShieldAlert,
                        roles: managers,
                        ...soon,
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
                icon: Settings,
                roles: managers,
                items: [
                    {
                        title: 'Company',
                        href: '/admin/company',
                        icon: Building2,
                        roles: admins,
                    },
                    {
                        title: 'Branches',
                        href: '/admin/branches',
                        icon: Store,
                        roles: managers,
                    },
                    {
                        title: 'Users',
                        href: '/admin/users',
                        icon: Users,
                        roles: admins,
                    },
                    {
                        title: 'Employees',
                        href: '/employees',
                        icon: IdCard,
                        roles: managers,
                    },
                    {
                        title: 'Roles & Permissions',
                        href: '/admin/roles',
                        icon: Shield,
                        roles: admins,
                    },
                    {
                        title: 'Currencies',
                        href: '/admin/currencies',
                        icon: Coins,
                        roles: admins,
                    },
                    {
                        title: 'Audit Logs',
                        href: '/admin/audit-logs',
                        icon: FileClock,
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
