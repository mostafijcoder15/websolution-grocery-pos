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
import type { WarehouseOption } from '@/types/stock';
import type {
    StockOut,
    StockOutFilters,
    StockOutPage,
} from '@/types/stock-out';
import { entryNo, reasonLabel } from '@/types/stock-out';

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
    warehouseOptions,
    reasons,
    canCreate,
}: {
    entries: StockOutPage;
    filters: StockOutFilters;
    warehouseOptions: WarehouseOption[];
    reasons: string[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/inventory/stock-out',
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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);
    const pageHref = (page: number) =>
        `/inventory/stock-out?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Stock Out
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manual inventory issues — damage, expiry, internal use,
                        samples and adjustments.
                    </p>
                </div>
                {canCreate && (
                    <Button size="sm" className="h-9" asChild>
                        <Link href="/inventory/stock-out/create">
                            <Plus className="size-4" /> New Stock Out
                        </Link>
                    </Button>
                )}
            </header>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search number, reference or notes..."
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
                    ariaLabel="Reason filter"
                    value={filters.reason ?? ''}
                    onChange={(value) => apply({ reason: value || undefined })}
                    options={[
                        ['', 'All reasons'],
                        ...reasons.map((reason): [string, string] => [
                            reason,
                            reasonLabel(reason),
                        ]),
                    ]}
                />
                <Select
                    ariaLabel="Status filter"
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['draft', 'Draft'],
                        ['confirmed', 'Confirmed'],
                        ['cancelled', 'Cancelled'],
                    ]}
                />
                <Select
                    ariaLabel="Warehouse filter"
                    value={filters.warehouse ?? ''}
                    onChange={(value) =>
                        apply({ warehouse: value || undefined })
                    }
                    options={[
                        ['', 'All warehouses'],
                        ...warehouseOptions.map(
                            (warehouse): [string, string] => [
                                String(warehouse.id),
                                warehouse.name,
                            ],
                        ),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Stock Out No.</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Reason</ListHeadCell>
                        <ListHeadCell>Items</ListHeadCell>
                        <ListHeadCell>Quantity</ListHeadCell>
                        <ListHeadCell>Value</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {entries.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No Stock Out records found.
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Issue damaged, expired or internally
                                        used stock here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            entries.data.map((entry: StockOut) => (
                                <ListRow key={entry.id}>
                                    <ListCell primary>
                                        <span className="font-mono font-medium text-slate-900">
                                            {entryNo(entry)}
                                        </span>
                                        <span className="block text-xs text-slate-400">
                                            {entry.branch?.name ?? ''}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {entry.stock_out_date
                                            ? new Intl.DateTimeFormat('en-GB', {
                                                  day: 'numeric',
                                                  month: 'short',
                                                  year: 'numeric',
                                              }).format(
                                                  new Date(
                                                      entry.stock_out_date,
                                                  ),
                                              )
                                            : '—'}
                                    </ListCell>
                                    <ListCell>
                                        {entry.warehouse?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        {reasonLabel(entry.reason_type)}
                                    </ListCell>
                                    <ListCell>
                                        {entry.items_count ?? 0}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {Number(
                                                entry.total_quantity ?? 0,
                                            ).toLocaleString('en-US', {
                                                maximumFractionDigits: 3,
                                            })}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {Number(
                                                entry.total_value ?? 0,
                                            ).toLocaleString('en-US', {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                            })}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                entry.status === 'confirmed'
                                                    ? 'bg-emerald-500'
                                                    : entry.status ===
                                                        'cancelled'
                                                      ? 'bg-slate-400'
                                                      : 'bg-amber-500'
                                            }
                                            textClassName={
                                                entry.status === 'confirmed'
                                                    ? 'text-emerald-700'
                                                    : entry.status ===
                                                        'cancelled'
                                                      ? 'text-slate-600'
                                                      : 'text-amber-700'
                                            }
                                        >
                                            {entry.status === 'confirmed'
                                                ? 'Confirmed'
                                                : entry.status === 'cancelled'
                                                  ? 'Cancelled'
                                                  : 'Draft'}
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
                                                href={`/inventory/stock-out/${entry.id}`}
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
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Out', href: '/inventory/stock-out' },
    ] satisfies BreadcrumbItem[],
};
