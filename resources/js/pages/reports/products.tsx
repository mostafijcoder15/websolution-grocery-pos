import { Link, router } from '@inertiajs/react';
import { FileDown, Package, Printer, Search, X } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
    ListCardHeader,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
} from '@/components/ui/list-card';
import { filterFieldClass } from '@/components/reports/filter-field';
import { useFormatters } from '@/lib/format';
import type { BreadcrumbItem } from '@/types/navigation';

type Option = { id: number; name: string };

type Filters = {
    from: string;
    to: string;
    branch_id: number | null;
    warehouse_id: number | null;
    category_id: number | null;
    brand_id: number | null;
    product_id: number | null;
    search: string;
    grain: string;
};

type Props = {
    filters: Filters;
    summary: Record<string, string | number>;
    trend: { period: string; qty: number; revenue: string }[];
    byProduct: {
        product_id: number;
        product_name: string;
        sku: string | null;
        category: string;
        brand: string;
        orders: number;
        qty: number;
        gross_revenue: string;
        discount: string;
        tax: string;
        returns: string;
        revenue: string;
        cost: string;
        profit: string;
        margin: number;
    }[];
    byCategory: {
        label: string;
        products: number;
        qty: number;
        revenue: string;
        cost: string;
        profit: string;
    }[];
    byBrand: {
        label: string;
        products: number;
        qty: number;
        revenue: string;
        cost: string;
        profit: string;
    }[];
    leaderboard: {
        data: {
            id: number;
            product_name: string;
            sku: string | null;
            quantity: string;
            returned_quantity: string | null;
            unit_price: string;
            line_total: string;
        }[];
        current_page: number;
        last_page: number;
        total: number;
    };
    branches: Option[];
    warehouses: Option[];
    categories: Option[];
    brands: Option[];
    canExport: boolean;
};

const selectClass = filterFieldClass;

