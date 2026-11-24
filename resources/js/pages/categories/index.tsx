import { Link, router } from '@inertiajs/react';
import {
    CalendarClock,
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    FolderOpen,
    Layers,
    MoreHorizontal,
    Package,
    Plus,
    Power,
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
import type {
    Category,
    CategoryFilters,
    CategoryPage,
    CategoryParentOption,
    CategorySummary,
} from '@/types/category';
import type { BreadcrumbItem } from '@/types/navigation';

function formatDateTime(value: string | null): string {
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
    categories,
    filters,
    summary,
    parentOptions,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
}: {
    categories: CategoryPage;
    filters: CategoryFilters;
    summary: CategorySummary;
    parentOptions: CategoryParentOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/categories',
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
                    '/categories',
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
        Boolean(filters.status) ||
        Boolean(filters.parent) ||
        Boolean(filters.expiry) ||
        Boolean(filters.batch);

    const confirmDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleting(true);
        setDeleteError(null);
        router.delete(`/categories/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.category as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This category could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = categories.last_page;
        const current = categories.current_page;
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
        return `/categories?${params.toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Categories
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Organize your grocery products into structured
                        categories.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/categories/create">
                            <Plus className="size-4" />
                            Add Category
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Category summary"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
                <SummaryCard
                    icon={<FolderOpen className="size-4" />}
                    label="Total Categories"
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
                    icon={<Layers className="size-4" />}
                    label="Root Categories"
                    value={summary.roots.toLocaleString()}
                />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm xl:flex-row xl:flex-wrap">
                <div className="relative min-w-0 flex-1 basis-56">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search categories..."
                        aria-label="Search categories"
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
                    label="Parent"
                    value={String(filters.parent ?? '')}
                    onChange={(value) => apply({ parent: value || undefined })}
                    options={[
                        ['', 'All categories'],
                        ['root', 'Root categories'],
                        ...parentOptions
                            .filter((option) => option.level === 0)
                            .map(
                                (option) =>
                                    [
                                        String(option.id),
                                        option.name,
                                    ] as string[],
                            ),
                    ]}
                />
                <Select
                    label="Expiry"
                    value={String(filters.expiry ?? '')}
                    onChange={(value) => apply({ expiry: value || undefined })}
                    options={[
                        ['', 'All expiry rules'],
                        ['required', 'Expiry required'],
                        ['not_required', 'Expiry not required'],
                    ]}
                />
                <Select
                    label="Batch"
                    value={String(filters.batch ?? '')}
                    onChange={(value) => apply({ batch: value || undefined })}
                    options={[
                        ['', 'All batch rules'],
                        ['required', 'Batch required'],
                        ['not_required', 'Batch not required'],
                    ]}
                />
                <Select
                    label="Sort"
                    value={`${filters.sort ?? 'default'}:${filters.direction ?? 'asc'}`}
                    onChange={(value) => {
                        const [sort, direction] = value.split(':');
                        apply({
                            sort: sort === 'default' ? undefined : sort,
                            direction:
                                direction === 'asc' ? undefined : direction,
                        });
                    }}
                    options={[
                        ['default:asc', 'Sort order'],
                        ['name:asc', 'Name A–Z'],
                        ['name:desc', 'Name Z–A'],
                        ['level:asc', 'Level (top first)'],
                        ['level:desc', 'Level (deep first)'],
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
                            router.get('/categories', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Category</ListHeadCell>
                        <ListHeadCell>Parent</ListHeadCell>
                        <ListHeadCell>Level</ListHeadCell>
                        <ListHeadCell>Slug</ListHeadCell>
                        <ListHeadCell>Sort</ListHeadCell>
                        <ListHeadCell>Tax Profile</ListHeadCell>
                        <ListHeadCell>Expiry</ListHeadCell>
                        <ListHeadCell>Batch</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Updated</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {categories.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={11}
                                    className="px-5 py-14 text-center"
                                >
                                    <Package className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No categories match your search or filters'
                                            : 'No categories found'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing one or more filters.'
                                            : 'Create your first product category to organize your grocery products.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/categories',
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
                                                    <Link href="/categories/create">
                                                        <Plus className="size-4" />
                                                        Add Category
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            categories.data.map((category) => (
                                <CategoryRow
                                    key={category.id}
                                    category={category}
                                    canUpdate={canUpdate}
                                    canDelete={canDelete}
                                    canStatus={canStatus}
                                    onDelete={() => {
                                        setDeleteError(null);
                                        setDeleteTarget(category);
                                    }}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {categories.from ?? 0}–{categories.to ?? 0} of{' '}
                        {categories.total} categories
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                categories.current_page === 1
                                    ? null
                                    : pageHref(categories.current_page - 1)
                            }
                            disabled={categories.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === categories.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                categories.current_page === categories.last_page
                                    ? null
                                    : pageHref(categories.current_page + 1)
                            }
                            disabled={
                                categories.current_page ===
                                    categories.last_page ||
                                categories.last_page === 0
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
                                <DialogTitle>Delete Category?</DialogTitle>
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

function CategoryRow({
    category,
    canUpdate,
    canDelete,
    canStatus,
    onDelete,
}: {
    category: Category;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    onDelete: () => void;
}) {
    const level = Math.min(category.level ?? 0, 6);

    return (
        <ListRow className="group">
            <ListCell primary>
                <span
                    className="flex items-center gap-2.5"
                    style={{ paddingLeft: level * 20 }}
                >
                    {level > 0 && (
                        <span
                            aria-hidden="true"
                            className="font-mono text-xs text-slate-300 select-none"
                        >
                            └─
                        </span>
                    )}
                    {category.image_url ? (
                        <img
                            src={category.image_url}
                            alt=""
                            className="size-8 shrink-0 rounded-md border border-slate-200 object-cover"
                        />
                    ) : (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[11px] font-bold text-[#1e3a5f]">
                            {category.name.slice(0, 2).toUpperCase()}
                        </span>
                    )}
                    <span className="min-w-0">
                        <Link
                            href={`/categories/${category.id}`}
                            className="block truncate font-semibold text-slate-900 hover:text-[#1e3a5f]"
                        >
                            {category.name}
                        </Link>
                        {(category.children_count ?? 0) > 0 && (
                            <span className="text-xs font-normal text-slate-400">
                                {category.children_count} subcategor
                                {(category.children_count ?? 0) === 1
                                    ? 'y'
                                    : 'ies'}
                                {(category.products_count ?? 0) > 0 &&
                                    ` · ${category.products_count} products`}
                            </span>
                        )}
                    </span>
                </span>
            </ListCell>
            <ListCell>
                {category.parent?.name ?? (
                    <span className="text-slate-400">Root</span>
                )}
            </ListCell>
            <ListCell>
                <Badge variant="outline" className="font-mono">
                    L{category.level ?? 0}
                </Badge>
            </ListCell>
            <ListCell>
                <code className="text-xs text-slate-500">
                    {category.slug ?? '—'}
                </code>
            </ListCell>
            <ListCell>{category.sort_order ?? 0}</ListCell>
            <ListCell>
                {category.tax_profile ? (
                    <Badge variant="outline">{category.tax_profile}</Badge>
                ) : (
                    <span className="text-slate-400">—</span>
                )}
            </ListCell>
            <ListCell>
                <RuleBadge required={category.require_expiry_entry} />
            </ListCell>
            <ListCell>
                <RuleBadge required={category.require_batch_entry} />
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        category.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        category.is_active
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                    }
                >
                    {category.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell className="whitespace-nowrap">
                {formatDateTime(category.updated_at)}
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${category.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Category actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/categories/${category.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        {canUpdate && (
                            <DropdownMenuItem asChild>
                                <Link href={`/categories/${category.id}/edit`}>
                                    <Edit3 className="size-4" />
                                    Edit category
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canStatus && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() =>
                                        router.patch(
                                            `/categories/${category.id}/status`,
                                            {
                                                is_active: !category.is_active,
                                            },
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Power className="size-4" />
                                    {category.is_active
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
                                    Delete category
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </ListCell>
        </ListRow>
    );
}

function RuleBadge({ required }: { required: boolean }) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                required
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-slate-100 text-slate-500',
            )}
        >
            {required ? (
                <CalendarClock className="size-3" />
            ) : (
                <X className="size-3" />
            )}
            {required ? 'Required' : 'Not required'}
        </span>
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
        { title: 'Categories', href: '/categories' },
    ] satisfies BreadcrumbItem[],
};
