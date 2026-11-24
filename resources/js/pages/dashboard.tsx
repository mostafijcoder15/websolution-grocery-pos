import { Head } from '@inertiajs/react';
import { CustomerOverview } from '@/components/dashboard/customer-overview';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { ExpenseSummary } from '@/components/dashboard/expense-summary';
import { InventorySummary } from '@/components/dashboard/inventory-summary';
import { KpiStats } from '@/components/dashboard/kpi-stats';
import { LowStockProducts } from '@/components/dashboard/low-stock-products';
import { OutOfStockProducts } from '@/components/dashboard/out-of-stock-products';
import { ProfitOverview } from '@/components/dashboard/profit-overview';
import { QuickActions } from '@/components/dashboard/quick-actions';
import { RecentPurchases } from '@/components/dashboard/recent-purchases';
import { RecentSales } from '@/components/dashboard/recent-sales';
import { SalesOverview } from '@/components/dashboard/sales-overview';
import { SalesPurchaseChart } from '@/components/dashboard/sales-purchase-chart';
import { SupplierOverview } from '@/components/dashboard/supplier-overview';
import { TodaySalesSummary } from '@/components/dashboard/today-sales-summary';
import { TopSellingProducts } from '@/components/dashboard/top-selling-products';
import { dashboard } from '@/routes';
import type { DashboardProps } from '@/types';

export default function Dashboard({
    filters,
    stats,
    salesTrend,
    salesVsPurchases,
    paymentSummary,
    topProducts,
    lowStock,
    outOfStock,
    recentSales,
    recentPurchases,
    inventory,
    customerOverview,
    supplierOverview,
    profitOverview,
    expenseSummary,
    customerGrowth,
}: DashboardProps) {
    return (
        <>
            <Head title="Dashboard" />

            <div className="flex h-full flex-1 flex-col gap-4 overflow-x-auto p-4 sm:p-6">
                <DashboardHeader filters={filters} />

                <QuickActions />

                <KpiStats
                    stats={stats}
                    trend={salesTrend}
                    periodLabel={filters.period_label}
                />

                <div className="grid gap-4 lg:grid-cols-3">
                    <div className="lg:col-span-2">
                        <SalesOverview data={salesTrend} />
                    </div>
                    <TodaySalesSummary summary={paymentSummary} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <SalesPurchaseChart data={salesVsPurchases} />
                    <ProfitOverview data={profitOverview} />
                    <ExpenseSummary data={expenseSummary} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <div className="lg:col-span-2">
                        <TopSellingProducts products={topProducts} />
                    </div>
                    <LowStockProducts items={lowStock} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <OutOfStockProducts items={outOfStock} />
                    <InventorySummary data={inventory} />
                    <SupplierOverview data={supplierOverview} />
                </div>

                <div className="grid items-start gap-4 lg:grid-cols-2">
                    <CustomerOverview
                        data={customerOverview}
                        growth={customerGrowth}
                    />
                    <RecentPurchases purchases={recentPurchases} />
                </div>

                <RecentSales sales={recentSales} />
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [
        {
            title: 'Dashboard',
            href: dashboard(),
        },
    ],
};
