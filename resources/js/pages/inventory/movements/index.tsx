import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Download,
    ExternalLink,
    Printer,
    RotateCcw,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
    StockMovementFilters,
    StockMovementPage,
    StockMovementRow,
    StockMovementSummary,
    WarehouseOption,
} from '@/types/stock';

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function formatDateTime(value: string | null | undefined): string {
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

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function totalCost(movement: StockMovementRow): number {
    return Number(movement.quantity ?? 0) * Number(movement.unit_cost ?? 0);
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

function Summary({ label, value }: { label: string; value: string | number }) {
    const display =
        typeof value === 'number'
            ? value.toLocaleString()
            : Number(value).toLocaleString('en-US', {
                  maximumFractionDigits: 3,
              });
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {display}
            </span>
        </div>
    );
}

export default function Index({
    movements,
    filters,
    summary,
    referenceTypes,
    productOptions,
    warehouseOptions,
    branchOptions,
    userOptions,
    canExport,
}: {
    movements: StockMovementPage;
    filters: StockMovementFilters;
    summary: StockMovementSummary;
    referenceTypes: Record<string, string>;
    productOptions: { id: number; name: string; code: string }[];
    warehouseOptions: WarehouseOption[];
    branchOptions: { id: number; name: string }[];
    userOptions: { id: number; name: string }[];
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | number | undefined>) =>
        router.get(
            '/inventory/movements',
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
    const hasActiveFilters = Boolean(
        filters.search ??
            filters.type ??
            filters.reference ??
            filters.product ??
            filters.warehouse ??
            filters.branch ??
            filters.user ??
            filters.from ??
            filters.to,
    );
    const resetFilters = (): void => {
        setSearch('');
        router.get(
            '/inventory/movements',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };
    const exportHref = `/inventory/movements/export?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value !== null && value !== undefined && value !== '')) }).toString()}`;
    const pageHref = (page: number) =>
        `/inventory/movements?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Stock Movements
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Append-only audit trail — every stock change with its
                        source document and running balance.
                    </p>
                </div>
                <div className="flex gap-2">
                    {canExport && (
                        <Button size="sm" variant="outline" asChild>
                            <a href={exportHref}>
                                <Download className="size-4" /> Export CSV
                            </a>
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => window.print()}
                    >
                        <Printer className="size-4" /> Print
                    </Button>
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Summary label="Movements" value={summary.total} />
                <Summary label="Total In" value={summary.in_qty} />
                <Summary label="Total Out" value={summary.out_qty} />
                <Summary label="Net Movement" value={summary.net_qty} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row">
                    <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search product, reference no or reason..."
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
                        ariaLabel="Direction filter"
                        value={filters.type ?? ''}
                        onChange={(value) =>
                            apply({ type: value || undefined })
                        }
                        options={[
                            ['', 'In + Out'],
                            ['IN', 'IN'],
                            ['OUT', 'OUT'],
                        ]}
                    />
                    <Select
                        ariaLabel="Source filter"
                        value={filters.reference ?? ''}
                        onChange={(value) =>
                            apply({ reference: value || undefined })
                        }
                        options={[
                            ['', 'All sources'],
                            ...Object.entries(referenceTypes),
                        ]}
                    />
                    <Select
                        ariaLabel="Sorting"
                        value={filters.sort ?? ''}
                        onChange={(value) =>
                            apply({ sort: value || undefined })
                        }
                        options={[
                            ['', 'Newest first'],
                            ['oldest', 'Oldest first'],
                            ['qty_desc', 'Largest qty'],
                            ['qty_asc', 'Smallest qty'],
                            ['product', 'Product name'],
                        ]}
                    />
                    <Select
                        ariaLabel="Product filter"
                        value={filters.product ?? ''}
                        onChange={(value) =>
                            apply({ product: value || undefined })
                        }
                        options={[
                            ['', 'All products'],
                            ...productOptions.map(
                                (product): [string, string] => [
                                    String(product.id),
                                    `${product.name} (${product.code})`,
                                ],
                            ),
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
                        onChange={(value) =>
                            apply({ branch: value || undefined })
                        }
                        options={[
                            ['', 'All branches'],
                            ...branchOptions.map(
                                (branch): [string, string] => [
                                    String(branch.id),
                                    branch.name,
                                ],
                            ),
                        ]}
                    />
                    <Select
                        ariaLabel="User filter"
                        value={filters.user ?? ''}
                        onChange={(value) =>
                            apply({ user: value || undefined })
                        }
                        options={[
                            ['', 'All users'],
                            ...userOptions.map(
                                (staff): [string, string] => [
                                    String(staff.id),
                                    staff.name,
                                ],
                            ),
                        ]}
                    />
                    <Select
                        ariaLabel="Rows per page"
                        value={String(filters.per_page ?? 15)}
                        onChange={(value) =>
                            apply({ per_page: Number(value) })
                        }
                        options={[
                            ['15', '15 / page'],
                            ['25', '25 / page'],
                            ['50', '50 / page'],
                            ['100', '100 / page'],
                        ]}
                    />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="grid flex-1 gap-2">
                        <Label htmlFor="movement-from">From date</Label>
                        <DatePicker
                            id="movement-from"
                            name="from"
                            value={filters.from ?? ''}
                            max={filters.to ?? undefined}
                            onChange={(value) =>
                                apply({ from: value || undefined })
                            }
                        />
                    </div>
                    <div className="grid flex-1 gap-2">
                        <Label htmlFor="movement-to">To date</Label>
                        <DatePicker
                            id="movement-to"
                            name="to"
                            value={filters.to ?? ''}
                            min={filters.from ?? undefined}
                            onChange={(value) =>
                                apply({ to: value || undefined })
                            }
                        />
                    </div>
                    {(filters.from || filters.to) && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                                apply({ from: undefined, to: undefined })
                            }
                        >
                            Clear dates
                        </Button>
                    )}
                    {hasActiveFilters && (
                        <Button variant="ghost" size="sm" onClick={resetFilters}>
                            <RotateCcw className="size-4" /> Reset filters
                        </Button>
                    )}
                </div>
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>Batch</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Source</ListHeadCell>
                        <ListHeadCell>Direction</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Qty
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Unit Cost
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Balance
                        </ListHeadCell>
                        <ListHeadCell>By</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {movements.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={12}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No stock movements found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {hasActiveFilters
                                            ? 'No movements match the selected filters.'
                                            : 'Receiving, transfers, adjustments and stock takes record here automatically.'}
                                    </p>
                                    {hasActiveFilters && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="mt-3"
                                            onClick={resetFilters}
                                        >
                                            <RotateCcw className="size-4" />{' '}
                                            Reset filters
                                        </Button>
                                    )}
                                </td>
                            </tr>
                        ) : (
                            movements.data.map(
                                (movement: StockMovementRow) => {
                                    const inbound =
                                        movement.movement_type === 'IN';
                                    return (
                                        <ListRow key={movement.id}>
                                            <ListCell className="whitespace-nowrap">
                                                {formatDateTime(
                                                    movement.created_at,
                                                )}
                                            </ListCell>
                                            <ListCell primary>
                                                <span className="font-medium text-slate-900">
                                                    {movement.product?.name ??
                                                        `#${movement.product_id}`}
                                                </span>
                                                {movement.product?.code && (
                                                    <code className="block text-xs text-slate-400">
                                                        {movement.product.code}
                                                    </code>
                                                )}
                                            </ListCell>
                                            <ListCell>
                                                <span className="font-mono text-xs">
                                                    {movement.batch
                                                        ?.batch_no ?? '—'}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                {movement.warehouse?.name ??
                                                    '—'}
                                                <span className="block text-xs text-slate-400">
                                                    {movement.warehouse?.branch
                                                        ?.name ?? ''}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                <span className="font-medium text-slate-700">
                                                    {referenceTypes[
                                                        movement.reference_type ??
                                                            ''
                                                    ] ??
                                                        (movement.reference_type ??
                                                            '—')}
                                                </span>
                                                <span className="block font-mono text-xs text-slate-400">
                                                    {movement.reference_no ??
                                                        ''}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={
                                                        inbound
                                                            ? 'bg-emerald-500'
                                                            : 'bg-red-500'
                                                    }
                                                    textClassName={
                                                        inbound
                                                            ? 'text-emerald-700'
                                                            : 'text-red-700'
                                                    }
                                                >
                                                    {movement.movement_type}
                                                </StatusDot>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <span className="font-mono font-medium">
                                                    {inbound ? '+' : '−'}
                                                    {qty(movement.quantity)}
                                                </span>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <span className="font-mono">
                                                    {money(movement.unit_cost)}
                                                </span>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <span className="font-mono">
                                                    {money(totalCost(movement))}
                                                </span>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <span className="font-mono">
                                                    {qty(
                                                        movement.balance_after,
                                                    )}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                {movement.creator?.name ?? '—'}
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/inventory/movements/${movement.id}`}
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
                        Showing {movements.data.length} of{' '}
                        {movements.total.toLocaleString()} movements
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                movements.current_page > 1
                                    ? pageHref(movements.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {movements.current_page} of{' '}
                            {movements.last_page}
                        </span>
                        <Page
                            href={
                                movements.current_page < movements.last_page
                                    ? pageHref(movements.current_page + 1)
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
        { title: 'Stock Movements', href: '/inventory/movements' },
    ] satisfies BreadcrumbItem[],
};
