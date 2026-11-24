import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    Factory,
    MoreHorizontal,
    Plus,
    Power,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
import type {
    Manufacturer,
    ManufacturerFilters,
    ManufacturerPage,
    ManufacturerSummary,
} from '@/types/manufacturer';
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

function shortAddress(manufacturer: Manufacturer): string | null {
    const parts = [manufacturer.city, manufacturer.country].filter(
        (part): part is string => Boolean(part),
    );
    return parts.length > 0 ? parts.join(', ') : null;
}

export default function Index({
    manufacturers,
    filters,
    summary,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
}: {
    manufacturers: ManufacturerPage;
    filters: ManufacturerFilters;
    summary: ManufacturerSummary;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<Manufacturer | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/manufacturers',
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
                    '/manufacturers',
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

    const hasFilters = Boolean(search) || Boolean(filters.status);

    const confirmDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleting(true);
        setDeleteError(null);
        router.delete(`/manufacturers/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.manufacturer as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This manufacturer could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = manufacturers.last_page;
        const current = manufacturers.current_page;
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
        return `/manufacturers?${params.toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Manufacturers
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage manufacturers associated with your products.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/manufacturers/create">
                            <Plus className="size-4" />
                            Add Manufacturer
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Manufacturer summary"
                className="grid gap-3 sm:grid-cols-3"
            >
                <SummaryCard
                    icon={<Factory className="size-4" />}
                    label="Total Manufacturers"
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
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search manufacturers..."
                        aria-label="Search manufacturers"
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
                        ['status:desc', 'Status (active first)'],
                        ['status:asc', 'Status (inactive first)'],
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
                            router.get('/manufacturers', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Manufacturer</ListHeadCell>
                        <ListHeadCell>Contact</ListHeadCell>
                        <ListHeadCell>Address</ListHeadCell>
                        <ListHeadCell>Products</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created</ListHeadCell>
                        <ListHeadCell>Updated</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {manufacturers.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-14 text-center"
                                >
                                    <Factory className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No manufacturers match your search or filters'
                                            : 'No manufacturers found'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing the search or status filter.'
                                            : 'Add your first manufacturer to start organizing your product information.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/manufacturers',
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
                                                    <Link href="/manufacturers/create">
                                                        <Plus className="size-4" />
                                                        Add Manufacturer
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            manufacturers.data.map((manufacturer) => (
                                <ManufacturerRow
                                    key={manufacturer.id}
                                    manufacturer={manufacturer}
                                    canUpdate={canUpdate}
                                    canDelete={canDelete}
                                    canStatus={canStatus}
                                    onDelete={() => {
                                        setDeleteError(null);
                                        setDeleteTarget(manufacturer);
                                    }}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {manufacturers.from ?? 0}–
                        {manufacturers.to ?? 0} of {manufacturers.total}{' '}
                        manufacturers
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                manufacturers.current_page === 1
                                    ? null
                                    : pageHref(manufacturers.current_page - 1)
                            }
                            disabled={manufacturers.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === manufacturers.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                manufacturers.current_page ===
                                manufacturers.last_page
                                    ? null
                                    : pageHref(manufacturers.current_page + 1)
                            }
                            disabled={
                                manufacturers.current_page ===
                                    manufacturers.last_page ||
                                manufacturers.last_page === 0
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
                                <DialogTitle>Delete Manufacturer?</DialogTitle>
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

function ManufacturerRow({
    manufacturer,
    canUpdate,
    canDelete,
    canStatus,
    onDelete,
}: {
    manufacturer: Manufacturer;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    onDelete: () => void;
}) {
    const contact =
        manufacturer.contact_person ?? manufacturer.phone ?? manufacturer.email;
    const address = shortAddress(manufacturer);

    return (
        <ListRow className="group">
            <ListCell primary>
                <span className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Factory className="size-4" />
                    </span>
                    <span className="min-w-0">
                        <Link
                            href={`/manufacturers/${manufacturer.id}`}
                            className="block truncate font-semibold text-slate-900 hover:text-[#1e3a5f]"
                        >
                            {manufacturer.name}
                        </Link>
                        {manufacturer.contact_person &&
                            (manufacturer.phone || manufacturer.email) && (
                                <span className="block truncate text-xs font-normal text-slate-400">
                                    {manufacturer.phone ?? manufacturer.email}
                                </span>
                            )}
                    </span>
                </span>
            </ListCell>
            <ListCell>
                {contact ?? <span className="text-slate-400">—</span>}
            </ListCell>
            <ListCell>
                {address ?? <span className="text-slate-400">—</span>}
            </ListCell>
            <ListCell>
                <span className="font-semibold text-slate-700">
                    {manufacturer.products_count ?? 0}
                </span>
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        manufacturer.is_active
                            ? 'bg-emerald-500'
                            : 'bg-slate-400'
                    }
                    textClassName={
                        manufacturer.is_active
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                    }
                >
                    {manufacturer.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell className="whitespace-nowrap">
                {formatDate(manufacturer.created_at)}
            </ListCell>
            <ListCell className="whitespace-nowrap">
                {formatDate(manufacturer.updated_at)}
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${manufacturer.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>
                            Manufacturer actions
                        </DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/manufacturers/${manufacturer.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        {canUpdate && (
                            <DropdownMenuItem asChild>
                                <Link
                                    href={`/manufacturers/${manufacturer.id}/edit`}
                                >
                                    <Edit3 className="size-4" />
                                    Edit manufacturer
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canStatus && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() =>
                                        router.patch(
                                            `/manufacturers/${manufacturer.id}/status`,
                                            {
                                                is_active:
                                                    !manufacturer.is_active,
                                            },
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Power className="size-4" />
                                    {manufacturer.is_active
                                        ? 'Deactivate'
                                        : 'Activate'}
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
                                    Delete manufacturer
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
        { title: 'Manufacturers', href: '/manufacturers' },
    ] satisfies BreadcrumbItem[],
};
