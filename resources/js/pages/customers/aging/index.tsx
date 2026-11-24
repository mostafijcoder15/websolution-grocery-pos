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
    CustomerAgingRow,
    CustomerAgingSummary,
    CustomerBranchOption,
} from '@/types/customer';
import type { Paginated } from '@/types/company';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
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
    rows,
    filters,
    summary,
    branchOptions,
}: {
    rows: Paginated<CustomerAgingRow>;
    filters: { search: string | null; branch: string | null };
    summary: CustomerAgingSummary;
    branchOptions: CustomerBranchOption[];
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/customers/aging',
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
        `/customers/aging?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;

    const buckets: [string, keyof CustomerAgingSummary][] = [
        ['0–30 days', 'bucket30'],
        ['31–60 days', 'bucket60'],
        ['61–90 days', 'bucket90'],
        ['90+ days', 'bucketOver90'],
    ];

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Due Aging
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Invoice-wise outstanding by age of sale. Total
                        receivable {money(summary.totalReceivable)}
                        {Number(summary.totalAdvance) < 0 &&
                            ` · advances ${money(summary.totalAdvance)}`}
                        .
                    </p>
                </div>
                <Button size="sm" className="h-9" variant="outline" asChild>
                    <Link href="/customers/due">Due List</Link>
                </Button>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                {buckets.map(([label, key]) => (
                    <div
                        key={key}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
                    >
                        <span className="block text-xs text-slate-500">
                            {label}
                        </span>
                        <span className="block text-lg font-bold text-slate-900">
                            {money(summary[key])}
                        </span>
                    </div>
                ))}
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search name or phone..."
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
                        <ListHeadCell className="text-right">0–30</ListHeadCell>
                        <ListHeadCell className="text-right">
                            31–60
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            61–90
                        </ListHeadCell>
                        <ListHeadCell className="text-right">90+</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Opening
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total Due
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {rows.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No aged dues
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Outstanding invoices will age here by
                                        sale date.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            rows.data.map((row: CustomerAgingRow) => (
                                <ListRow key={row.id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/customers/${row.id}/statement`}
                                            className="font-medium text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {row.name}
                                        </Link>
                                        <span className="block text-xs text-slate-400">
                                            {row.phone ?? ''}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono">
                                            {money(row.bucket_30)}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono">
                                            {money(row.bucket_60)}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono">
                                            {money(row.bucket_90)}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span
                                            className={`font-mono ${Number(row.bucket_over_90 ?? 0) > 0 ? 'font-medium text-red-600' : ''}`}
                                        >
                                            {money(row.bucket_over_90)}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono text-slate-500">
                                            {money(row.unallocated_due)}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono font-medium text-red-600">
                                            {money(row.current_balance)}
                                        </span>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {rows.data.length} of{' '}
                        {rows.total.toLocaleString()} customers
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                rows.current_page > 1
                                    ? pageHref(rows.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {rows.current_page} of {rows.last_page}
                        </span>
                        <Page
                            href={
                                rows.current_page < rows.last_page
                                    ? pageHref(rows.current_page + 1)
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
        { title: 'Due Aging', href: '/customers/aging' },
    ] satisfies BreadcrumbItem[],
};
