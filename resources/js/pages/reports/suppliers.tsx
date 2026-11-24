import { Link, router } from '@inertiajs/react';
import { FileDown, Printer, Search, Truck, X } from 'lucide-react';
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
    supplier_id: number | null;
    type: string;
    search: string;
    grain: string;
};

type Props = {
    filters: Filters;
    summary: Record<string, string | number>;
    aging: {
        bucket_30: string;
        bucket_60: string;
        bucket_90: string;
        bucket_over_90: string;
        total: string;
    };
    trend: {
        period: string;
        invoices: number;
        spend: string;
        paid: string;
        due: string;
    }[];
    bySupplier: {
        id: number;
        name: string;
        phone: string | null;
        is_active: boolean;
        invoices: number;
        spend: string;
        returns: string;
        returns_count: number;
        paid: string;
        due: string;
        balance: string;
        cached_balance: string;
        last_purchase: string | null;
    }[];
    byProduct: {
        product_id: number;
        product_name: string;
        sku: string | null;
        invoices: number;
        qty: number;
        cost: string;
        tax: string;
    }[];
    register: {
        data: {
            id: number;
            purchase_no: string;
            purchase_date: string;
            due_date: string | null;
            total: string;
            paid_amount: string;
            due_amount: string;
            supplier: string;
        }[];
        current_page: number;
        last_page: number;
        total: number;
    };
    ledger: {
        data: {
            id: number;
            created_at: string;
            type: string;
            amount: string;
            balance_after: string;
            note: string | null;
            supplier: string;
        }[];
        current_page: number;
        last_page: number;
        total: number;
    };
    branches: Option[];
    suppliers: Option[];
    ledgerTypes: string[];
    canExport: boolean;
};

const selectClass = filterFieldClass;

