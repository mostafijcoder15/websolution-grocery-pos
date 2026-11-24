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
import type { Paginated } from '@/types/company';
import type { WarehouseOption } from '@/types/stock';

type ExpiryBatch = {
    id: number;
    batch_no: string;
    expiry_date: string | null;
    manufacturing_date: string | null;
    remaining_qty: string | number;
    unit_cost: string | number | null;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        unit?: { id: number; name: string; short_code: string | null } | null;
    } | null;
    warehouse_id: number | null;
    warehouse?: {
        id: number;
        name: string;
        branch?: { id: number; name: string } | null;
    } | null;
    product_name: string | null;
    product_sku: string | null;
    unit_code: string | null;
    warehouse_name: string | null;
    branch_name: string | null;
    status: string;
    status_label: string;
    days_remaining: number;
    remaining_text: string;
    stock_value: string | number;
};

type ExpiryFilters = {
    search: string | null;
    status: string | null;
    bucket: string | null;
    product: string | null;
    warehouse: string | null;
    branch: string | null;
    category: string | null;
    brand: string | null;
    expiry_from: string | null;
    expiry_to: string | null;
    sort: string | null;
    per_page: number | null;
};

type ExpirySummary = {
    expired: number;
    expired_qty: string | number;
    expired_value: string | number;
    today: number;
    today_qty: string | number;
    critical: number;
    critical_qty: string | number;
    soon: number;
    soon_qty: string | number;
    upcoming: number;
    upcoming_qty: string | number;
    week: number;
    month: number;
    at_risk_qty: string | number;
};

type NamedOption = { id: number; name: string };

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

