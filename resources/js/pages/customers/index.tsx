import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Plus,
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
    StatusDot,
} from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Customer,
    CustomerBranchOption,
    CustomerFilters,
    CustomerGroupOption,
    CustomerPage,
    CustomerSummary,
} from '@/types/customer';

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
    customers,
    filters,
    summary,
    groupOptions,
    branchOptions,
    canCreate,
    canPay,
}: {
    customers: CustomerPage;
    filters: CustomerFilters;
    summary: CustomerSummary;
    groupOptions: CustomerGroupOption[];
    branchOptions: CustomerBranchOption[];
    canCreate: boolean;
    canPay?: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/customers',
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
        `/customers?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        All Customers
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Customer profiles with groups, dues and history.
                    </p>
                </div>
                {canCreate && (
                    <Button size="sm" className="h-9" asChild>
                        <Link href="/customers/create">
                            <Plus className="size-4" /> New Customer
                        </Link>
                    </Button>
                )}
            </header>
            <section className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Total Customers
                    </span>
                    <span className="block text-lg font-bold text-slate-900">
                        {summary.total.toLocaleString()}
                    </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">Active</span>
                    <span className="block text-lg font-bold text-slate-900">
                        {summary.active.toLocaleString()}
                    </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Customers with Due
                    </span>
                    <span className="block text-lg font-bold text-slate-900">
                        {summary.withDue.toLocaleString()}
                    </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Total Due
                    </span>
                    <span className="block text-lg font-bold text-slate-900">
                        {money(summary.totalDue)}
                    </span>
                </div>
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search name, phone or email..."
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
                    ariaLabel="Status filter"
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['active', 'Active'],
                        ['inactive', 'Inactive'],
                        ['due', 'With Due'],
                    ]}
                />
                <Select
                    ariaLabel="Group filter"
                    value={filters.group ?? ''}
                    onChange={(value) => apply({ group: value || undefined })}
                    options={[
                        ['', 'All groups'],
                        ...groupOptions.map(
                            (option): [string, string] => [
                                String(option.id),
                                option.name,
                            ],
                        ),
                    ]}
                />
                <Select
                    ariaLabel="Branch filter"
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map(
                            (option): [string, string] => [
                                String(option.id),
                                option.name,
                            ],
                        ),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Group</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total Spent
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Due</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {customers.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No customers found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Add a customer to start tracking sales
                                        and dues.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            customers.data.map((customer: Customer) => (
                                <ListRow key={customer.id}>
                                    <ListCell primary>
                                        <span className="font-medium text-slate-900">
                                            {customer.name}
                                        </span>
                                        <span className="block text-xs text-slate-400">
                                            {customer.phone ?? customer.email ?? ''}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {customer.group?.name ?? '—'}
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono">
                                            {money(customer.total_spent)}
                                        </span>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span
                                            className={`font-mono font-medium ${Number(customer.current_balance ?? 0) > 0 ? 'text-red-600' : ''}`}
                                        >
                                            {money(customer.current_balance)}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                customer.is_active
                                                    ? 'bg-emerald-500'
                                                    : 'bg-slate-400'
                                            }
                                            textClassName={
                                                customer.is_active
                                                    ? 'text-emerald-700'
                                                    : 'text-slate-600'
                                            }
                                        >
                                            {customer.is_active
                                                ? 'Active'
                                                : 'Inactive'}
                                        </StatusDot>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="flex justify-end gap-2">
                                            {canPay &&
                                                Number(
                                                    customer.current_balance ??
                                                        0,
                                                ) > 0 && (
                                                    <Button
                                                        size="sm"
                                                        className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
                                                        asChild
                                                    >
                                                        <Link
                                                            href={`/customers/${customer.id}/payments/create`}
                                                        >
                                                            Collect
                                                        </Link>
                                                    </Button>
                                                )}
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-8"
                                                asChild
                                            >
                                                <Link
                                                    href={`/customers/${customer.id}`}
                                                >
                                                    <ExternalLink className="size-3.5" />{' '}
                                                    View
                                                </Link>
                                            </Button>
                                        </span>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {customers.data.length} of{' '}
                        {customers.total.toLocaleString()} customers
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                customers.current_page > 1
                                    ? pageHref(customers.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {customers.current_page} of{' '}
                            {customers.last_page}
                        </span>
                        <Page
                            href={
                                customers.current_page < customers.last_page
                                    ? pageHref(customers.current_page + 1)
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
        { title: 'All Customers', href: '/customers' },
    ] satisfies BreadcrumbItem[],
};
