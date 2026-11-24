import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    Percent,
    MoreHorizontal,
    Plus,
    Power,
    Search,
    Tag,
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
    Discount,
    DiscountApplicableOnOption,
    DiscountFilters,
    DiscountPage,
    DiscountSummary,
    DiscountTypeOption,
} from '@/types/discount';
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

function formatCurrency(value: string | null): string {
    if (!value) {
        return '—';
    }
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
    }).format(parseFloat(value));
}

function typeLabel(type: DiscountTypeOption['value']): string {
    const labels: Record<string, string> = {
        percentage: 'Percentage',
        fixed_amount: 'Fixed Amount',
        buy_x_get_y: 'Buy X Get Y',
        bundle: 'Bundle',
    };
    return labels[type] ?? type;
}

function scopeLabel(scope: DiscountApplicableOnOption['value']): string {
    const labels: Record<string, string> = {
        all: 'All Items',
        products: 'Products',
        categories: 'Categories',
        customers: 'Customers',
    };
    return labels[scope] ?? scope;
}

export default function Index({
    discounts,
    filters,
    summary,
    typeOptions,
    applicableOnOptions,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
}: {
    discounts: DiscountPage;
    filters: DiscountFilters;
    summary: DiscountSummary;
    typeOptions: DiscountTypeOption[];
    applicableOnOptions: DiscountApplicableOnOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<Discount | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const query = (
        overrides: Record<string, string | undefined> = {},
        searchTerm = search,
    ): Record<string, string | undefined> => ({
        search: searchTerm || undefined,
        status: filters.status ?? undefined,
        type: filters.type ?? undefined,
        applicable_on: filters.applicableOn ?? undefined,
        sort: filters.sort ?? undefined,
        direction: filters.direction ?? undefined,
        ...overrides,
        page: undefined,
    });

    const apply = (patch: Record<string, string | undefined>) =>
        router.get('/discounts', query(patch), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== String(filters.search ?? '')) {
                router.get('/discounts', query(), {
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                });
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const hasFilters =
        Boolean(search) ||
        Boolean(filters.status) ||
        Boolean(filters.type) ||
        Boolean(filters.applicableOn);

    const confirmDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleting(true);
        setDeleteError(null);
        router.delete(`/discounts/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.discount as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This discount could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = discounts.last_page;
        const current = discounts.current_page;
        const start = Math.max(1, Math.min(current - 2, total - 4));
        const end = Math.min(total, start + 4);
        return Array.from(
            { length: Math.max(0, end - start + 1) },
            (_, i) => start + i,
        );
    })();

    const pageHref = (page: number): string => {
        const params = new URLSearchParams();
        Object.entries(query({}, String(filters.search ?? ''))).forEach(
            ([key, value]) => {
                if (value !== null && value !== undefined && value !== '') {
                    params.set(key, String(value));
                }
            },
        );
        params.set('page', String(page));
        return `/discounts?${params.toString()}`;
    };

    const today = new Date().toISOString().split('T')[0];

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Marketing
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Discounts
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage discount campaigns for your company.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/discounts/create">
                            <Plus className="size-4" />
                            Add Discount
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Discount summary"
                className="grid gap-3 sm:grid-cols-3"
            >
                <SummaryCard
                    icon={<Percent className="size-4" />}
                    label="Total Discounts"
                    value={summary.total.toLocaleString()}
                />
                <SummaryCard
                    icon={<Power className="size-4" />}
                    label="Active"
                    value={summary.active.toLocaleString()}
                />
                <SummaryCard
                    icon={<Tag className="size-4" />}
                    label="Running Now"
                    value={summary.running.toLocaleString()}
                />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search discounts..."
                        aria-label="Search discounts"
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
                <select
                    aria-label="Filter status"
                    value={String(filters.status ?? '')}
                    onChange={(event) =>
                        apply({ status: event.target.value || undefined })
                    }
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                >
                    <option value="">All status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                </select>
                <select
                    aria-label="Filter type"
                    value={String(filters.type ?? '')}
                    onChange={(event) =>
                        apply({ type: event.target.value || undefined })
                    }
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                >
                    <option value="">All types</option>
                    {typeOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                <select
                    aria-label="Filter scope"
                    value={String(filters.applicableOn ?? '')}
                    onChange={(event) =>
                        apply({ applicableOn: event.target.value || undefined })
                    }
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                >
                    <option value="">All scopes</option>
                    {applicableOnOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get('/discounts', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Discount</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Value</ListHeadCell>
                        <ListHeadCell>Applies To</ListHeadCell>
                        <ListHeadCell>Validity</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {discounts.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <Percent className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No discounts match your search or filters'
                                            : 'No discounts found'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing the search or filters.'
                                            : 'Create your first discount to start reducing cart totals.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/discounts',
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
                                                    <Link href="/discounts/create">
                                                        <Plus className="size-4" />
                                                        Add Discount
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            discounts.data.map((discount) => (
                                <DiscountRow
                                    key={discount.id}
                                    discount={discount}
                                    canUpdate={canUpdate}
                                    canDelete={canDelete}
                                    canStatus={canStatus}
                                    onDelete={() => {
                                        setDeleteError(null);
                                        setDeleteTarget(discount);
                                    }}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {discounts.from ?? 0}–{discounts.to ?? 0} of{' '}
                        {discounts.total} discounts
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                discounts.current_page === 1
                                    ? null
                                    : pageHref(discounts.current_page - 1)
                            }
                            disabled={discounts.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === discounts.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                discounts.current_page === discounts.last_page
                                    ? null
                                    : pageHref(discounts.current_page + 1)
                            }
                            disabled={
                                discounts.current_page ===
                                    discounts.last_page ||
                                discounts.last_page === 0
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
                                <DialogTitle>Delete Discount?</DialogTitle>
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

function DiscountRow({
    discount,
    canUpdate,
    canDelete,
    canStatus,
    onDelete,
}: {
    discount: Discount;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    onDelete: () => void;
}) {
    const today = new Date().toISOString().split('T')[0];
    const isRunning =
        discount.is_active &&
        discount.valid_from <= today &&
        discount.valid_until >= today;

    return (
        <ListRow className="group">
            <ListCell primary>
                <span className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[11px] font-bold text-[#1e3a5f]">
                        {discount.name
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((word) => word[0])
                            .join('')
                            .toUpperCase()}
                    </span>
                    <Link
                        href={`/discounts/${discount.id}`}
                        className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                    >
                        {discount.name}
                    </Link>
                </span>
            </ListCell>
            <ListCell>
                <span className="text-xs font-medium text-slate-700">
                    {typeLabel(discount.discount_type)}
                </span>
            </ListCell>
            <ListCell>
                <span className="font-semibold text-slate-700">
                    {discount.discount_type === 'percentage'
                        ? `${discount.discount_value}%`
                        : formatCurrency(discount.discount_value)}
                </span>
            </ListCell>
            <ListCell>
                <span className="text-xs font-medium text-slate-700">
                    {scopeLabel(discount.applicable_on)}
                </span>
                {discount.applicable_on !== 'all' && (
                    <span className="block text-xs text-slate-500">
                        {discount.targets_count ?? 0} target
                        {discount.targets_count === 1 ? '' : 's'}
                    </span>
                )}
            </ListCell>
            <ListCell className="whitespace-nowrap">
                <span className="text-sm text-slate-700">
                    {formatDate(discount.valid_from)}
                </span>
                <span className="text-xs text-slate-500">
                    to {formatDate(discount.valid_until)}
                </span>
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={isRunning ? 'bg-emerald-500' : 'bg-slate-400'}
                    textClassName={
                        isRunning ? 'text-emerald-700' : 'text-slate-500'
                    }
                >
                    {isRunning
                        ? 'Running'
                        : discount.is_active
                          ? 'Scheduled'
                          : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${discount.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Discount actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/discounts/${discount.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        {canUpdate && (
                            <DropdownMenuItem asChild>
                                <Link href={`/discounts/${discount.id}/edit`}>
                                    <Edit3 className="size-4" />
                                    Edit discount
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canStatus && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() =>
                                        router.patch(
                                            `/discounts/${discount.id}/status`,
                                            { is_active: !discount.is_active },
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Power className="size-4" />
                                    {discount.is_active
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
                                    Delete discount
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
        { title: 'Marketing', href: '/discounts' },
        { title: 'Discounts', href: '/discounts' },
    ] satisfies BreadcrumbItem[],
};
