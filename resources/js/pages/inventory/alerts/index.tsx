import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    ExternalLink,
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
import type { Paginated } from '@/types/company';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';

type AlertRow = {
    alert_key: string;
    severity: number;
    type: string;
    product_id: number;
    product_name: string;
    product_code: string | null;
    product_sku: string | null;
    category_id: number | null;
    category_name: string | null;
    brand_id: number | null;
    brand_name: string | null;
    unit_code: string | null;
    min_stock: string | number | null;
    warehouse_id: number | null;
    warehouse_name: string | null;
    branch_id: number | null;
    batch_id: number | null;
    batch_no: string | null;
    quantity: string | number | null;
    threshold: string | number | null;
    expiry_date: string | null;
    link: string;
};

type AlertFilters = {
    search: string | null;
    type: string | null;
    warehouse: string | null;
    branch: string | null;
    category: string | null;
    brand: string | null;
    sort: string | null;
};

type AlertSummary = {
    total: number;
    out_of_stock: number;
    low_stock: number;
    expired: number;
    failed_qc: number;
    expiring_soon: number;
};

type NamedOption = { id: number; name: string };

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

function typeLabel(type: string): string {
    if (type === 'out_of_stock') return 'Out of stock';
    if (type === 'low_stock') return 'Low stock';
    if (type === 'expired') return 'Expired';
    if (type === 'failed_qc') return 'Failed QC';
    return 'Expiring soon';
}

function typeState(type: string): { dot: string; text: string } {
    if (type === 'out_of_stock')
        return { dot: 'bg-red-500', text: 'text-red-700' };
    if (type === 'expired') return { dot: 'bg-red-500', text: 'text-red-700' };
    if (type === 'failed_qc')
        return { dot: 'bg-orange-500', text: 'text-orange-700' };
    if (type === 'low_stock')
        return { dot: 'bg-amber-500', text: 'text-amber-700' };
    return { dot: 'bg-sky-500', text: 'text-sky-700' };
}

function detailOf(alert: AlertRow): string | null {
    if (alert.type === 'low_stock' || alert.type === 'out_of_stock')
        return null;
    if (alert.type === 'expired')
        return `Expired ${formatDate(alert.expiry_date)}`;
    if (alert.type === 'failed_qc') return 'QC failed — clear or write off';
    return `Expires ${formatDate(alert.expiry_date)}`;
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

function Summary({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {Number(value).toLocaleString()}
            </span>
        </div>
    );
}

export default function Index({
    alerts,
    filters,
    summary,
    warehouseOptions,
    branchOptions,
    categoryOptions,
    brandOptions,
}: {
    alerts: Paginated<AlertRow>;
    filters: AlertFilters;
    summary: AlertSummary;
    warehouseOptions: WarehouseOption[];
    branchOptions: NamedOption[];
    categoryOptions: NamedOption[];
    brandOptions: NamedOption[];
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/inventory/alerts',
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
        filters.warehouse ??
        filters.branch ??
        filters.category ??
        filters.brand,
    );
    const pageHref = (page: number) =>
        `/inventory/alerts?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Stock Alerts
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Live view over current stock balances — restock, clear
                        or write off from the linked record.
                    </p>
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Summary label="Total Alerts" value={summary.total} />
                <Summary label="Out of Stock" value={summary.out_of_stock} />
                <Summary label="Low Stock" value={summary.low_stock} />
                <Summary label="Expired" value={summary.expired} />
                <Summary label="Failed QC" value={summary.failed_qc} />
                <Summary label="Expiring Soon" value={summary.expiring_soon} />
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
                        ariaLabel="Alert type filter"
                        value={filters.type ?? ''}
                        onChange={(value) =>
                            apply({ type: value || undefined })
                        }
                        options={[
                            ['', 'All alerts'],
                            ['out_of_stock', 'Out of stock'],
                            ['low_stock', 'Low stock'],
                            ['expired', 'Expired'],
                            ['failed_qc', 'Failed QC'],
                            ['expiring_soon', 'Expiring soon'],
                        ]}
                    />
                    <Select
                        ariaLabel="Sorting"
                        value={filters.sort ?? ''}
                        onChange={(value) =>
                            apply({ sort: value || undefined })
                        }
                        options={[
                            ['', 'Severity first'],
                            ['name', 'Product name'],
                            ['stock_asc', 'Lowest stock'],
                            ['stock_desc', 'Highest stock'],
                        ]}
                    />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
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
                </div>
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>SKU</ListHeadCell>
                        <ListHeadCell>Category</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Current
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Min / Reorder
                        </ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {alerts.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        {hasActiveFilters
                                            ? 'No products match the selected filters.'
                                            : 'No stock alerts found.'}
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {hasActiveFilters
                                            ? 'Try widening the search or clearing a filter.'
                                            : 'All products currently have sufficient stock.'}
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            alerts.data.map((alert: AlertRow) => {
                                const state = typeState(alert.type);
                                const detail = detailOf(alert);
                                return (
                                    <ListRow key={alert.alert_key}>
                                        <ListCell primary>
                                            <span className="font-medium text-slate-900">
                                                {alert.product_name}
                                            </span>
                                            {alert.product_code && (
                                                <code className="block text-xs text-slate-400">
                                                    {alert.product_code}
                                                </code>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono text-xs">
                                                {alert.product_sku ?? '—'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {alert.category_name ?? '—'}
                                            {alert.brand_name && (
                                                <span className="block text-xs text-slate-400">
                                                    {alert.brand_name}
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {alert.warehouse_name ?? '—'}
                                            {alert.batch_no && (
                                                <span className="block font-mono text-xs text-slate-400">
                                                    {alert.batch_no}
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono font-medium">
                                                {qty(alert.quantity)}
                                                {alert.unit_code
                                                    ? ` ${alert.unit_code}`
                                                    : ''}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono">
                                                {qty(alert.min_stock)}
                                                {alert.threshold !== null &&
                                                    Number(alert.threshold) !==
                                                        Number(
                                                            alert.min_stock ??
                                                                0,
                                                        ) && (
                                                        <span className="block text-xs text-slate-400">
                                                            reorder{' '}
                                                            {qty(
                                                                alert.threshold,
                                                            )}
                                                        </span>
                                                    )}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={state.dot}
                                                textClassName={state.text}
                                            >
                                                {typeLabel(alert.type)}
                                            </StatusDot>
                                            {detail && (
                                                <span className="mt-0.5 block text-xs text-slate-400">
                                                    {detail}
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-8"
                                                asChild
                                            >
                                                <Link href={alert.link}>
                                                    <ExternalLink className="size-3.5" />{' '}
                                                    Open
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
                        Showing {alerts.data.length} of{' '}
                        {alerts.total.toLocaleString()} alerts · severity first
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                alerts.current_page > 1
                                    ? pageHref(alerts.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {alerts.current_page} of {alerts.last_page}
                        </span>
                        <Page
                            href={
                                alerts.current_page < alerts.last_page
                                    ? pageHref(alerts.current_page + 1)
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
        { title: 'Stock Alerts', href: '/inventory/alerts' },
    ] satisfies BreadcrumbItem[],
};
