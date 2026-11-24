import { Link, router } from '@inertiajs/react';
import { Banknote, FileDown, Info, Printer, Search, X } from 'lucide-react';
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
    method: string;
    direction: string;
    grain: string;
};

type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
};

type RegisterRow = {
    id: number;
    paid_at: string;
    payment_method: string;
    direction: string;
    amount: string;
    currency_code: string | null;
    reference_no: string | null;
    status: string;
    branch: string;
    received_by: string | null;
};

type SupplierRow = {
    id: number;
    created_at: string;
    amount: string;
    balance_after: string;
    note: string | null;
    supplier: string;
};

type Props = {
    filters: Filters;
    summary: Record<string, string | number>;
    bySource: {
        source: string;
        origin: string;
        count: number;
        amount: string;
    }[];
    byMethod: {
        method: string;
        direction: string;
        count: number;
        amount: string;
    }[];
    byBranch: {
        branch: string;
        direction: string;
        count: number;
        amount: string;
    }[];
    trend: {
        period: string;
        count: number;
        received: string;
        refunded: string;
        net: string;
    }[];
    register: Paginated<RegisterRow>;
    supplierRegister: Paginated<SupplierRow>;
    branches: Option[];
    methods: string[];
    canExport: boolean;
};

const selectClass = filterFieldClass;

