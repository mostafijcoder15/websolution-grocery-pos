import { Link, router } from '@inertiajs/react';
import { FileDown, LineChart, Printer, Receipt, Search, X } from 'lucide-react';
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
    supplier_id: number | null;
    category_id: number | null;
    search: string;
    grain: string;
};

type Props = {
    filters: Filters;
    summary: Record<string, string | number>;
    trend: {
        period: string;
        invoices: number;
        total: string;
        paid: string;
        due: string;
    }[];
    bySupplier: {
        supplier_id: number;
        supplier: string;
        invoices: number;
        total: string;
        paid: string;
        due: string;
        balance: string;
    }[];
    byProduct: {
        product_id: number;
        product_name: string;
        sku: string | null;
        qty: number;
        cost: string;
        tax: string;
        total: string;
    }[];
    byCategory: {
        category: string;
        invoices: number;
        qty: number;
        cost: string;
    }[];
    byBranch: {
        branch: string;
        invoices: number;
        total: string;
        paid: string;
        due: string;
    }[];
    returns: {
        count: number;
        qty: number;
        amount: string;
        refunded: string;
        by_supplier: { label: string; count: number; amount: string }[];
    };
    invoices: {
        data: {
            id: number;
            purchase_no: string;
            purchase_date: string;
            supplier: string;
            currency_code: string | null;
            total: string;
            paid_amount: string;
            due_amount: string;
        }[];
        current_page: number;
        last_page: number;
        total: number;
    };
    branches: Option[];
    warehouses: Option[];
    categories: Option[];
    canExport: boolean;
};

const selectClass =
    'h-9 rounded-md border border-slate-200 bg-white px-3 text-sm';

