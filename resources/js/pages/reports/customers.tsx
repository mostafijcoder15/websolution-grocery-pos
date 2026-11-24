import { Link, router } from '@inertiajs/react';
import { FileDown, Printer, Search, Users, X } from 'lucide-react';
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
    customer_id: number | null;
    search: string;
    grain: string;
};

type CustomerRow = {
    id: number;
    name: string;
    phone: string | null;
    orders: number;
    revenue: string;
    returns: string;
    returns_count: number;
    net_revenue: string;
    paid: string;
    due: string;
    balance: string;
    cached_balance: string;
    last_visit_at: string | null;
};

type Props = {
    filters: Filters;
    summary: Record<string, string | number>;
    byCustomer: CustomerRow[];
    byPaymentMethod: { method: string; count: number; amount: string }[];
    leaders: {
        by_revenue: CustomerRow[];
        by_balance: CustomerRow[];
    };
    register: {
        data: {
            id: number;
            sale_no: string;
            sale_date: string;
            total: string;
            paid_amount: string;
            due_amount: string;
            payment_status: string;
            customer: string;
        }[];
        current_page: number;
        last_page: number;
        total: number;
    };
    branches: Option[];
    canExport: boolean;
};

const selectClass = filterFieldClass;

export default function CustomersReport({
    filters,
    summary,
    byCustomer,
    byPaymentMethod,
    leaders,
    register,
    branches,
    canExport,
}: Props) {
    const { money, number, date } = useFormatters();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [search, setSearch] = useState(filters.search ?? '');

    const query = (
        patch: Record<string, string | number | undefined> = {},
    ) => ({
        from,
        to,
        branch_id: filters.branch_id ?? undefined,
        customer_id: filters.customer_id ?? undefined,
        search: search || undefined,
        grain: filters.grain,
        ...patch,
    });

    const apply = (patch: Record<string, string | number | undefined> = {}) =>
        router.get('/reports/customers', query(patch), {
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
        buildUrl('/reports/customers/export', 1).replace('page=1&', '');

    const reset = () => {
        setSearch('');
        setFrom('');
        setTo('');
        router.get(
            '/reports/customers',
            {},
            { preserveState: false, preserveScroll: false, replace: true },
        );
    };

    const cards: [string, string][] = [
        ['Net Revenue', money(summary.net_revenue)],
        ['Gross Revenue', money(summary.revenue)],
        ['Orders', number(summary.orders)],
        ['Buyers', number(summary.buyers)],
        ['Average Order', money(summary.average_order)],
        ['Collected', money(summary.collected)],
        [
            'Returns',
            `${number(summary.returns_count)} · ${money(summary.returns)}`,
        ],
        ['Refunded', money(summary.refunded)],
        ['Receivable', money(summary.receivable)],
        ['Advances', money(summary.advance)],
    ];

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Users className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Customers Report
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Purchase history, collections, refunds and
                            outstanding balances from the customer ledger.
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
                        placeholder="Search customer name or phone..."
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

            <div className="grid items-start gap-4 xl:grid-cols-3">
                <ReportTable
                    title="Top by Revenue"
                    head={['Customer', 'Orders', 'Revenue']}
                    rows={leaders.by_revenue.map((row) => [
                        row.name,
                        number(row.orders),
                        money(row.revenue),
                    ])}
                    empty="No customer sales in this period."
                />

                <ReportTable
                    title="Top by Outstanding"
                    head={['Customer', 'Balance']}
                    rows={leaders.by_balance.map((row) => [
                        row.name,
                        money(row.balance),
                    ])}
                    empty="No outstanding balances."
                />

                <ReportTable
                    title="Collections by Method"
                    head={['Method', 'Count', 'Amount']}
                    rows={byPaymentMethod.map((row) => [
                        row.method.replace(/_/g, ' '),
                        number(row.count),
                        money(row.amount),
                    ])}
                    empty="No collections in this period."
                />
            </div>

            <ListCard>
                <ListCardHeader
                    icon={Users}
                    eyebrow="Customers"
                    title="Customer Wise Summary"
                    count={byCustomer.length}
                    description="Balances read from the customer ledger"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Phone</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Orders
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Revenue
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Returns
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Net</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Balance
                        </ListHeadCell>
                        <ListHeadCell>Last Visit</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {byCustomer.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No customers found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Ring up a sale against a customer to see
                                        them here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            byCustomer.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell primary>{row.name}</ListCell>
                                    <ListCell>{row.phone ?? '—'}</ListCell>
                                    <ListCell>{number(row.orders)}</ListCell>
                                    <ListCell>{money(row.revenue)}</ListCell>
                                    <ListCell>
                                        {number(row.returns_count)} ·{' '}
                                        {money(row.returns)}
                                    </ListCell>
                                    <ListCell>
                                        {money(row.net_revenue)}
                                    </ListCell>
                                    <ListCell>{money(row.balance)}</ListCell>
                                    <ListCell>
                                        {row.last_visit_at
                                            ? date(row.last_visit_at)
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
                    icon={Users}
                    eyebrow="Register"
                    title="Customer Invoices"
                    count={register.total}
                    description="Sales raised against customers"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Invoice</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Paid</ListHeadCell>
                        <ListHeadCell className="text-right">Due</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {register.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-8 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No invoices found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Sales against customers appear here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            register.data.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell primary>{row.sale_no}</ListCell>
                                    <ListCell>{date(row.sale_date)}</ListCell>
                                    <ListCell>{row.customer}</ListCell>
                                    <ListCell>{money(row.total)}</ListCell>
                                    <ListCell>
                                        {money(row.paid_amount)}
                                    </ListCell>
                                    <ListCell>{money(row.due_amount)}</ListCell>
                                    <ListCell>
                                        {row.payment_status.replace(/_/g, ' ')}
                                    </ListCell>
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
                                          '/reports/customers',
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
                                          '/reports/customers',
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
        </main>
    );
}

CustomersReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/customers' },
        { title: 'Customers', href: '/reports/customers' },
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
