import { Link, router } from '@inertiajs/react';
import {
    Boxes,
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Search,
    Star,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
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
import { Badge } from '@/components/ui/badge';
import type {
    Warehouse,
    WarehouseBranch,
    WarehousePage,
} from '@/types/warehouse';
import type { BreadcrumbItem } from '@/types/navigation';
const labels = {
    store: 'Store',
    cold: 'Cold Storage',
    central: 'Central Warehouse',
    ambient: 'Ambient',
    refrigerated: 'Refrigerated',
    frozen: 'Frozen',
};
export default function Index({
    warehouses,
    filters,
    branches,
    canCreate,
}: {
    warehouses: WarehousePage;
    filters: Record<string, string | number | null>;
    branches: WarehouseBranch[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const apply = (key: string, value: string) =>
        router.get(
            '/warehouses',
            {
                ...filters,
                search: search || undefined,
                [key]: value || undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== String(filters.search ?? ''))
                router.get(
                    '/warehouses',
                    { ...filters, search: search || undefined },
                    {
                        preserveState: true,
                        preserveScroll: true,
                        replace: true,
                    },
                );
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search, filters]);
    const hasFilters =
        Object.entries(filters).some(
            ([key, value]) => key !== 'search' && value,
        ) || Boolean(search);
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Warehouses
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage storage facilities, locations and operational
                        defaults.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                    >
                        <Link href="/warehouses/create">
                            <Plus className="size-4" />
                            Add warehouse
                        </Link>
                    </Button>
                )}
            </header>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm xl:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search warehouse, code, phone, branch or manager..."
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <Select
                    label="Status"
                    value={String(filters.status ?? '')}
                    onChange={(value) => apply('status', value)}
                    options={[
                        ['', 'All status'],
                        ['active', 'Active'],
                        ['inactive', 'Inactive'],
                    ]}
                />
                <Select
                    label="Type"
                    value={String(filters.type ?? '')}
                    onChange={(value) => apply('type', value)}
                    options={[
                        ['', 'All types'],
                        ['store', 'Store'],
                        ['cold', 'Cold Storage'],
                        ['central', 'Central'],
                    ]}
                />
                <Select
                    label="Temperature"
                    value={String(filters.temperature_zone ?? '')}
                    onChange={(value) => apply('temperature_zone', value)}
                    options={[
                        ['', 'All temperatures'],
                        ['ambient', 'Ambient'],
                        ['refrigerated', 'Refrigerated'],
                        ['frozen', 'Frozen'],
                    ]}
                />
                <Select
                    label="Branch"
                    value={String(filters.branch_id ?? '')}
                    onChange={(value) => apply('branch_id', value)}
                    options={[
                        ['', 'All branches'],
                        ...branches.map((branch) => [
                            String(branch.id),
                            branch.name,
                        ]),
                    ]}
                />
                <Select
                    label="Default"
                    value={String(filters.default ?? '')}
                    onChange={(value) => apply('default', value)}
                    options={[
                        ['', 'All'],
                        ['default', 'Default only'],
                        ['regular', 'Regular only'],
                    ]}
                />
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get('/warehouses', {}, { replace: true });
                        }}
                    >
                        Clear
                    </Button>
                )}
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Code</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Manager</ListHeadCell>
                        <ListHeadCell>Temperature</ListHeadCell>
                        <ListHeadCell>Locations</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {warehouses.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <Boxes className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No warehouses found'
                                            : 'No warehouses yet'}
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing one or more filters.'
                                            : 'Create a warehouse to begin organizing inventory.'}
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            warehouses.data.map((warehouse) => (
                                <WarehouseRow
                                    key={warehouse.id}
                                    warehouse={warehouse}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {warehouses.from ?? 0}–{warehouses.to ?? 0} of{' '}
                        {warehouses.total} warehouses
                    </span>
                    <div className="flex gap-1">
                        <Page
                            href={warehouses.links[0]?.url}
                            disabled={warehouses.current_page === 1}
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={warehouses.links.at(-1)?.url}
                            disabled={
                                warehouses.current_page === warehouses.last_page
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>
        </main>
    );
}
function WarehouseRow({ warehouse }: { warehouse: Warehouse }) {
    return (
        <ListRow className="group">
            <ListCell primary>
                <Link
                    href={`/warehouses/${warehouse.id}`}
                    className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                >
                    {warehouse.name}
                </Link>
                <p className="text-xs text-slate-500">
                    {warehouse.company?.name}
                </p>
            </ListCell>
            <ListCell>
                <code className="text-xs font-semibold text-slate-600">
                    {warehouse.code}
                </code>
            </ListCell>
            <ListCell>{labels[warehouse.type]}</ListCell>
            <ListCell>
                {warehouse.branch?.name ?? (
                    <span className="text-slate-400">Unassigned</span>
                )}
            </ListCell>
            <ListCell>
                {warehouse.manager?.name ?? (
                    <span className="text-slate-400">Unassigned</span>
                )}
            </ListCell>
            <ListCell>
                <Badge variant="outline">
                    {labels[warehouse.temperature_zone]}
                </Badge>
            </ListCell>
            <ListCell>
                <span className="font-semibold text-slate-700">
                    {warehouse.locations_count ?? 0}
                </span>
                <span className="ml-1 text-xs text-slate-400">
                    ({warehouse.active_locations_count ?? 0} active)
                </span>
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        warehouse.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        warehouse.is_active
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                    }
                >
                    {warehouse.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
                {warehouse.is_default && (
                    <Badge variant="outline" className="mt-1">
                        <Star className="size-3" />
                        Default
                    </Badge>
                )}
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${warehouse.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Warehouse actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/warehouses/${warehouse.id}`}>
                                <ExternalLink className="size-4" />
                                View warehouse
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <Link href={`/warehouses/${warehouse.id}/edit`}>
                                <Edit3 className="size-4" />
                                Edit warehouse
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onClick={() =>
                                router.patch(
                                    `/warehouses/${warehouse.id}/status`,
                                )
                            }
                        >
                            {warehouse.is_active ? 'Deactivate' : 'Activate'}
                        </DropdownMenuItem>
                        {!warehouse.is_default && (
                            <DropdownMenuItem
                                onClick={() =>
                                    router.patch(
                                        `/warehouses/${warehouse.id}/default`,
                                    )
                                }
                            >
                                Make default
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </ListCell>
        </ListRow>
    );
}
function Select({
    label,
    value,
    onChange,
    options,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: string[][];
}) {
    return (
        <select
            aria-label={`Filter ${label}`}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            <option value="">{label}</option>
            {options.map(([option, text]) => (
                <option key={option} value={option}>
                    {text}
                </option>
            ))}
        </select>
    );
}
function Page({
    href,
    disabled,
    children,
}: {
    href?: string | null;
    disabled: boolean;
    children: React.ReactNode;
}) {
    return (
        <Button
            variant="outline"
            size="icon"
            className="size-8"
            disabled={disabled}
            asChild={!disabled}
        >
            {disabled ? (
                <span>{children}</span>
            ) : (
                <Link href={href ?? '#'} preserveScroll>
                    {children}
                </Link>
            )}
        </Button>
    );
}
Index.layout = {
    breadcrumbs: [
        { title: 'Warehouses', href: '/warehouses' },
    ] satisfies BreadcrumbItem[],
};
