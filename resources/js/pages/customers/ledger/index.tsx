import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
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
    CustomerLedgerFilters,
    CustomerLedgerPage,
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
    entries,
    filters,
}: {
    entries: CustomerLedgerPage;
    filters: CustomerLedgerFilters;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/customers/ledger',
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
        `/customers/ledger?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Customer Ledger
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Append-only dues trail across all customers.
                    </p>
                </div>
                <Button size="sm" className="h-9" variant="outline" asChild>
                    <Link href="/customers/payments">Payments</Link>
                </Button>
            </header>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search customer or note..."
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
                    ariaLabel="Type filter"
                    value={filters.type ?? ''}
                    onChange={(value) => apply({ type: value || undefined })}
                    options={[
                        ['', 'All types'],
                        ['opening', 'Opening'],
                        ['sale', 'Sale'],
                        ['payment', 'Payment'],
                        ['credit', 'Credit'],
                        ['debit', 'Debit'],
                        ['adjustment', 'Adjustment'],
                    ]}
                />
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Amount
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Balance
                        </ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {entries.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No ledger entries
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Opening balances, sales and payments
                                        will appear here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            entries.data.map((entry) => (
                                <ListRow key={entry.id}>
                                    <ListCell primary>
                                        <span className="font-medium text-slate-900">
                                            {entry.customer?.name ??
                                                `#${entry.id}`}
                                        </span>
                                        <span className="block text-xs text-slate-400">
                                            {entry.note ?? ''}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <span className="capitalize">
                                            {entry.type}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span
                                            className={`font-mono font-medium ${Number(entry.amount ?? 0) < 0 ? 'text-emerald-700' : 'text-slate-900'}`}
                                        >
                                            {money(entry.amount)}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono">
                                            {money(entry.balance_after)}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {formatDateTime(entry.created_at)}
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {entries.data.length} of{' '}
                        {entries.total.toLocaleString()} entries
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                entries.current_page > 1
                                    ? pageHref(entries.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {entries.current_page} of {entries.last_page}
                        </span>
                        <Page
                            href={
                                entries.current_page < entries.last_page
                                    ? pageHref(entries.current_page + 1)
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
        { title: 'Customer Ledger', href: '/customers/ledger' },
    ] satisfies BreadcrumbItem[],
};