export default function PaymentsReport({
    filters,
    summary,
    bySource,
    byMethod,
    byBranch,
    trend,
    register,
    supplierRegister,
    branches,
    methods,
    canExport,
}: Props) {
    const { money, number, dateTime } = useFormatters();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const query = (
        patch: Record<string, string | number | undefined> = {},
    ) => ({
        from,
        to,
        branch_id: filters.branch_id ?? undefined,
        method: filters.method || undefined,
        direction: filters.direction || undefined,
        grain: filters.grain,
        ...patch,
    });

    const apply = (patch: Record<string, string | number | undefined> = {}) =>
        router.get('/reports/payments', query(patch), {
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
        buildUrl('/reports/payments/export', 1).replace('page=1&', '');

    const cards: [string, string][] = [
        ['Customer Receipts', money(summary.received)],
        ['Transactions', number(summary.received_count)],
        ['Refunds Paid', money(summary.refunded)],
        ['Net Cash', money(summary.net_cash)],
        ['Stored Value Used', money(summary.redemption)],
        ['Supplier Payments', money(summary.supplier_paid)],
    ];

    const maxTrend = Math.max(1, ...trend.map((row) => Number(row.received)));

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Banknote className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Payments Report
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Customer money from the till register, supplier
                            disbursements from the payable ledger — never
                            merged.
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
                        value={filters.method}
                        onChange={(event) =>
                            apply({ method: event.target.value || undefined })
                        }
                        className={selectClass}
                    >
                        <option value="">All methods</option>
                        {methods.map((method) => (
                            <option key={method} value={method}>
                                {method.replace(/_/g, ' ')}
                            </option>
                        ))}
                    </select>

                    <select
                        value={filters.direction}
                        onChange={(event) =>
                            apply({
                                direction: event.target.value || undefined,
                            })
                        }
                        className={selectClass}
                    >
                        <option value="">In and out</option>
                        <option value="in">Received</option>
                        <option value="out">Paid out</option>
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
                        onClick={() => {
                            setFrom('');
                            setTo('');
                            router.get(
                                '/reports/payments',
                                {},
                                {
                                    preserveState: false,
                                    preserveScroll: false,
                                    replace: true,
                                },
                            );
                        }}
                    >
                        <X className="size-4" /> Reset
                    </Button>
                </div>
            </section>

            <section className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                    Stored-value redemptions are shown separately from receipts:
                    gift card and store credit top-ups are not recorded as
                    payments, so counting a redemption as cash received today
                    would overstate today's takings.
                </p>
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
                    <CardTitle>Cash Movement</CardTitle>
                </CardHeader>
                <CardContent>
                    {trend.length === 0 ? (
                        <p className="py-4 text-center text-sm text-slate-500">
                            No payments in this period.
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
                                                width: `${Math.min(100, (Number(row.received) / maxTrend) * 100)}%`,
                                            }}
                                        />
                                    </div>
                                    <span className="w-28 shrink-0 text-right font-mono text-xs text-slate-700">
                                        {money(row.received)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-3">
                <ReportTable
                    title="By Source"
                    head={['Source', 'Origin', 'Count', 'Amount']}
                    rows={bySource.map((row) => [
                        row.source,
                        row.origin,
                        number(row.count),
                        money(row.amount),
                    ])}
                    empty="No payments in this period."
                />

                <ReportTable
                    title="By Method"
                    head={['Method', 'Dir', 'Count', 'Amount']}
                    rows={byMethod.map((row) => [
                        `${row.method}`.replace(/_/g, ' '),
                        row.direction === 'in' ? 'In' : 'Out',
                        number(row.count),
                        money(row.amount),
                    ])}
                    empty="No payments in this period."
                />

                <ReportTable
                    title="By Branch"
                    head={['Branch', 'Dir', 'Count', 'Amount']}
                    rows={byBranch.map((row) => [
                        row.branch,
                        row.direction === 'in' ? 'In' : 'Out',
                        number(row.count),
                        money(row.amount),
                    ])}
                    empty="No payments in this period."
                />
            </div>

            <ListCard>
                <ListCardHeader
                    icon={Banknote}
                    eyebrow="Register"
                    title="Customer Payments"
                    count={register.total}
                    description="Settled movement on the till register"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Paid At</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Method</ListHeadCell>
                        <ListHeadCell>Direction</ListHeadCell>
                        <ListHeadCell>Reference</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Amount
                        </ListHeadCell>
                        <ListHeadCell>Handled By</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {register.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No payments found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Ring up a sale or record a collection to
                                        see movement here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            register.data.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell>{dateTime(row.paid_at)}</ListCell>
                                    <ListCell>{row.branch}</ListCell>
                                    <ListCell>
                                        {`${row.payment_method}`.replace(
                                            /_/g,
                                            ' ',
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        {row.direction === 'in'
                                            ? 'Received'
                                            : 'Paid out'}
                                    </ListCell>
                                    <ListCell>
                                        {row.reference_no ?? '—'}
                                    </ListCell>
                                    <ListCell>{money(row.amount)}</ListCell>
                                    <ListCell>
                                        {row.received_by ?? '—'}
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>

                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {register.data.length} of{' '}
                        {number(register.total)} payments
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                register.current_page > 1
                                    ? buildUrl(
                                          '/reports/payments',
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
                                          '/reports/payments',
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
                    icon={Banknote}
                    eyebrow="Payables"
                    title="Supplier Payments"
                    count={supplierRegister.total}
                    description="Read from the supplier ledger, not the till register"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Recorded</ListHeadCell>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell>Note</ListHeadCell>
                        <ListHeadCell className="text-right">Paid</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Balance After
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {supplierRegister.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No supplier payments
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Record a payment against a purchase to
                                        see it here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            supplierRegister.data.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell>
                                        {dateTime(row.created_at)}
                                    </ListCell>
                                    <ListCell>{row.supplier}</ListCell>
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
                        Showing {supplierRegister.data.length} of{' '}
                        {number(supplierRegister.total)} payments
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                supplierRegister.current_page > 1
                                    ? buildUrl(
                                          '/reports/payments',
                                          supplierRegister.current_page - 1,
                                      )
                                    : null
                            }
                        >
                            Prev
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {supplierRegister.current_page} of{' '}
                            {supplierRegister.last_page}
                        </span>
                        <Page
                            href={
                                supplierRegister.current_page <
                                supplierRegister.last_page
                                    ? buildUrl(
                                          '/reports/payments',
                                          supplierRegister.current_page + 1,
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

PaymentsReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/payments' },
        { title: 'Payments', href: '/reports/payments' },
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
                                            className={`py-2 pr-3 font-medium ${index > 1 ? 'text-right' : ''}`}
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
                                                className={`py-2 pr-3 ${cellIndex > 1 ? 'text-right font-mono' : ''}`}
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
