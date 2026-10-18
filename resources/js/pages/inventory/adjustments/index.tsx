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
    StockAdjustment,
    StockAdjustmentFilters,
    StockAdjustmentPage,
} from '@/types/stock-adjustment';
import {
    entryNo,
    reasonTypeLabel,
    statusLabel,
} from '@/types/stock-adjustment';

function statusState(status: string): { dot: string; text: string } {
    if (status === 'confirmed' || status === 'approved')
        return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
    if (status === 'cancelled')
        return { dot: 'bg-slate-400', text: 'text-slate-600' };
    return { dot: 'bg-amber-500', text: 'text-amber-700' };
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

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

export default function Index({
    adjustments,
    filters,
    warehouseOptions,
    reasonTypes,
    canCreate,
}: {
    adjustments: StockAdjustmentPage;
    filters: StockAdjustmentFilters;
    warehouseOptions: WarehouseOption[];
    reasonTypes: string[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/inventory/adjustments',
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
        `/inventory/adjustments?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Stock Adjustments
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Reconcile system stock with counted physical stock —
                        increases and decreases with full reversal history.
                    </p>
                </div>
                {canCreate && (
                    <Button size="sm" className="h-9" asChild>
                        <Link href="/inventory/adjustments/create">
                            <Plus className="size-4" /> New Adjustment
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
                        placeholder="Search number, reference or reason..."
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
                    value={filters.type ?? ''}
                    onChange={(value) => apply({ type: value || undefined })}
                    options={[
                        ['', 'All reasons'],
                        ...reasonTypes.map(
                            (type): [string, string] => [
                                type,
                                reasonTypeLabel(type),
                            ],
                        ),
                        ['stock_take', 'Stock Take'],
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
                        ['approved', 'Approved'],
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
                        <ListHeadCell>Adjustment No.</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Reason</ListHeadCell>
                        <ListHeadCell>Items</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Increase
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Decrease
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Value
                        </ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created By</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {adjustments.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={11}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No stock adjustments found.
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Reconcile counted stock against system
                                        quantities here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            adjustments.data.map(
                                (adjustment: StockAdjustment) => {
                                    const state = statusState(
                                        adjustment.status,
                                    );
                                    return (
                                        <ListRow key={adjustment.id}>
                                            <ListCell primary>
                                                <span className="font-mono font-medium text-slate-900">
                                                    {entryNo(adjustment)}
                                                </span>
                                                <span className="block text-xs text-slate-400">
                                                    {adjustment.branch?.name ??
                                                        ''}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                {formatDate(
                                                    adjustment.adjustment_date,
                                                )}
                                            </ListCell>
                                            <ListCell>
                                                {adjustment.warehouse?.name ??
                                                    '—'}
                                            </ListCell>
                                            <ListCell>
                                                {reasonTypeLabel(
                                                    adjustment.reference_type,
                                                )}
                                            </ListCell>
                                            <ListCell>
                                                {adjustment.items_count ??
                                                    adjustment.total_items ??
                                                    0}
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <span className="font-mono text-emerald-700">
                                                    +
                                                    {qty(
                                                        adjustment.total_increase_quantity,
                                                    )}
                                                </span>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <span className="font-mono text-red-700">
                                                    −
                                                    {qty(
                                                        adjustment.total_decrease_quantity,
                                                    )}
                                                </span>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <span className="font-mono">
                                                    {money(
                                                        adjustment.total_adjustment_value,
                                                    )}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={state.dot}
                                                    textClassName={state.text}
                                                >
                                                    {statusLabel(
                                                        adjustment.status,
                                                    )}
                                                </StatusDot>
                                            </ListCell>
                                            <ListCell>
                                                {adjustment.creator?.name ??
                                                    '—'}
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/inventory/adjustments/${adjustment.id}`}
                                                    >
                                                        <ExternalLink className="size-3.5" />{' '}
                                                        View
                                                    </Link>
                                                </Button>
                                            </ListCell>
                                        </ListRow>
                                    );
                                },
                            )
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {adjustments.data.length} of{' '}
                        {adjustments.total.toLocaleString()} adjustments
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                adjustments.current_page > 1
                                    ? pageHref(adjustments.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {adjustments.current_page} of{' '}
                            {adjustments.last_page}
                        </span>
                        <Page
                            href={
                                adjustments.current_page <
                                adjustments.last_page
                                    ? pageHref(adjustments.current_page + 1)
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
        { title: 'Adjustments', href: '/inventory/adjustments' },
    ] satisfies BreadcrumbItem[],
};