function statusState(status: string): { dot: string; text: string } {
    if (status === 'expired')
        return { dot: 'bg-red-500', text: 'text-red-700' };
    if (status === 'today')
        return { dot: 'bg-orange-500', text: 'text-orange-700' };
    if (status === 'critical')
        return { dot: 'bg-amber-500', text: 'text-amber-700' };
    if (status === 'soon')
        return { dot: 'bg-yellow-500', text: 'text-yellow-700' };
    return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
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

function Summary({
    label,
    value,
    money: isMoney,
}: {
    label: string;
    value: string | number;
    money?: boolean;
}) {
    const display =
        typeof value === 'number'
            ? value.toLocaleString()
            : isMoney
              ? Number(value).toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                })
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
    batches,
    filters,
    summary,
    statuses,
    productOptions,
    warehouseOptions,
    branchOptions,
    categoryOptions,
    brandOptions,
    canExport,
}: {
    batches: Paginated<ExpiryBatch>;
    filters: ExpiryFilters;
    summary: ExpirySummary;
    statuses: Record<string, string>;
    productOptions: { id: number; name: string; code: string }[];
    warehouseOptions: WarehouseOption[];
    branchOptions: NamedOption[];
    categoryOptions: NamedOption[];
    brandOptions: NamedOption[];
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | number | undefined>) =>
        router.get(
            '/inventory/expiry',
            {
                ...filters,
                bucket: undefined,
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
        filters.search ||
        (filters.status && filters.status !== 'all') ||
        filters.product ||
        filters.warehouse ||
        filters.branch ||
        filters.category ||
        filters.brand ||
        filters.expiry_from ||
        filters.expiry_to,
    );
    const resetFilters = (): void => {
        setSearch('');
        router.get(
            '/inventory/expiry',
            { status: 'all' },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };
    const exportHref = `/inventory/expiry/export?${new URLSearchParams(
        Object.entries({ ...filters, bucket: undefined, search })
            .filter(
                ([, value]) =>
                    value !== null && value !== undefined && value !== '',
            )
            .map(([key, value]) => [key, String(value)]),
    ).toString()}`;
    const pageHref = (page: number): string => {
        const params = new URLSearchParams();
        Object.entries({ ...filters, search }).forEach(([key, value]) => {
            if (value !== null && value !== undefined && value !== '') {
                params.set(key, String(value));
            }
        });
        params.set('page', String(page));
        return `/inventory/expiry?${params.toString()}`;
    };
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Expiry Tracking
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Batch-level expiry with remaining days and stock value —
                        earliest expiry first.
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
            <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Summary label="Expired" value={summary.expired} />
                <Summary
                    label="Expired Value"
                    value={summary.expired_value}
                    money
                />
                <Summary label="Expiring Today" value={summary.today} />
                <Summary label="Critical (≤3d)" value={summary.critical} />
                <Summary label="Expiring Soon" value={summary.soon} />
                <Summary label="Upcoming" value={summary.upcoming} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row">
                    <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search product, SKU, barcode or batch..."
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
                        onChange={(value) => apply({ status: value })}
                        options={[
                            ['', 'At risk (30 days)'],
                            ['all', 'All statuses'],
                            ...Object.entries(statuses),
                        ]}
                    />
                    <Select
                        ariaLabel="Sorting"
                        value={filters.sort ?? ''}
                        onChange={(value) =>
                            apply({ sort: value || undefined })
                        }
                        options={[
                            ['', 'Earliest expiry'],
                            ['expiry_desc', 'Latest expiry'],
                            ['qty_desc', 'Largest qty'],
                            ['qty_asc', 'Smallest qty'],
                            ['value_desc', 'Highest value'],
                            ['product', 'Product name'],
                        ]}
                    />
                    <Select
                        ariaLabel="Rows per page"
                        value={String(filters.per_page ?? 15)}
                        onChange={(value) => apply({ per_page: Number(value) })}
                        options={[
                            ['15', '15 / page'],
                            ['25', '25 / page'],
                            ['50', '50 / page'],
                            ['100', '100 / page'],
                        ]}
                    />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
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
                            ...branchOptions.map((branch): [string, string] => [
                                String(branch.id),
                                branch.name,
                            ]),
                        ]}
                    />
                    <Select
                        ariaLabel="Category filter"
                        value={filters.category ?? ''}
                        onChange={(value) =>
                            apply({ category: value || undefined })
                        }
                        options={[
                            ['', 'All categories'],
                            ...categoryOptions.map(
                                (category): [string, string] => [
                                    String(category.id),
                                    category.name,
                                ],
                            ),
                        ]}
                    />
                    <Select
                        ariaLabel="Brand filter"
                        value={filters.brand ?? ''}
                        onChange={(value) =>
                            apply({ brand: value || undefined })
                        }
                        options={[
                            ['', 'All brands'],
                            ...brandOptions.map((brand): [string, string] => [
                                String(brand.id),
                                brand.name,
                            ]),
                        ]}
                    />
                    <div className="grid gap-2">
                        <Label htmlFor="expiry-from">Expiry from</Label>
                        <DatePicker
                            id="expiry-from"
                            value={filters.expiry_from ?? ''}
                            max={filters.expiry_to ?? undefined}
                            onChange={(value) =>
                                apply({ expiry_from: value || undefined })
                            }
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="expiry-to">Expiry to</Label>
                        <DatePicker
                            id="expiry-to"
                            value={filters.expiry_to ?? ''}
                            min={filters.expiry_from ?? undefined}
                            onChange={(value) =>
                                apply({ expiry_to: value || undefined })
                            }
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={resetFilters}
                        >
                            <RotateCcw className="size-4" /> Reset filters
                        </Button>
                    )}
                </div>
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>Batch</ListHeadCell>
                        <ListHeadCell>Expiry</ListHeadCell>
                        <ListHeadCell>Remaining</ListHeadCell>
                        <ListHeadCell className="text-right">Qty</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Unit Cost
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Value
                        </ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {batches.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={10}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No expiry records found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {hasActiveFilters
                                            ? 'No batches match the selected filters.'
                                            : 'No batches with remaining stock carry an expiry date in scope.'}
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
                            batches.data.map((batch) => {
                                const st = statusState(batch.status);
                                return (
                                    <ListRow key={batch.id}>
                                        <ListCell primary>
                                            <span className="font-medium text-slate-900">
                                                {batch.product?.name ??
                                                    batch.product_name ??
                                                    `#${batch.product_id}`}
                                            </span>
                                            {(batch.product?.code ||
                                                batch.product_sku) && (
                                                <code className="block text-xs text-slate-400">
                                                    {batch.product?.code ?? ''}
                                                    {batch.product_sku
                                                        ? ` · ${batch.product_sku}`
                                                        : ''}
                                                </code>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono text-xs">
                                                {batch.batch_no}
                                            </span>
                                        </ListCell>
                                        <ListCell className="whitespace-nowrap">
                                            {formatDate(batch.expiry_date)}
                                        </ListCell>
                                        <ListCell className="text-xs whitespace-nowrap text-slate-600">
                                            {batch.remaining_text}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono font-medium">
                                                {qty(batch.remaining_qty)}
                                                {batch.unit_code
                                                    ? ` ${batch.unit_code}`
                                                    : ''}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {batch.warehouse?.name ??
                                                batch.warehouse_name ??
                                                '—'}
                                            {(batch.warehouse?.branch?.name ??
                                                batch.branch_name) && (
                                                <span className="block text-xs text-slate-400">
                                                    {batch.warehouse?.branch
                                                        ?.name ??
                                                        batch.branch_name}
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono">
                                                {money(batch.unit_cost)}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono font-medium">
                                                {money(batch.stock_value)}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={st.dot}
                                                textClassName={st.text}
                                            >
                                                {batch.status_label}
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
                                                    href={`/inventory/batches/${batch.id}`}
                                                >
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
                        Showing {batches.data.length} of{' '}
                        {batches.total.toLocaleString()} batches
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                batches.current_page > 1
                                    ? pageHref(batches.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {batches.current_page} of {batches.last_page}
                        </span>
                        <Page
                            href={
                                batches.current_page < batches.last_page
                                    ? pageHref(batches.current_page + 1)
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
        { title: 'Expiry Tracking', href: '/inventory/expiry' },
    ] satisfies BreadcrumbItem[],
};
