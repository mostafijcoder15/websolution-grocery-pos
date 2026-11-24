import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    ReceiptText,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
} from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    CustomerBranchOption,
    CustomerPayment,
    CustomerPaymentFilters,
    CustomerPaymentPage,
    CustomerPaymentSummary,
} from '@/types/customer';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function formatDateTime(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

function Select({
    value,
    onChange,
    options,
    ariaLabel,
}: {
    value: string;
    onChange: (value: string) => void;
    options: [string, string][];
    ariaLabel: string;
}) {
    return (
        <select
            aria-label={ariaLabel}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="border-input h-9 rounded-md border bg-white px-3 text-sm outline-none"
        >
            {options.map(([optionValue, label]) => (
                <option key={optionValue} value={optionValue}>
                    {label}
                </option>
            ))}
        </select>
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
        <Button variant="outline" size="icon" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="icon" disabled>
            {children}
        </Button>
    );
}

export default function Index({
    payments,
    filters,
    summary,
    branchOptions,
    canPay,
}: {
    payments: CustomerPaymentPage;
    filters: CustomerPaymentFilters;
    summary: CustomerPaymentSummary;
    branchOptions: CustomerBranchOption[];
    canPay: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/customers/payments',
            {
                ...filters,
                search: search || undefined,
                ...patch,
                page: undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) apply({});
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search]);
    const pageHref = (page: number) =>
        `/customers/payments?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Customer Payments
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Due collections with sale allocation and receipts.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button size="sm" className="h-9" variant="outline" asChild>
                        <Link href="/customers/due">Due List</Link>
                    </Button>
                    {canPay && (
                        <Button
                            size="sm"
                            className="h-9"
                            variant="outline"
                            asChild
                        >
                            <Link href="/customers/ledger">Ledger</Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Collections
                    </span>
                    <span className="block text-lg font-bold text-slate-900">
                        {summary.total.toLocaleString()}
                    </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Total Collected
                    </span>
                    <span className="block text-lg font-bold text-emerald-700">
                        {money(summary.totalAmount)}
                    </span>
                </div>
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search customer, reference or note..."
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                            aria-label="Clear search"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <Select
                    ariaLabel="Method filter"
                    value={filters.method ?? ''}
                    onChange={(value) => apply({ method: value || undefined })}
                    options={[
                        ['', 'All methods'],
                        ['cash', 'Cash'],
                        ['card', 'Card'],
                        ['mobile', 'Mobile'],
                        ['bank', 'Bank'],
                    ]}
                />
                <Select
                    ariaLabel="Branch filter"
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map((option): [string, string] => [
                            String(option.id),
                            option.name,
                        ]),
                    ]}
                />
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Method</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Amount
                        </ListHeadCell>
                        <ListHeadCell>Paid At</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {payments.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No payments found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Collect a due from the due list to
                                        record it here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            payments.data.map((payment: CustomerPayment) => (
                                <ListRow key={payment.id}>
                                    <ListCell primary>
                                        <span className="font-medium text-slate-900">
                                            {payment.customer_name ??
                                                `Customer #${payment.party_id}`}
                                        </span>
                                        <span className="block text-xs text-slate-400">
                                            {payment.customer_phone ??
                                                payment.note ??
                                                ''}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <span className="capitalize">
                                            {payment.payment_method ?? '—'}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono font-medium text-emerald-700">
                                            {money(payment.amount)}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {formatDateTime(payment.paid_at)}
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8"
                                            asChild
                                        >
                                            <Link
                                                href={`/customers/payments/${payment.id}`}
                                            >
                                                <ReceiptText className="size-3.5" />{' '}
                                                Receipt
                                            </Link>
                                        </Button>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {payments.data.length} of{' '}
                        {payments.total.toLocaleString()} payments
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                payments.current_page > 1
                                    ? pageHref(payments.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {payments.current_page} of {payments.last_page}
                        </span>
                        <Page
                            href={
                                payments.current_page < payments.last_page
                                    ? pageHref(payments.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
        </main>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers' },
        { title: 'Customer Payments', href: '/customers/payments' },
    ] satisfies BreadcrumbItem[],
};
