/** Shared prop types for the grocery POS dashboard (server-driven via Inertia). */

export type BranchOption = {
    id: number;
    name: string;
    code: string;
    is_main: boolean;
};

export type DashboardPeriod =
    | 'today'
    | 'yesterday'
    | 'last_7_days'
    | 'last_30_days'
    | 'this_month'
    | 'last_month'
    | 'this_year'
    | 'custom';

export type DashboardFilters = {
    branch_id: number | null;
    branches: BranchOption[];
    date: string;
    period: DashboardPeriod;
    period_label: string;
    start_date: string;
    end_date: string;
};

export type KpiStat = {
    today: number;
    previous: number;
    change: number;
    invoices?: number;
    margin?: number;
    total?: number;
    new_today?: number;
    low_stock?: number;
};

export type DashboardStats = {
    sales: KpiStat;
    purchases: KpiStat;
    profit: KpiStat;
    expenses: KpiStat;
    customers: KpiStat;
    products: KpiStat;
};

export type SalesTrendPoint = {
    date: string;
    label: string;
    sales: number;
    transactions: number;
    purchases: number;
    expenses: number;
};

export type SalesPurchasePoint = {
    month: string;
    sales: number;
    purchases: number;
    margin: number;
};

export type PaymentSummary = {
    invoices: number;
    cash: number;
    card: number;
    bank: number;
    mobile: number;
    gift_card: number;
    store_credit: number;
    other: number;
    credit: number;
    refunds: number;
};

export type TopProduct = {
    id: number;
    name: string;
    sku: string | null;
    image: string | null;
    category: string | null;
    qty: number;
    revenue: number;
    profit: number;
    trend: number;
};

export type LowStockItem = {
    id: number;
    name: string;
    sku: string | null;
    category: string | null;
    stock: number;
    min_stock: number;
    reorder_level: number;
    status: 'critical' | 'low';
};

export type OutOfStockItem = {
    id: number;
    name: string;
    sku: string | null;
    category: string | null;
    last_purchase_date: string | null;
};

export type RecentSale = {
    id: number;
    invoice_no: string;
    customer: string;
    cashier: string;
    items: number;
    total: number;
    payment_method: string;
    status: string;
    date: string | null;
};

export type RecentPurchase = {
    id: number;
    invoice_no: string;
    supplier: string;
    date: string | null;
    items: number;
    total: number;
    payment_status: string;
};

export type InventorySummary = {
    total_products: number;
    total_qty: number;
    cost_value: number;
    selling_value: number;
    low_stock: number;
    out_of_stock: number;
    expiring_soon: number;
    in_transit_transfers: number;
};

export type CustomerOverview = {
    total: number;
    new_month: number;
    active: number;
    credit_customers: number;
    receivable: number;
};

export type SupplierOverview = {
    total: number;
    active: number;
    payable: number;
    purchase_month: number;
};

export type ProfitBreakdown = {
    revenue: number;
    returns: number;
    net_revenue: number;
    cogs: number;
    gross_profit: number;
    gross_margin: number;
    expenses: number;
    net_profit: number;
};

export type ProfitOverview = {
    today: ProfitBreakdown;
    week: ProfitBreakdown;
    month: ProfitBreakdown;
};

export type ExpenseCategoryTotal = {
    name: string;
    total: number;
};

export type ExpenseSummary = {
    today: number;
    month: number;
    by_category: ExpenseCategoryTotal[];
};

export type CustomerGrowthPoint = {
    date: string;
    label: string;
    new: number;
};

export type DashboardProps = {
    filters: DashboardFilters;
    stats: DashboardStats;
    salesTrend: SalesTrendPoint[];
    salesVsPurchases: SalesPurchasePoint[];
    paymentSummary: PaymentSummary;
    topProducts: TopProduct[];
    lowStock: LowStockItem[];
    outOfStock: OutOfStockItem[];
    recentSales: RecentSale[];
    recentPurchases: RecentPurchase[];
    inventory: InventorySummary;
    customerOverview: CustomerOverview;
    supplierOverview: SupplierOverview;
    profitOverview: ProfitOverview;
    expenseSummary: ExpenseSummary;
    customerGrowth: CustomerGrowthPoint[];
};
