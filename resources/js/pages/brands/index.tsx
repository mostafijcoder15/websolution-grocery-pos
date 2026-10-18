import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Power,
    Search,
    Tags,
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
    Brand,
    BrandFilters,
    BrandPage,
    BrandSummary,
} from '@/types/brand';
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

function brandInitials(name: string): string {
    const words = name.trim().split(/\s+/).slice(0, 2);
    return words
        .map((word) => word[0])
        .join('')
        .toUpperCase();
}

export default function Index({
    brands,
    filters,
    summary,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
}: {
    brands: BrandPage;
    filters: BrandFilters;
    summary: BrandSummary;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/brands',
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
                    '/brands',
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
        router.delete(`/brands/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.brand as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This brand could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = brands.last_page;
        const current = brands.current_page;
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
        return `/brands?${params.toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Brands
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage product brands for your company.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                    >
                        <Link href="/brands/create">
                            <Plus className="size-4" />
                            Add Brand
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Brand summary"
                className="grid gap-3 sm:grid-cols-3"
            >
                <SummaryCard
                    icon={<Tags className="size-4" />}
                    label="Total Brands"
                    value={summary.total.toLocaleString()}
                />
                <SummaryCard
                    icon={<Power className="size-4" />}
                    label="Active Brands"
                    value={summary.active.toLocaleString()}
                />
                <SummaryCard
                    icon={<Power className="size-4" />}
                    label="Inactive Brands"
                    value={summary.inactive.toLocaleString()}
                />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search brands..."
                        aria-label="Search brands"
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
                        ['name:asc', 'Brand name A–Z'],
                        ['name:desc', 'Brand name Z–A'],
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
                            router.get('/brands', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Brand</ListHeadCell>
                        <ListHeadCell>Products</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created</ListHeadCell>
                        <ListHeadCell>Updated</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {brands.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <Tags className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No brands match your search or filters'
                                            : 'No brands found'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing the search or status filter.'
                                            : 'Create your first brand to start organizing your products.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/brands',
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
                                                    className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                                                >
                                                    <Link href="/brands/create">
                                                        <Plus className="size-4" />
                                                        Add Brand
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            brands.data.map((brand) => (
                                <BrandRow
                                    key={brand.id}
                                    brand={brand}
                                    canUpdate={canUpdate}
                                    canDelete={canDelete}
                                    canStatus={canStatus}
                                    onDelete={() => {
                                        setDeleteError(null);
                                        setDeleteTarget(brand);
                                    }}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {brands.from ?? 0}–{brands.to ?? 0} of{' '}
                        {brands.total} brands
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                brands.current_page === 1
                                    ? null
                                    : pageHref(brands.current_page - 1)
                            }
                            disabled={brands.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === brands.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                brands.current_page === brands.last_page
                                    ? null
                                    : pageHref(brands.current_page + 1)
                            }
                            disabled={
                                brands.current_page === brands.last_page ||
                                brands.last_page === 0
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
                                <DialogTitle>Delete Brand?</DialogTitle>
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

function BrandRow({
    brand,
    canUpdate,
    canDelete,
    canStatus,
    onDelete,
}: {
    brand: Brand;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    onDelete: () => void;
}) {
    return (
        <ListRow className="group">
            <ListCell primary>
                <span className="flex items-center gap-2.5">
                    {brand.logo_url ? (
                        <img
                            src={brand.logo_url}
                            alt=""
                            className="size-9 shrink-0 rounded-md border border-slate-200 bg-white object-contain p-0.5"
                        />
                    ) : (
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[11px] font-bold text-[#1e3a5f]">
                            {brandInitials(brand.name)}
                        </span>
                    )}
                    <Link
                        href={`/brands/${brand.id}`}
                        className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                    >
                        {brand.name}
                    </Link>
                </span>
            </ListCell>
            <ListCell>
                <span className="font-semibold text-slate-700">
                    {brand.products_count ?? 0}
                </span>
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        brand.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        brand.is_active ? 'text-emerald-700' : 'text-slate-500'
                    }
                >
                    {brand.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell className="whitespace-nowrap">
                {formatDate(brand.created_at)}
            </ListCell>
            <ListCell className="whitespace-nowrap">
                {formatDate(brand.updated_at)}
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${brand.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Brand actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/brands/${brand.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        {canUpdate && (
                            <DropdownMenuItem asChild>
                                <Link href={`/brands/${brand.id}/edit`}>
                                    <Edit3 className="size-4" />
                                    Edit brand
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canStatus && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() =>
                                        router.patch(
                                            `/brands/${brand.id}/status`,
                                            { is_active: !brand.is_active },
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Power className="size-4" />
                                    {brand.is_active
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
                                    Delete brand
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
                active && 'bg-[#1e3a5f] text-white hover:bg-[#17304f]',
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
        { title: 'Brands', href: '/brands' },
    ] satisfies BreadcrumbItem[],
};
