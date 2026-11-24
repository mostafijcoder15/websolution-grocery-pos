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
import { DatePicker } from '@/components/date-picker';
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
    StockTransfer,
    StockTransferFilters,
    StockTransferPage,
} from '@/types/stock-transfer';
import type { WarehouseOption } from '@/types/stock';

function statusState(status: string): {
    dot: string;
    text: string;
    label: string;
} {
    if (status === 'received')
        return {
            dot: 'bg-emerald-500',
            text: 'text-emerald-700',
            label: 'Received',
        };
    if (status === 'partial')
        return { dot: 'bg-teal-500', text: 'text-teal-700', label: 'Partial' };
    if (status === 'in_transit')
        return {
            dot: 'bg-blue-500',
            text: 'text-blue-700',
            label: 'In Transit',
        };
    if (status === 'cancelled')
        return {
            dot: 'bg-slate-400',
            text: 'text-slate-600',
            label: 'Cancelled',
        };
    return { dot: 'bg-amber-500', text: 'text-amber-700', label: 'Draft' };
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
    transfers,
    filters,
    warehouseOptions,
    canCreate,
}: {
    transfers: StockTransferPage;
    filters: StockTransferFilters;
    warehouseOptions: WarehouseOption[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/inventory/transfers',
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
        `/inventory/transfers?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Stock Transfers
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Move stock between warehouses with dispatch and
                        receiving tracking.
                    </p>
                </div>
                {canCreate && (
                    <Button size="sm" className="h-9" asChild>
                        <Link href="/inventory/transfers/create">
                            <Plus className="size-4" /> New Transfer
                        </Link>
                    </Button>
                )}
            </header>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row">
                    <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search transfer no or note..."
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
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        options={[
                            ['', 'All status'],
                            ['draft', 'Draft'],
                            ['in_transit', 'In Transit'],
                            ['partial', 'Partial'],
                            ['received', 'Received'],
                            ['cancelled', 'Cancelled'],
                        ]}
                    />
                    <DatePicker
                        id="filter-date-from"
                        value={filters.date_from ?? ''}
                        onChange={(value) =>
                            apply({ date_from: value || undefined })
                        }
                        placeholder="Date from"
                        className="lg:w-44"
                    />
                    <DatePicker
                        id="filter-date-to"
                        value={filters.date_to ?? ''}
                        min={
                            filters.date_from === null ||
                            filters.date_from === undefined
                                ? undefined
                                : filters.date_from
                        }
                        onChange={(value) =>
                            apply({ date_to: value || undefined })
                        }
                        placeholder="Date to"
                        className="lg:w-44"
                    />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                    <Select
                        ariaLabel="From warehouse filter"
                        value={filters.from_warehouse ?? ''}
                        onChange={(value) =>
                            apply({ from_warehouse: value || undefined })
                        }
                        options={[
                            ['', 'All sources'],
                            ...warehouseOptions.map(
                                (warehouse): [string, string] => [
                                    String(warehouse.id),
                                    warehouse.name,
                                ],
                            ),
                        ]}
                    />
                    <Select
                        ariaLabel="To warehouse filter"
                        value={filters.to_warehouse ?? ''}
                        onChange={(value) =>
                            apply({ to_warehouse: value || undefined })
                        }
                        options={[
                            ['', 'All destinations'],
                            ...warehouseOptions.map(
                                (warehouse): [string, string] => [
                                    String(warehouse.id),
                                    warehouse.name,
                                ],
                            ),
                        ]}
                    />
                </div>
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Transfer No</ListHeadCell>
                        <ListHeadCell>Route</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Lines</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created By</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {transfers.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No transfers found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Request a transfer to move stock between
                                        warehouses.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            transfers.data.map((transfer: StockTransfer) => {
                                const state = statusState(transfer.status);
                                return (
                                    <ListRow key={transfer.id}>
                                        <ListCell primary>
                                            <span className="font-mono font-medium text-slate-900">
                                                {transfer.transfer_no}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {transfer.from_warehouse?.name ??
                                                '—'}{' '}
                                            →{' '}
                                            {transfer.to_warehouse?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {String(
                                                transfer.transfer_date,
                                            ).slice(0, 10)}
                                        </ListCell>
                                        <ListCell>
                                            {transfer.items_count ?? 0}
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={state.dot}
                                                textClassName={state.text}
                                            >
                                                {state.label}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell>
                                            {transfer.creator?.name ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-8"
                                                asChild
                                            >
                                                <Link
                                                    href={`/inventory/transfers/${transfer.id}`}
                                                >
                                                    <ExternalLink className="size-3.5" />{' '}
                                                    View
                                                </Link>
                                            </Button>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {transfers.data.length} of{' '}
                        {transfers.total.toLocaleString()} transfers
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                transfers.current_page > 1
                                    ? pageHref(transfers.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {transfers.current_page} of{' '}
                            {transfers.last_page}
                        </span>
                        <Page
                            href={
                                transfers.current_page < transfers.last_page
                                    ? pageHref(transfers.current_page + 1)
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
        { title: 'Transfers', href: '/inventory/transfers' },
    ] satisfies BreadcrumbItem[],
};