export default function PurchasesReport({
    filters,
    summary,
    trend,
    bySupplier,
    byProduct,
    byCategory,
    byBranch,
    returns,
    invoices,
    branches,
    warehouses,
    categories,
    canExport,
}: Props) {
    const { money, number, qty, date } = useFormatters();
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
        supplier_id: filters.supplier_id ?? undefined,
        category_id: filters.category_id ?? undefined,
        search: search || undefined,
        grain: filters.grain,
        ...patch,
    });

    const apply = (patch: Record<string, string | number | undefined> = {}) =>
        router.get('/reports/purchases', query(patch), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    const reset = () => {
        setSearch('');
        setFrom('');
        setTo('');
        router.get(
            '/reports/purchases',
            {},
            { preserveState: false, preserveScroll: false, replace: true },
        );
    };

    const exportUrl = () => {
        const params = new URLSearchParams();

        for (const [key, value] of Object.entries(query())) {
            if (value !== undefined && value !== null && value !== '') {
                params.set(key, String(value));
            }
        }

        return `/reports/purchases/export?${params.toString()}`;
    };

    const pageHref = (page: number) => {
        const params = new URLSearchParams();

        for (const [key, value] of Object.entries(query({ page }))) {
            if (value !== undefined && value !== null && value !== '') {
                params.set(key, String(value));
            }
        }

        return `/reports/purchases?${params.toString()}`;
    };

    const cards: [string, string][] = [
        ['Total Spend', money(summary.total)],
        ['Invoices', number(summary.invoices)],
        ['Suppliers', number(summary.suppliers)],
        ['Discount', money(summary.discount)],
        ['Discount', money(summary.discount)],
        ['Shipping', money(summary.shipping)],
        ['Paid', money(summary.paid)],
        ['Due', money(summary.due)],
        ['Returns', `${number(returns.count)} · ${money(returns.amount)}`],
        ['Refunded', money(returns.refunded)],
    ];

    const maxTrend = Math.max(1, ...trend.map((row) => Number(row.total)));

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <LineChart className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Purchases Report
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Aggregated in the database — total spend is already
                            net of completed purchase returns.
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
                        placeholder="Search purchase no or reference..."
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
                        value={String(filters.warehouse_id ?? '')}
                        onChange={(event) =>
                            apply({
                                warehouse_id: event.target.value
                                    ? Number(event.target.value)
                                    : undefined,
                            })
                        }
                        className={selectClass}
                    >
                        <option value="">All warehouses</option>
                        {warehouses.map((option) => (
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

            <Card>
                <CardHeader>
                    <CardTitle>Purchase Trend</CardTitle>
                </CardHeader>
                <CardContent>
                    {trend.length === 0 ? (
                        <p className="py-4 text-center text-sm text-slate-500">
                            No purchases in this period.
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
                                                width: `${Math.min(100, (Number(row.total) / maxTrend) * 100)}%`,
                                            }}
                                        />
                                    </div>
                                    <span className="w-28 shrink-0 text-right font-mono text-xs text-slate-700">
                                        {money(row.total)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <ReportTable
                    title="By Supplier"
                    head={['Supplier', 'Invoices', 'Gross', 'Paid', 'Due']}
                    rows={bySupplier.map((row) => [
                        row.supplier,
                        number(row.invoices),
                        money(row.total),
                        money(row.paid),
                        money(row.due),
                    ])}
                    empty="No supplier purchases in this period."
                />

                <ReportTable
                    title="By Category"
                    head={['Category', 'Invoices', 'Qty', 'Cost']}
                    rows={byCategory.map((row) => [
                        row.category,
                        number(row.invoices),
                        qty(row.qty),
                        money(row.cost),
                    ])}
                    empty="No category purchases in this period."
                />

                <ReportTable
                    title="By Product"
                    head={['Product', 'Qty', 'Unit Cost', 'Tax', 'Total']}
                    rows={byProduct
                        .slice(0, 15)
                        .map((row) => [
                            `${row.product_name}${row.sku ? ` (${row.sku})` : ''}`,
                            qty(row.qty),
                            money(row.cost),
                            money(row.tax),
                            money(row.total),
                        ])}
                    empty="No product purchases in this period."
                />

                <ReportTable
                    title="By Branch"
                    head={['Branch', 'Invoices', 'Gross', 'Paid', 'Due']}
                    rows={byBranch.map((row) => [
                        row.branch,
                        number(row.invoices),
                        money(row.total),
                        money(row.paid),
                        money(row.due),
                    ])}
                    empty="No branch purchases in this period."
                />

                <ReportTable
                    title={`Purchase Returns (${number(returns.count)})`}
                    head={['Supplier', 'Returns', 'Amount']}
                    rows={returns.by_supplier.map((row) => [
                        row.label,
                        number(row.count),
                        money(row.amount),
                    ])}
                    empty="No purchase returns in this period."
                />
            </div>

            <ListCard>
                <ListCardHeader
                    icon={Receipt}
                    eyebrow="Transactions"
                    title="Invoices"
                    count={invoices.total}
                    description="Purchase invoices matching the current filters"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Purchase No</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Paid</ListHeadCell>
                        <ListHeadCell className="text-right">Due</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {invoices.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No purchases found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Record a purchase to see it here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            invoices.data.map((invoice) => (
                                <ListRow key={invoice.id}>
                                    <ListCell primary>
                                        {invoice.purchase_no}
                                    </ListCell>
                                    <ListCell>
                                        {date(invoice.purchase_date)}
                                    </ListCell>
                                    <ListCell>{invoice.supplier}</ListCell>
                                    <ListCell>{money(invoice.total)}</ListCell>
                                    <ListCell>
                                        {money(invoice.paid_amount)}
                                    </ListCell>
                                    <ListCell>
                                        {money(invoice.due_amount)}
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>

                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {invoices.data.length} of{' '}
                        {number(invoices.total)} invoices
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                invoices.current_page > 1
                                    ? pageHref(invoices.current_page - 1)
                                    : null
                            }
                        >
                            Prev
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {invoices.current_page} of {invoices.last_page}
                        </span>
                        <Page
                            href={
                                invoices.current_page < invoices.last_page
                                    ? pageHref(invoices.current_page + 1)
                                    : null
                            }
                        >
                            Next
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
        </main>
    );
}

PurchasesReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/purchases' },
        { title: 'Purchases', href: '/reports/purchases' },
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
