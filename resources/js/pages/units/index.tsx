import { Link, router } from '@inertiajs/react';
import {
    ArrowRightLeft,
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Power,
    Ruler,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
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
import { cn } from '@/lib/utils';
import {
    BASE_TYPE_LABELS,
    type Unit,
    type UnitFilters,
    type UnitPage,
    type UnitSummary,
} from '@/types/unit';
import type { BreadcrumbItem } from '@/types/navigation';

function formatDate(value: string | null): string {
    if (!value) {
        return '—';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return '—';
    }
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

export default function Index({
    units,
    filters,
    summary,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
}: {
    units: UnitPage;
    filters: UnitFilters;
    summary: UnitSummary;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<Unit | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/units',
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
            if (search !== String(filters.search ?? '')) {
                router.get(
                    '/units',
                    {
                        ...filters,
                        search: search || undefined,
                        page: undefined,
                    },
                    {
                        preserveState: true,
                        preserveScroll: true,
                        replace: true,
                    },
                );
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const hasFilters =
        Boolean(search) ||
        Boolean(filters.base_type) ||
        Boolean(filters.status);

    const confirmDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleting(true);
        setDeleteError(null);
        router.delete(`/units/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.unit as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This unit could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = units.last_page;
        const current = units.current_page;
        const start = Math.max(1, Math.min(current - 2, total - 4));
        const end = Math.min(total, start + 4);
        return Array.from(
            { length: Math.max(0, end - start + 1) },
            (_, i) => start + i,
        );
    })();

    const pageHref = (page: number): string => {
        const params = new URLSearchParams();
        Object.entries({ ...filters, search: search || undefined }).forEach(
            ([key, value]) => {
                if (value !== null && value !== undefined && value !== '') {
                    params.set(key, String(value));
                }
            },
        );
        params.set('page', String(page));
        return `/units?${params.toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Units
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage measurement units and unit conversions for your
                        products.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" asChild>
                        <Link href="/unit-conversions">
                            <ArrowRightLeft className="size-4" />
                            Manage Conversions
                        </Link>
                    </Button>
                    {canCreate && (
                        <Button
                            asChild
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href="/units/create">
                                <Plus className="size-4" />
                                Add Unit
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section
                aria-label="Unit summary"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
                <SummaryCard
                    icon={<Ruler className="size-4" />}
                    label="Total Units"
                    value={summary.total.toLocaleString()}
                />
                <SummaryCard
                    icon={<Power className="size-4" />}
                    label="Active"
                    value={summary.active.toLocaleString()}
                />
                <SummaryCard
                    icon={<Power className="size-4" />}
                    label="Inactive"
                    value={summary.inactive.toLocaleString()}
                />
                <SummaryCard
                    icon={<Ruler className="size-4" />}
                    label="Quantity"
                    value={summary.quantity.toLocaleString()}
                />
                <SummaryCard
                    icon={<Ruler className="size-4" />}
                    label="Packaging"
                    value={summary.packaging.toLocaleString()}
                />
                <SummaryCard
                    icon={<Ruler className="size-4" />}
                    label="Weight"
                    value={summary.weight.toLocaleString()}
                />
                <SummaryCard
                    icon={<Ruler className="size-4" />}
                    label="Volume"
                    value={summary.volume.toLocaleString()}
                />
                <SummaryCard
                    icon={<Ruler className="size-4" />}
                    label="Length"
                    value={summary.length.toLocaleString()}
                />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm xl:flex-row xl:flex-wrap">
                <div className="relative min-w-0 flex-1 basis-56">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search units..."
                        aria-label="Search units"
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <Select
                    label="Base Type"
                    value={String(filters.base_type ?? '')}
                    onChange={(value) =>
                        apply({ base_type: value || undefined })
                    }
                    options={[
                        ['', 'All types'],
                        ...Object.entries(BASE_TYPE_LABELS),
                    ]}
                />
                <Select
                    label="Status"
                    value={String(filters.status ?? '')}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['active', 'Active'],
                        ['inactive', 'Inactive'],
                    ]}
                />
                <Select
                    label="Sort"
                    value={`${filters.sort ?? 'name'}:${filters.direction ?? 'asc'}`}
                    onChange={(value) => {
                        const [sort, direction] = value.split(':');
                        apply({
                            sort: sort === 'name' ? undefined : sort,
                            direction:
                                direction === 'asc' ? undefined : direction,
                        });
                    }}
                    options={[
                        ['name:asc', 'Name A–Z'],
                        ['name:desc', 'Name Z–A'],
                        ['base_type:asc', 'Base type'],
                        ['decimal_places:desc', 'Precision (high first)'],
                        ['updated:desc', 'Recently updated'],
                        ['created:desc', 'Recently created'],
                    ]}
                />
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get('/units', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Unit</ListHeadCell>
                        <ListHeadCell>Base Type</ListHeadCell>
                        <ListHeadCell>Precision</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Conversions</ListHeadCell>
                        <ListHeadCell>Updated</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {units.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <Ruler className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No units match your search or filters'
                                            : 'No units found'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing one or more filters.'
                                            : 'Create your first unit to start configuring product quantities and conversions.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/units',
                                                        {},
                                                        { replace: true },
                                                    );
                                                }}
                                            >
                                                Reset Filters
                                            </Button>
                                        ) : (
                                            canCreate && (
                                                <Button
                                                    size="sm"
                                                    asChild
                                                    className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                                                >
                                                    <Link href="/units/create">
                                                        <Plus className="size-4" />
                                                        Add Unit
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            units.data.map((unit) => (
                                <UnitRow
                                    key={unit.id}
                                    unit={unit}
                                    canUpdate={canUpdate}
                                    canDelete={canDelete}
                                    canStatus={canStatus}
                                    onDelete={() => {
                                        setDeleteError(null);
                                        setDeleteTarget(unit);
                                    }}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {units.from ?? 0}–{units.to ?? 0} of{' '}
                        {units.total} units
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                units.current_page === 1
                                    ? null
                                    : pageHref(units.current_page - 1)
                            }
                            disabled={units.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === units.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                units.current_page === units.last_page
                                    ? null
                                    : pageHref(units.current_page + 1)
                            }
                            disabled={
                                units.current_page === units.last_page ||
                                units.last_page === 0
                            }
                            label="Next page"
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>

            <Dialog
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setDeleteTarget(null);
                        setDeleteError(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <TriangleAlert className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Unit?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {deleteTarget?.name}”? This action cannot be
                                    undone.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    {deleteError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {deleteError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={() => {
                                setDeleteTarget(null);
                                setDeleteError(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleting}
                            onClick={confirmDelete}
                        >
                            {deleting ? 'Deleting...' : 'Delete'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function UnitRow({
    unit,
    canUpdate,
    canDelete,
    canStatus,
    onDelete,
}: {
    unit: Unit;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    onDelete: () => void;
}) {
    const conversions =
        (unit.outgoing_conversions_count ?? 0) +
        (unit.incoming_conversions_count ?? 0);

    return (
        <ListRow className="group">
            <ListCell primary>
                <span className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[11px] font-bold text-[#1e3a5f]">
                        {(unit.short_code ?? unit.name)
                            .slice(0, 3)
                            .toUpperCase()}
                    </span>
                    <span className="min-w-0">
                        <Link
                            href={`/units/${unit.id}`}
                            className="block truncate font-semibold text-slate-900 hover:text-[#1e3a5f]"
                        >
                            {unit.name}
                        </Link>
                        {unit.short_code && (
                            <code className="text-xs font-normal text-slate-400">
                                {unit.short_code}
                            </code>
                        )}
                    </span>
                </span>
            </ListCell>
            <ListCell>
                <Badge variant="outline">
                    {BASE_TYPE_LABELS[unit.base_type ?? ''] ??
                        unit.base_type ??
                        '—'}
                </Badge>
            </ListCell>
            <ListCell>
                <span className="font-mono">{unit.decimal_places ?? 0}</span>
                <span className="ml-1 text-xs text-slate-400">dp</span>
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        unit.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        unit.is_active ? 'text-emerald-700' : 'text-slate-500'
                    }
                >
                    {unit.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell>
                <Link
                    href={`/unit-conversions?unit_id=${unit.id}`}
                    className="font-semibold text-slate-700 hover:text-[#1e3a5f]"
                >
                    {conversions}
                </Link>
            </ListCell>
            <ListCell className="whitespace-nowrap">
                {formatDate(unit.updated_at)}
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${unit.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Unit actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/units/${unit.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        {canUpdate && (
                            <DropdownMenuItem asChild>
                                <Link href={`/units/${unit.id}/edit`}>
                                    <Edit3 className="size-4" />
                                    Edit unit
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canStatus && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() =>
                                        router.patch(
                                            `/units/${unit.id}/status`,
                                            { is_active: !unit.is_active },
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Power className="size-4" />
                                    {unit.is_active ? 'Deactivate' : 'Activate'}
                                </DropdownMenuItem>
                            </>
                        )}
                        {canDelete && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={onDelete}
                                    className="text-red-600 focus:text-red-600"
                                >
                                    <Trash2 className="size-4" />
                                    Delete unit
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </ListCell>
        </ListRow>
    );
}

function SummaryCard({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block text-xs text-slate-500">{label}</span>
                <span className="block truncate text-lg font-bold tracking-tight text-slate-900">
                    {value}
                </span>
            </span>
        </div>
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
                <option key={option || label} value={option}>
                    {text}
                </option>
            ))}
        </select>
    );
}

function Page({
    href,
    disabled,
    active,
    label,
    children,
}: {
    href?: string | null;
    disabled: boolean;
    active?: boolean;
    label: string;
    children: React.ReactNode;
}) {
    return (
        <Button
            variant={active ? 'default' : 'outline'}
            size="icon"
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'size-8',
                active && 'bg-[#1b5bb5] text-white hover:bg-[#164e96]',
            )}
            disabled={disabled || active}
            asChild={!disabled && !active}
        >
            {disabled || active || !href ? (
                <span>{children}</span>
            ) : (
                <Link href={href} preserveScroll>
                    {children}
                </Link>
            )}
        </Button>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Units', href: '/units' },
    ] satisfies BreadcrumbItem[],
};