export default function SuppliersReport({
    filters,
    summary,
    aging,
    trend,
    bySupplier,
    byProduct,
    register,
    ledger,
    branches,
    suppliers,
    ledgerTypes,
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
        supplier_id: filters.supplier_id ?? undefined,
        type: filters.type || undefined,
        search: search || undefined,
        grain: filters.grain,
        ...patch,
    });

    const apply = (patch: Record<string, string | number | undefined> = {}) =>
        router.get('/reports/suppliers', query(patch), {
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
        buildUrl('/reports/suppliers/export', 1).replace('page=1&', '');

    const reset = () => {
        setSearch('');
        setFrom('');
        setTo('');
        router.get(
            '/reports/suppliers',
            {},
            { preserveState: false, preserveScroll: false, replace: true },
        );
    };

    const cards: [string, string][] = [
        ['Net Spend', money(summary.spend)],
        ['Invoices', number(summary.invoices)],
        ['Suppliers', number(summary.suppliers)],
        ['Paid', money(summary.paid)],
        ['Outstanding', money(summary.payable)],
        ['Advances', money(summary.advance)],
        [
            'Returns',
            `${number(summary.returns_count)} · ${money(summary.returns)}`,
        ],
        ['Refunded', money(summary.refunded)],
    ];

    const maxTrend = Math.max(1, ...trend.map((row) => Number(row.spend)));

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Truck className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Suppliers Report
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Payables from the supplier ledger — spend is net of
                            returns, balances are read from the ledger chain.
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
                        value={String(filters.supplier_id ?? '')}
                        onChange={(event) =>
                            apply({
                                supplier_id: event.target.value
                                    ? Number(event.target.value)
                                    : undefined,
                            })
                        }
                        className={selectClass}
                    >
                        <option value="">All suppliers</option>
                        {suppliers.map((option) => (
                            <option key={option.id} value={option.id}>
                                {option.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={filters.type}
                        onChange={(event) =>
                            apply({ type: event.target.value || undefined })
                        }
                        className={selectClass}
                    >
                        <option value="">All ledger types</option>
                        {ledgerTypes.map((type) => (
                            <option key={type} value={type}>
                                {type.replace(/_/g, ' ')}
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

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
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
                        <CardTitle>Payable Ageing</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-0.5">
                        <Line
                            label="0 – 30 days"
                            value={money(aging.bucket_30)}
                        />
                        <Line
                            label="31 – 60 days"
                            value={money(aging.bucket_60)}
                        />
                        <Line
                            label="61 – 90 days"
                            value={money(aging.bucket_90)}
                        />
                        <Line
                            label="Over 90 days"
                            value={money(aging.bucket_over_90)}
                        />
                        <Line
                            label="Total Outstanding"
                            value={money(aging.total)}
                            bold
                            accent
                        />
                        <p className="pt-3 text-xs text-slate-500">
                            Covers every open payable, not just the selected
                            period, and is measured from the agreed due date (or
                            the purchase date when no terms were set).
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Spend Trend</CardTitle>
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
                                                    width: `${Math.min(100, (Number(row.spend) / maxTrend) * 100)}%`,
                                                }}
                                            />
                                        </div>
                                        <span className="w-28 shrink-0 text-right font-mono text-xs text-slate-700">
                                            {money(row.spend)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <ReportTable
                title="Top Purchased Products"
                head={['Product', 'Invoices', 'Qty', 'Cost', 'Tax']}
                rows={byProduct
                    .slice(0, 20)
                    .map((row) => [
                        `${row.product_name}${row.sku ? ` (${row.sku})` : ''}`,
                        number(row.invoices),
                        qty(row.qty),
                        money(row.cost),
                        money(row.tax),
                    ])}
                empty="No product purchases in this period."
            />

            <ListCard>
                <ListCardHeader
                    icon={Truck}
                    eyebrow="Suppliers"
                    title="Supplier Wise Summary"
                    count={bySupplier.length}
                    description="Balances read from the supplier ledger"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Invoices
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Spend
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Returns
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Paid</ListHeadCell>
                        <ListHeadCell className="text-right">Due</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Balance
                        </ListHeadCell>
                        <ListHeadCell>Last Purchase</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {bySupplier.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No supplier purchases
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Record a purchase to see suppliers here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            bySupplier.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell primary>{row.name}</ListCell>
                                    <ListCell>{number(row.invoices)}</ListCell>
                                    <ListCell>{money(row.spend)}</ListCell>
                                    <ListCell>
                                        {number(row.returns_count)} ·{' '}
                                        {money(row.returns)}
                                    </ListCell>
                                    <ListCell>{money(row.paid)}</ListCell>
                                    <ListCell>{money(row.due)}</ListCell>
                                    <ListCell>{money(row.balance)}</ListCell>
                                    <ListCell>
                                        {row.last_purchase
                                            ? date(row.last_purchase)
                                            : '—'}
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
            </ListCard>

            <ListCard>
                <ListCardHeader
                    icon={Truck}
                    eyebrow="Register"
                    title="Purchase Invoices"
                    count={register.total}
                    description="Purchase invoices matching the current filters"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Purchase No</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell>Due Date</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Paid</ListHeadCell>
                        <ListHeadCell className="text-right">Due</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {register.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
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
                            register.data.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell primary>
                                        {row.purchase_no}
                                    </ListCell>
                                    <ListCell>
                                        {date(row.purchase_date)}
                                    </ListCell>
                                    <ListCell>{row.supplier}</ListCell>
                                    <ListCell>
                                        {row.due_date
                                            ? date(row.due_date)
                                            : '—'}
                                    </ListCell>
                                    <ListCell>{money(row.total)}</ListCell>
                                    <ListCell>
                                        {money(row.paid_amount)}
                                    </ListCell>
                                    <ListCell>{money(row.due_amount)}</ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>

                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {register.data.length} of{' '}
                        {number(register.total)} invoices
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                register.current_page > 1
                                    ? buildUrl(
                                          '/reports/suppliers',
                                          register.current_page - 1,
                                      )
                                    : null
                            }
                        >
                            Prev
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {register.current_page} of {register.last_page}
                        </span>
                        <Page
                            href={
                                register.current_page < register.last_page
                                    ? buildUrl(
                                          '/reports/suppliers',
                                          register.current_page + 1,
                                      )
                                    : null
                            }
                        >
                            Next
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>

            <ListCard>
                <ListCardHeader
                    icon={Truck}
                    eyebrow="Payables"
                    title="Supplier Ledger"
                    count={ledger.total}
                    description="Every movement recorded against a supplier"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Recorded</ListHeadCell>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Note</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Amount
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Balance After
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {ledger.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No ledger entries
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Purchases, payments and returns against
                                        suppliers appear here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            ledger.data.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell>{date(row.created_at)}</ListCell>
                                    <ListCell primary>{row.supplier}</ListCell>
                                    <ListCell>
                                        {row.type.replace(/_/g, ' ')}
                                    </ListCell>
                                    <ListCell>{row.note ?? '—'}</ListCell>
                                    <ListCell>{money(row.amount)}</ListCell>
                                    <ListCell>
                                        {money(row.balance_after)}
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>

                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {ledger.data.length} of {number(ledger.total)}{' '}
                        entries
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                ledger.current_page > 1
                                    ? buildUrl(
                                          '/reports/suppliers',
                                          ledger.current_page - 1,
                                      )
                                    : null
                            }
                        >
                            Prev
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {ledger.current_page} of {ledger.last_page}
                        </span>
                        <Page
                            href={
                                ledger.current_page < ledger.last_page
                                    ? buildUrl(
                                          '/reports/suppliers',
                                          ledger.current_page + 1,
                                      )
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

SuppliersReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/suppliers' },
        { title: 'Suppliers', href: '/reports/suppliers' },
    ] satisfies BreadcrumbItem[],
};

function Line({
    label,
    value,
    bold,
    accent,
}: {
    label: string;
    value: string;
    bold?: boolean;
    accent?: boolean;
}) {
    return (
        <div
            className={`flex items-center justify-between gap-4 rounded px-2 py-1.5 ${
                accent ? 'mt-1 bg-[#1b5bb5] text-white' : 'text-slate-700'
            } ${bold ? 'font-semibold' : ''}`}
        >
            <span className="text-sm">{label}</span>
            <span className="font-mono text-sm tabular-nums">{value}</span>
        </div>
    );
}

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
