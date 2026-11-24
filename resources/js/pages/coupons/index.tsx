import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    Ticket,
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
    Coupon,
    CouponFilters,
    CouponPage,
    CouponSummary,
} from '@/types/coupon';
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

export default function Index({
    coupons,
    filters,
    summary,
    canCreate,
    canUpdate,
    canDelete,
}: {
    coupons: CouponPage;
    filters: CouponFilters;
    summary: CouponSummary;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const query = (
        overrides: Record<string, string | undefined> = {},
        searchTerm = search,
    ): Record<string, string | undefined> => ({
        search: searchTerm || undefined,
        status: filters.status ?? undefined,
        sort: filters.sort ?? undefined,
        direction: filters.direction ?? undefined,
        ...overrides,
        page: undefined,
    });

    const apply = (patch: Record<string, string | undefined>) =>
        router.get('/coupons', query(patch), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== String(filters.search ?? '')) {
                router.get('/coupons', query(), {
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                });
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
        router.delete(`/coupons/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.coupon as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This coupon could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = coupons.last_page;
        const current = coupons.current_page;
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
        return `/coupons?${params.toString()}`;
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
                        Coupons
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage coupon campaigns for your company.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/coupons/create">
                            <Plus className="size-4" />
                            Add Coupon
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Coupon summary"
                className="grid gap-3 sm:grid-cols-3"
            >
                <SummaryCard
                    icon={<Ticket className="size-4" />}
                    label="Total Coupons"
                    value={summary.total.toLocaleString()}
                />
                <SummaryCard
                    icon={<Ticket className="size-4" />}
                    label="Available"
                    value={summary.available.toLocaleString()}
                />
                <SummaryCard
                    icon={<Power className="size-4" />}
                    label="Redeemed"
                    value={summary.used.toLocaleString()}
                />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search coupons..."
                        aria-label="Search coupons"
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
                    <option value="available">Available</option>
                    <option value="used">Redeemed</option>
                </select>
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get('/coupons', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Coupon</ListHeadCell>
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
                        {coupons.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <Ticket className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No coupons match your search or filters'
                                            : 'No coupons found'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing the search or filters.'
                                            : 'Create your first coupon to start reducing cart totals.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/coupons',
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
                                                    <Link href="/coupons/create">
                                                        <Plus className="size-4" />
                                                        Add Coupon
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            coupons.data.map((coupon) => (
                                <CouponRow
                                    key={coupon.id}
                                    coupon={coupon}
                                    canUpdate={canUpdate}
                                    canDelete={canDelete}
                                    onDelete={() => {
                                        setDeleteError(null);
                                        setDeleteTarget(coupon);
                                    }}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {coupons.from ?? 0}–{coupons.to ?? 0} of{' '}
                        {coupons.total} coupons
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                coupons.current_page === 1
                                    ? null
                                    : pageHref(coupons.current_page - 1)
                            }
                            disabled={coupons.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === coupons.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                coupons.current_page === coupons.last_page
                                    ? null
                                    : pageHref(coupons.current_page + 1)
                            }
                            disabled={
                                coupons.current_page === coupons.last_page ||
                                coupons.last_page === 0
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
                                <DialogTitle>Delete Coupon?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {deleteTarget?.code}”? This action cannot be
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

function CouponRow({
    coupon,
    canUpdate,
    canDelete,
    onDelete,
}: {
    coupon: Coupon;
    canUpdate: boolean;
    canDelete: boolean;
    onDelete: () => void;
}) {
    return (
        <ListRow className="group">
            <ListCell primary>
                <span className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[11px] font-bold text-[#1e3a5f]">
                        {coupon.code.slice(0, 2).toUpperCase()}
                    </span>
                    <Link
                        href={`/coupons/${coupon.id}`}
                        className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                    >
                        {coupon.code}
                    </Link>
                </span>
            </ListCell>
            <ListCell>
                <span className="font-semibold text-slate-900">
                    {coupon.discount?.name ?? '—'}
                </span>
                <span className="block text-xs text-slate-500">
                    {coupon.discount
                        ? coupon.discount.discount_type === 'percentage'
                            ? `${coupon.discount.discount_value}% off`
                            : `৳${coupon.discount.discount_value} off`
                        : 'Discount removed'}
                </span>
            </ListCell>
            <ListCell className="whitespace-nowrap">
                <span className="text-sm text-slate-700">
                    {coupon.used_on ? formatDate(coupon.used_on) : '—'}
                </span>
                {coupon.usedByCustomer && (
                    <span className="block text-xs text-slate-500">
                        {coupon.usedByCustomer.name}
                    </span>
                )}
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        coupon.is_used ? 'bg-slate-400' : 'bg-emerald-500'
                    }
                    textClassName={
                        coupon.is_used ? 'text-slate-500' : 'text-emerald-700'
                    }
                >
                    {coupon.is_used ? 'Redeemed' : 'Available'}
                </StatusDot>
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${coupon.code}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Coupon actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/coupons/${coupon.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        {canUpdate && (
                            <DropdownMenuItem asChild>
                                <Link href={`/coupons/${coupon.id}/edit`}>
                                    <Edit3 className="size-4" />
                                    Edit coupon
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canUpdate && coupon.is_used && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() =>
                                        router.patch(
                                            `/coupons/${coupon.id}/reset`,
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Power className="size-4" />
                                    Reset coupon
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
                                    Delete coupon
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
        { title: 'Marketing', href: '/coupons' },
        { title: 'Coupons', href: '/coupons' },
    ] satisfies BreadcrumbItem[],
};
