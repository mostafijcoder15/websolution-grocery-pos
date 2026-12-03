import { Link, router } from '@inertiajs/react';
import {
    CalendarClock,
    History,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Search,
    X,
} from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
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
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    BranchOption,
    ExpiringBatch,
    StockFilters,
    StockGroup,
    StockGroupPage,
    StockSummary,
    WarehouseOption,
} from '@/types/stock';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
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

function stockState(level: StockGroup): {
    dot: string;
    text: string;
    label: string;
} {
    const quantity = Number(level.quantity ?? 0);
    if (quantity <= 0) {
        return { dot: 'bg-red-500', text: 'text-red-700', label: 'Out' };
    }
    const threshold = Number(
        level.product?.reorder_level ?? level.product?.min_stock ?? 0,
    );
    if (threshold > 0 && quantity <= threshold) {
        return { dot: 'bg-amber-500', text: 'text-amber-700', label: 'Low' };
    }
    return {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700',
        label: 'In Stock',
    };
}

function Summary({
    label,
    value,
    money: isMoney,
}: {
    label: string;
    value: number | string;
    money?: boolean;
}) {
    const display = isMoney
        ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
        : Number(value).toLocaleString();
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {display}
            </span>
        </div>
    );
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
    levels,
    filters,
    summary,
    expiring,
    warehouseOptions,
    branchOptions,
    canViewMovements,
}: {
    levels: StockGroupPage;
    filters: StockFilters;
    summary: StockSummary;
    expiring: ExpiringBatch[];
    warehouseOptions: WarehouseOption[];
    branchOptions: BranchOption[];
    canViewMovements: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
    const toggleExpanded = (key: string) =>
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/inventory',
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
        `/inventory?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Stock Overview
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Live stock by product and warehouse with low, out and
                        expiring alerts.
                    </p>
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
                <Summary label="Stock Rows" value={summary.lines} />
                <Summary label="Products" value={summary.products} />
                <Summary label="Total Qty" value={summary.quantity} />
                <Summary label="Stock Value" value={summary.value} money />
                <Summary label="Low Stock" value={summary.low} />
                <Summary label="Out of Stock" value={summary.out} />
                <Summary label="Expiring (30d)" value={summary.expiring} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search product name, code or SKU..."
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
                    ariaLabel="Stock status filter"
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All stock'],
                        ['in_stock', 'In Stock'],
                        ['low', 'Low Stock'],
                        ['out', 'Out of Stock'],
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
                <Select
                    ariaLabel="Branch filter"
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map((branch): [string, string] => [
                            String(branch.id),
                            branch.name,
                        ]),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Batches</ListHeadCell>
                        <ListHeadCell className="text-right">Qty</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Reserved
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Available
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Avg Cost
                        </ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            History
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {levels.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No stock lines found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Receive purchase goods to build stock.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            levels.data.map((level: StockGroup) => {
                                const state = stockState(level);
                                const available =
                                    Number(level.quantity ?? 0) -
                                    Number(level.reserved_quantity ?? 0);
                                const isOpen = expanded.has(level.key);
                                return (
                                    <Fragment key={level.key}>
                                    <ListRow>
                                        <ListCell primary>
                                            <span className="font-medium text-slate-900">
                                                {level.product?.name ??
                                                    `#${level.product_id}`}
                                            </span>
                                            {level.product?.code && (
                                                <code className="block text-xs text-slate-400">
                                                    {level.product.code}
                                                    {level.product?.unit
                                                        ?.short_code &&
                                                        ` · ${level.product.unit.short_code}`}
                                                </code>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {level.warehouse?.name ?? '—'}
                                            <span className="block text-xs text-slate-400">
                                                {level.branch?.name ?? ''}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {level.line_count > 1 ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        toggleExpanded(level.key)
                                                    }
                                                    aria-expanded={isOpen}
                                                    className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline"
                                                >
                                                    {isOpen ? (
                                                        <ChevronDown className="size-4" />
                                                    ) : (
                                                        <ChevronRight className="size-4" />
                                                    )}
                                                    {level.line_count} batches
                                                </button>
                                            ) : (
                                                <>
                                                    <span className="font-mono text-xs">
                                                        {level.batches[0]?.batch_no ?? '—'}
                                                    </span>
                                                    {level.batches[0]?.expiry_date && (
                                                        <span className="block text-xs text-slate-400">
                                                            exp{' '}
                                                            {formatDate(
                                                                level.batches[0].expiry_date,
                                                            )}
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono">
                                                {qty(level.quantity)}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono">
                                                {qty(level.reserved_quantity)}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono font-medium">
                                                {qty(available)}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono">
                                                {money(level.avg_cost)}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={state.dot}
                                                textClassName={state.text}
                                            >
                                                {state.label}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            {canViewMovements && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/inventory/movements?product=${level.product_id}&warehouse=${level.warehouse_id}`}
                                                    >
                                                        <History className="size-3.5" />{' '}
                                                        Movements
                                                    </Link>
                                                </Button>
                                            )}
                                        </ListCell>
                                    </ListRow>
                                    {isOpen &&
                                        level.batches.map((batch) => (
                                            <ListRow
                                                key={batch.id}
                                                className="bg-slate-50/70"
                                            >
                                                <ListCell>{null}</ListCell>
                                                <ListCell>{null}</ListCell>
                                                <ListCell>
                                                    <span className="font-mono text-xs">
                                                        {batch.batch_no ?? '—'}
                                                    </span>
                                                    {batch.expiry_date && (
                                                        <span className="block text-xs text-slate-400">
                                                            exp{' '}
                                                            {formatDate(batch.expiry_date)}
                                                        </span>
                                                    )}
                                                </ListCell>
                                                <ListCell className="text-right">
                                                    <span className="font-mono">
                                                        {qty(batch.quantity)}
                                                    </span>
                                                </ListCell>
                                                <ListCell className="text-right">
                                                    <span className="font-mono">
                                                        {qty(batch.reserved_quantity)}
                                                    </span>
                                                </ListCell>
                                                <ListCell className="text-right">
                                                    <span className="font-mono">
                                                        {qty(
                                                            Number(batch.quantity ?? 0) -
                                                                Number(batch.reserved_quantity ?? 0),
                                                        )}
                                                    </span>
                                                </ListCell>
                                                <ListCell className="text-right">
                                                    <span className="font-mono">
                                                        {money(batch.avg_cost)}
                                                    </span>
                                                </ListCell>
                                                <ListCell>{null}</ListCell>
                                                <ListCell>{null}</ListCell>
                                            </ListRow>
                                        ))}
                                    </Fragment>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {levels.data.length} of{' '}
                        {levels.total.toLocaleString()} stock lines
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                levels.current_page > 1
                                    ? pageHref(levels.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {levels.current_page} of {levels.last_page}
                        </span>
                        <Page
                            href={
                                levels.current_page < levels.last_page
                                    ? pageHref(levels.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
            <Card className="rounded-xl shadow-sm">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <CalendarClock className="size-4 text-[#1e3a5f]" />
                        Expiring Soon
                    </CardTitle>
                    <CardDescription>
                        Batches expiring within the next 30 days with remaining
                        quantity.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {expiring.length === 0 ? (
                        <EmptyState
                            icon={CalendarClock}
                            title="No expiring batches"
                            description="Nothing expires in the next 30 days."
                            className="py-6"
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                        <th className="py-2 pr-3 font-medium">
                                            Product
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Batch
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Warehouse
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Remaining
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Expiry
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {expiring.map((batch) => (
                                        <tr
                                            key={batch.id}
                                            className="border-b border-slate-50 last:border-0"
                                        >
                                            <td className="py-2 pr-3">
                                                <span className="font-medium text-slate-900">
                                                    {batch.product?.name ?? '—'}
                                                </span>
                                                {batch.product?.code && (
                                                    <code className="block text-xs text-slate-400">
                                                        {batch.product.code}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="py-2 pr-3 font-mono text-xs">
                                                {batch.batch_no}
                                            </td>
                                            <td className="py-2 pr-3">
                                                {batch.warehouse?.name ?? '—'}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {qty(batch.remaining_qty)}
                                            </td>
                                            <td className="py-2 text-right">
                                                {formatDate(batch.expiry_date)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </main>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Overview', href: '/inventory' },
    ] satisfies BreadcrumbItem[],
};