export default function ProductsReport({
    filters,
    summary,
    trend,
    byProduct,
    byCategory,
    byBrand,
    leaderboard,
    branches,
    warehouses,
    categories,
    brands,
    canExport,
}: Props) {
    const { money, number, qty, percent } = useFormatters();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [search, setSearch] = useState(filters.search ?? '');

    const query = (
        patch: Record<string, string | number | undefined> = {},
    ) => ({
        from,
        to,
        branch_id: filters.branch_id ?? undefined,
        warehouse_id: filters.warehouse_id ?? undefined,
        category_id: filters.category_id ?? undefined,
        brand_id: filters.brand_id ?? undefined,
        product_id: filters.product_id ?? undefined,
        search: search || undefined,
        grain: filters.grain,
        ...patch,
    });

    const apply = (patch: Record<string, string | number | undefined> = {}) =>
        router.get('/reports/products', query(patch), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    const buildUrl = (base: string, page: number) => {
        const params = new URLSearchParams();

        for (const [key, value] of Object.entries(query({ page }))) {
            if (value !== undefined && value !== null && value !== '') {
                params.set(key, String(value));
            }
        }

        return `${base}?${params.toString()}`;
    };

    const exportUrl = () =>
        buildUrl('/reports/products/export', 1).replace('page=1&', '');

    const reset = () => {
        setSearch('');
        setFrom('');
        setTo('');
        router.get(
            '/reports/products',
            {},
            { preserveState: false, preserveScroll: false, replace: true },
        );
    };

    const cards: [string, string][] = [
        ['Revenue', money(summary.revenue)],
        ['Profit', money(summary.profit)],
        ['Margin', percent(summary.margin)],
        ['Units Sold', qty(summary.qty_sold)],
        ['Products Sold', number(summary.products_sold)],
        ['Cost of Goods', money(summary.cost)],
        ['Discount', money(summary.discount)],
        ['Tax', money(summary.tax)],
        ['Returned', money(summary.returns)],
        ['Units Purchased', qty(summary.qty_purchased)],
        ['Purchase Cost', money(summary.purchase_cost)],
    ];

    const maxTrend = Math.max(1, ...trend.map((row) => Number(row.revenue)));

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Package className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Products Report
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Revenue excludes tax and returned units are netted
                            from quantity, so figures tie back to P&amp;L.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {canExport && (
                        <Button variant="outline" asChild>
                            <a href={exportUrl()}>
                                <FileDown className="size-4" /> Export CSV
                            </a>
                        </Button>
                    )}
                    <Button variant="outline" onClick={() => window.print()}>
                        <Printer className="size-4" /> Print
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        onBlur={() => apply()}
                        placeholder="Search product name, SKU or code..."
                        className={`${selectClass} pl-9`}
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearch('');
                                apply();
                            }}
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                    <DatePicker
                        id="from"
                        value={from}
                        onChange={setFrom}
                        onBlur={() => apply()}
                        placeholder="From date"
                    />
                    <DatePicker
                        id="to"
                        value={to}
                        onChange={setTo}
                        onBlur={() => apply()}
                        placeholder="To date"
                    />

                    <select
                        value={String(filters.branch_id ?? '')}
                        onChange={(event) =>
                            apply({
                                branch_id: event.target.value
                                    ? Number(event.target.value)
                                    : undefined,
                            })
                        }
                        className={selectClass}
                    >
                        <option value="">All branches</option>
                        {branches.map((option) => (
                            <option key={option.id} value={option.id}>
                                {option.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={String(filters.category_id ?? '')}
                        onChange={(event) =>
                            apply({
                                category_id: event.target.value
                                    ? Number(event.target.value)
                                    : undefined,
                            })
                        }
                        className={selectClass}
                    >
                        <option value="">All categories</option>
                        {categories.map((option) => (
                            <option key={option.id} value={option.id}>
                                {option.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={String(filters.brand_id ?? '')}
                        onChange={(event) =>
                            apply({
                                brand_id: event.target.value
                                    ? Number(event.target.value)
                                    : undefined,
                            })
                        }
                        className={selectClass}
                    >
                        <option value="">All brands</option>
                        {brands.map((option) => (
                            <option key={option.id} value={option.id}>
                                {option.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={filters.grain}
                        onChange={(event) =>
                            apply({ grain: event.target.value })
                        }
                        className={selectClass}
                    >
                        <option value="day">Daily</option>
                        <option value="week">Weekly</option>
                        <option value="month">Monthly</option>
                    </select>

                    <Button
                        variant="ghost"
                        size="sm"
                        className={selectClass}
                        onClick={reset}
                    >
                        <X className="size-4" /> Reset
                    </Button>
                </div>
            </section>

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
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

            <Card>
                <CardHeader>
                    <CardTitle>Revenue Trend</CardTitle>
                </CardHeader>
                <CardContent>
                    {trend.length === 0 ? (
                        <p className="py-4 text-center text-sm text-slate-500">
                            No product sales in this period.
                        </p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {trend.slice(-20).map((row) => (
                                <div
                                    key={row.period}
                                    className="flex items-center gap-3"
                                >
                                    <span className="w-24 shrink-0 font-mono text-xs text-slate-500">
                                        {row.period}
                                    </span>
                                    <div className="h-2 flex-1 overflow-hidden rounded bg-slate-100">
                                        <div
                                            className="h-full rounded bg-[#1e3a5f]"
                                            style={{
                                                width: `${Math.min(100, (Number(row.revenue) / maxTrend) * 100)}%`,
                                            }}
                                        />
                                    </div>
                                    <span className="w-28 shrink-0 text-right font-mono text-xs text-slate-700">
                                        {money(row.revenue)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <ReportTable
                    title="By Category"
                    head={['Category', 'Products', 'Qty', 'Revenue', 'Profit']}
                    rows={byCategory.map((row) => [
                        row.label,
                        number(row.products),
                        qty(row.qty),
                        money(row.revenue),
                        money(row.profit),
                    ])}
                    empty="No category sales in this period."
                />

                <ReportTable
                    title="By Brand"
                    head={['Brand', 'Products', 'Qty', 'Revenue', 'Profit']}
                    rows={byBrand.map((row) => [
                        row.label,
                        number(row.products),
                        qty(row.qty),
                        money(row.revenue),
                        money(row.profit),
                    ])}
                    empty="No brand sales in this period."
                />
            </div>

            <ListCard>
                <ListCardHeader
                    icon={Package}
                    eyebrow="Performance"
                    title="Product Performance"
                    count={leaderboard.total}
                    description="Ranked by net revenue, tax excluded"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>SKU</ListHeadCell>
                        <ListHeadCell className="text-right">Qty</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Returned
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Unit Price
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Line Total
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {leaderboard.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No product sales found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Sell something to see performance here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            leaderboard.data.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell primary>
                                        {row.product_name}
                                    </ListCell>
                                    <ListCell>{row.sku ?? '—'}</ListCell>
                                    <ListCell>{qty(row.quantity)}</ListCell>
                                    <ListCell>
                                        {qty(row.returned_quantity ?? 0)}
                                    </ListCell>
                                    <ListCell>{money(row.unit_price)}</ListCell>
                                    <ListCell>{money(row.line_total)}</ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>

                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {leaderboard.data.length} of{' '}
                        {number(leaderboard.total)} sale lines
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                leaderboard.current_page > 1
                                    ? buildUrl(
                                          '/reports/products',
                                          leaderboard.current_page - 1,
                                      )
                                    : null
                            }
                        >
                            Prev
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {leaderboard.current_page} of{' '}
                            {leaderboard.last_page}
                        </span>
                        <Page
                            href={
                                leaderboard.current_page < leaderboard.last_page
                                    ? buildUrl(
                                          '/reports/products',
                                          leaderboard.current_page + 1,
                                      )
                                    : null
                            }
                        >
                            Next
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>

            <ReportTable
                title="Top Products by Margin"
                head={[
                    'Product',
                    'Orders',
                    'Qty',
                    'Returned',
                    'Revenue',
                    'Cost',
                    'Profit',
                    'Margin',
                ]}
                rows={byProduct
                    .slice(0, 25)
                    .map((row) => [
                        `${row.product_name}${row.sku ? ` (${row.sku})` : ''}`,
                        number(row.orders),
                        qty(row.qty),
                        money(row.returns),
                        money(row.revenue),
                        money(row.cost),
                        money(row.profit),
                        percent(row.margin),
                    ])}
                empty="No product sales in this period."
            />
        </main>
    );
}

ProductsReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/products' },
        { title: 'Products', href: '/reports/products' },
    ] satisfies BreadcrumbItem[],
};

function ReportTable({
    title,
    head,
    rows,
    empty,
}: {
    title: string;
    head: string[];
    rows: string[][];
    empty: string;
}) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                        {empty}
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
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
                )}
            </CardContent>
        </Card>
    );
}

function Page({
    href,
    children,
}: {
    href: string | null;
    children: React.ReactNode;
}) {
    return href ? (
        <Button variant="outline" size="sm" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="sm" disabled>
            {children}
        </Button>
    );
}
