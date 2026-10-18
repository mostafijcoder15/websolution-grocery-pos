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
    CustomerGroup,
    CustomerGroupFilters,
    CustomerGroupPage,
    CustomerGroupSummary,
} from '@/types/customer-group';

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
    groups,
    filters,
    summary,
    canCreate,
}: {
    groups: CustomerGroupPage;
    filters: CustomerGroupFilters;
    summary: CustomerGroupSummary;
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/customers/groups',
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
        `/customers/groups?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Customer Groups
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Pricing and discount classification for customers.
                    </p>
                </div>
                {canCreate && (
                    <Button size="sm" className="h-9" asChild>
                        <Link href="/customers/groups/create">
                            <Plus className="size-4" /> New Group
                        </Link>
                    </Button>
                )}
            </header>
            <section className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Total Groups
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
                        Inactive
                    </span>
                    <span className="block text-lg font-bold text-slate-900">
                        {summary.inactive.toLocaleString()}
                    </span>
                </div>
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search group name..."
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
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Group</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Discount
                        </ListHeadCell>
                        <ListHeadCell>Customers</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {groups.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No customer groups found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a group to classify customers for
                                        pricing and discounts.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            groups.data.map((group: CustomerGroup) => (
                                <ListRow key={group.id}>
                                    <ListCell primary>
                                        <span className="font-medium text-slate-900">
                                            {group.name}
                                        </span>
                                        {group.is_default && (
                                            <span className="ml-2 rounded-full bg-[#1e3a5f]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1e3a5f]">
                                                Default
                                            </span>
                                        )}
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono">
                                            {Number(
                                                group.discount_percent ?? 0,
                                            ).toLocaleString('en-US', {
                                                maximumFractionDigits: 2,
                                            })}
                                            %
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {group.customers_count ?? 0}
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                group.is_active
                                                    ? 'bg-emerald-500'
                                                    : 'bg-slate-400'
                                            }
                                            textClassName={
                                                group.is_active
                                                    ? 'text-emerald-700'
                                                    : 'text-slate-600'
                                            }
                                        >
                                            {group.is_active
                                                ? 'Active'
                                                : 'Inactive'}
                                        </StatusDot>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8"
                                            asChild
                                        >
                                            <Link
                                                href={`/customers/groups/${group.id}`}
                                            >
                                                <ExternalLink className="size-3.5" />{' '}
                                                View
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
                        Showing {groups.data.length} of{' '}
                        {groups.total.toLocaleString()} groups
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                groups.current_page > 1
                                    ? pageHref(groups.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {groups.current_page} of {groups.last_page}
                        </span>
                        <Page
                            href={
                                groups.current_page < groups.last_page
                                    ? pageHref(groups.current_page + 1)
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
        { title: 'Customers', href: '/customers/groups' },
        { title: 'Customer Groups', href: '/customers/groups' },
    ] satisfies BreadcrumbItem[],
};
