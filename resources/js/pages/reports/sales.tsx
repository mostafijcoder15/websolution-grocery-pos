import { router } from '@inertiajs/react';
import { BarChart3 } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useFormatters } from '@/lib/format';
import type { BreadcrumbItem } from '@/types/navigation';

type Filters = {
    from: string;
    to: string;
    branch_id: number | null;
    grain: string;
};

export default function SalesReport({
    filters,
    summary,
    trend,
    byProduct,
    byCategory,
    byCustomer,
    byCashier,
    byBranch,
    byPaymentMethod,
    returns,
    branches,
}: {
    filters: Filters;
    summary: Record<string, string | number>;
    trend: {
        period: string;
        orders: number;
        net: string;
        paid: string;
        due: string;
    }[];
    byProduct: {
        product_name: string;
        sku?: string | null;
        qty: number;
        net: string;
        discount: string;
        tax: string;
    }[];
    byCategory: { category: string; qty: number; net: string }[];
    byCustomer: {
        customer: string;
        orders: number;
        net: string;
        paid: string;
        due: string;
    }[];
    byCashier: {
        cashier: string;
        orders: number;
        net: string;
        discount: string;
    }[];
    byBranch: {
        branch: string;
        orders: number;
        net: string;
        paid: string;
        due: string;
    }[];
    byPaymentMethod: { method: string; payments: number; amount: string }[];
    returns: {
        count: number;
        qty: number;
        amount: string;
        refunded: string;
        by_reason: { reason: string; count: number; amount: string }[];
    };
    branches: { id: number; name: string }[];
}) {
    const { money, number, qty } = useFormatters();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/reports/sales',
            {
                from,
                to,
                branch_id: filters.branch_id ?? undefined,
                grain: filters.grain,
                ...patch,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const cards: [string, string | number][] = [
        ['Net Sales', money(summary.net_sales)],
        ['Orders', number(summary.orders)],
        ['Items Sold', qty(summary.items_sold)],
        ['Gross Sales', money(summary.gross_sales)],
        ['Discount', money(summary.discount)],
        ['Tax', money(summary.tax)],
        ['Paid', money(summary.paid)],
        ['Due', money(summary.due)],
        ['Returns', `${returns.count} · ${money(returns.amount)}`],
        ['Refunded', money(returns.refunded)],
        ['Net Revenue', money(summary.net_revenue)],
    ];

    const maxTrend = Math.max(1, ...trend.map((row) => Number(row.net)));

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <BarChart3 className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Sales Reports
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Aggregated in the database — cancelled sales
                            excluded, returns netted separately.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DatePicker
                        id="from"
                        value={from}
                        onChange={setFrom}
                        onBlur={() => apply({})}
                        placeholder="From date"
                        className="w-40"
                    />
                    <DatePicker
                        id="to"
                        value={to}
                        onChange={setTo}
                        onBlur={() => apply({})}
                        placeholder="To date"
                        className="w-40"
                    />
                    <select
                        value={String(filters.branch_id ?? '')}
                        onChange={(event) =>
                            apply({
                                branch_id: event.target.value || undefined,
                            })
                        }
                        className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                        <option value="">All branches</option>
                        {branches.map((branch) => (
                            <option key={branch.id} value={branch.id}>
                                {branch.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filters.grain}
                        onChange={(event) =>
                            apply({ grain: event.target.value })
                        }
                        className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                        <option value="day">Daily</option>
                        <option value="week">Weekly</option>
                        <option value="month">Monthly</option>
                    </select>
                </div>
            </header>

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {cards.map(([label, value]) => (
                    <Card key={label}>
                        <CardContent className="py-3">
                            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                                {label}
                            </p>
                            <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                                {value}
                            </p>
                        </CardContent>
                    </Card>
                ))}
            </section>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Sales Trend ({filters.grain})</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-2">
                        {trend.length === 0 && (
                            <p className="py-4 text-center text-sm text-slate-500">
                                No sales in this period.
                            </p>
                        )}
                        {trend.slice(-20).map((row) => (
                            <div key={row.period} className="grid gap-1">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-mono text-slate-500">
                                        {row.period} · {row.orders} orders
                                    </span>
                                    <span className="font-mono font-semibold">
                                        {money(row.net)}
                                    </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded bg-slate-100">
                                    <div
                                        className="h-full rounded bg-[#1e3a5f]"
                                        style={{
                                            width: `${Math.min(100, (Number(row.net) / maxTrend) * 100)}%`,
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Payment Methods</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ReportTable
                            head={['Method', 'Payments', 'Amount']}
                            rows={byPaymentMethod.map((row) => [
                                row.method,
                                String(row.payments),
                                money(row.amount),
                            ])}
                            empty="No payments in this period."
                        />
                    </CardContent>
                </Card>
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Top Products</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ReportTable
                            head={['Product', 'Qty', 'Net']}
                            rows={byProduct
                                .slice(0, 15)
                                .map((row) => [
                                    row.product_name,
                                    qty(row.qty),
                                    money(row.net),
                                ])}
                            empty="No product sales in this period."
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Categories</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ReportTable
                            head={['Category', 'Qty', 'Net']}
                            rows={byCategory.map((row) => [
                                row.category,
                                qty(row.qty),
                                money(row.net),
                            ])}
                            empty="No category sales in this period."
                        />
                    </CardContent>
                </Card>
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Customers</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ReportTable
                            head={['Customer', 'Orders', 'Net', 'Due']}
                            rows={byCustomer
                                .slice(0, 15)
                                .map((row) => [
                                    row.customer,
                                    String(row.orders),
                                    money(row.net),
                                    money(row.due),
                                ])}
                            empty="No customer sales in this period."
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Cashiers</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ReportTable
                            head={['Cashier', 'Orders', 'Net', 'Discount']}
                            rows={byCashier.map((row) => [
                                row.cashier,
                                String(row.orders),
                                money(row.net),
                                money(row.discount),
                            ])}
                            empty="No cashier sales in this period."
                        />
                    </CardContent>
                </Card>
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Branches</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ReportTable
                            head={['Branch', 'Orders', 'Net', 'Due']}
                            rows={byBranch.map((row) => [
                                row.branch,
                                String(row.orders),
                                money(row.net),
                                money(row.due),
                            ])}
                            empty="No branch sales in this period."
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>
                            Returns ({returns.count} · {money(returns.amount)})
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ReportTable
                            head={['Reason', 'Count', 'Amount']}
                            rows={returns.by_reason.map((row) => [
                                row.reason,
                                String(row.count),
                                money(row.amount),
                            ])}
                            empty="No returns in this period."
                        />
                    </CardContent>
                </Card>
            </div>
        </main>
    );
}

function ReportTable({
    head,
    rows,
    empty,
}: {
    head: string[];
    rows: string[][];
    empty: string;
}) {
    if (rows.length === 0) {
        return (
            <p className="py-4 text-center text-sm text-slate-500">{empty}</p>
        );
    }
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                        {head.map((cell, index) => (
                            <th
                                key={cell}
                                className={`py-2 pr-3 font-medium ${index > 0 ? 'text-right' : ''}`}
                            >
                                {cell}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr
                            key={index}
                            className="border-b border-slate-50 last:border-0"
                        >
                            {row.map((cell, cellIndex) => (
                                <td
                                    key={cellIndex}
                                    className={`py-2 pr-3 ${cellIndex > 0 ? 'text-right font-mono' : ''}`}
                                >
                                    {cell}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

SalesReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/sales' },
        { title: 'Sales', href: '/reports/sales' },
    ] satisfies BreadcrumbItem[],
};
