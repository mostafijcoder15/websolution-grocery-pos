import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    MapPin,
    MoreHorizontal,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
    LocationFilters,
    LocationListRow,
    LocationSummary,
    WarehouseLocationPage,
} from '@/types/warehouse';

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
    locations,
    filters,
    summary,
    warehouseOptions,
}: {
    locations: WarehouseLocationPage;
    filters: LocationFilters;
    summary: LocationSummary;
    warehouseOptions: { id: number; name: string }[];
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/warehouses/locations',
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
        `/warehouses/locations?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Warehouse Locations
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Every zone, rack, shelf and bin across your warehouses.
                        Manage them inside their warehouse.
                    </p>
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-3">
                <Summary label="Total Locations" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Inactive" value={summary.inactive} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search code, zone, aisle, rack, shelf, bin, warehouse..."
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
                        <ListHeadCell>Code</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Zone</ListHeadCell>
                        <ListHeadCell>Aisle</ListHeadCell>
                        <ListHeadCell>Rack</ListHeadCell>
                        <ListHeadCell>Shelf</ListHeadCell>
                        <ListHeadCell>Bin</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Capacity
                        </ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {locations.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={10}
                                    className="px-5 py-14 text-center"
                                >
                                    <MapPin className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        No locations found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Add locations inside a warehouse to
                                        organize picking and counts.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            locations.data.map(
                                (location: LocationListRow) => (
                                    <ListRow key={location.id}>
                                        <ListCell primary>
                                            <span className="font-mono font-medium whitespace-nowrap text-slate-900">
                                                {location.location_code}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-medium text-slate-900">
                                                {location.warehouse?.name ??
                                                    '—'}
                                            </span>
                                            <span className="block text-xs text-slate-400">
                                                {location.warehouse?.branch
                                                    ?.name ?? ''}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {location.zone || '—'}
                                        </ListCell>
                                        <ListCell>
                                            {location.aisle || '—'}
                                        </ListCell>
                                        <ListCell>
                                            {location.rack || '—'}
                                        </ListCell>
                                        <ListCell>
                                            {location.shelf || '—'}
                                        </ListCell>
                                        <ListCell>
                                            {location.bin || '—'}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono">
                                                {location.capacity
                                                    ? Number(
                                                          location.capacity,
                                                      ).toLocaleString(
                                                          'en-US',
                                                          {
                                                              maximumFractionDigits: 3,
                                                          },
                                                      )
                                                    : '—'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={
                                                    location.is_active
                                                        ? 'bg-emerald-500'
                                                        : 'bg-slate-400'
                                                }
                                                textClassName={
                                                    location.is_active
                                                        ? 'text-emerald-700'
                                                        : 'text-slate-500'
                                                }
                                            >
                                                {location.is_active
                                                    ? 'Active'
                                                    : 'Inactive'}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        aria-label={`Actions for location ${location.location_code}`}
                                                    >
                                                        <MoreHorizontal className="size-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>
                                                        Location actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/warehouses/${location.warehouse_id}`}
                                                        >
                                                            <ExternalLink className="size-4" />
                                                            Open warehouse
                                                        </Link>
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </ListCell>
                                    </ListRow>
                                ),
                            )
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {locations.data.length} of{' '}
                        {locations.total.toLocaleString()} locations
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                locations.current_page > 1
                                    ? pageHref(locations.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {locations.current_page} of{' '}
                            {locations.last_page}
                        </span>
                        <Page
                            href={
                                locations.current_page < locations.last_page
                                    ? pageHref(locations.current_page + 1)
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
        { title: 'Warehouses', href: '/warehouses' },
        { title: 'Locations', href: '/warehouses/locations' },
    ] satisfies BreadcrumbItem[],
};
