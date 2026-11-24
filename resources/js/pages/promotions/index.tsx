import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    Megaphone,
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
    Promotion,
    PromotionFilters,
    PromotionPage,
    PromotionSummary,
    PromotionTypeOption,
} from '@/types/promotion';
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

function typeLabel(type: PromotionTypeOption['value']): string {
    const labels: Record<string, string> = {
        percentage: 'Percentage',
        fixed: 'Fixed Amount',
        bxgy: 'Buy X Get Y',
        promotional_price: 'Promotional Price',
    };
    return labels[type] ?? type;
}

export default function Index({
    promotions,
    filters,
    summary,
    typeOptions,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
}: {
    promotions: PromotionPage;
    filters: PromotionFilters;
    summary: PromotionSummary;
    typeOptions: PromotionTypeOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<Promotion | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/promotions',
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
                    '/promotions',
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
        Boolean(search) || Boolean(filters.status) || Boolean(filters.type);

    const confirmDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleting(true);
        setDeleteError(null);
        router.delete(`/promotions/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.promotion as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This promotion could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = promotions.last_page;
        const current = promotions.current_page;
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
        return `/promotions?${params.toString()}`;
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
                        Promotions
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
                        <Link href="/promotions/create">
                            <Plus className="size-4" />
                            Add Promotion
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Promotion summary"
                className="grid gap-3 sm:grid-cols-3"
            >
                <SummaryCard
                    icon={<Megaphone className="size-4" />}
                    label="Total Promotions"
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
                        placeholder="Search promotions..."
                        aria-label="Search promotions"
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
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get('/promotions', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Promotion</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Value</ListHeadCell>
                        <ListHeadCell>Period</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {promotions.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <Megaphone className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No promotions match your search or filters'
                                            : 'No promotions found'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing the search or filters.'
                                            : 'Create your first promotion to start running discount campaigns.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/promotions',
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
                                                    <Link href="/promotions/create">
                                                        <Plus className="size-4" />
                                                        Add Promotion
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            promotions.data.map((promotion) => (
                                <PromotionRow
                                    key={promotion.id}
                                    promotion={promotion}
                                    canUpdate={canUpdate}
                                    canDelete={canDelete}
                                    canStatus={canStatus}
                                    onDelete={() => {
                                        setDeleteError(null);
                                        setDeleteTarget(promotion);
                                    }}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {promotions.from ?? 0}–{promotions.to ?? 0} of{' '}
                        {promotions.total} promotions
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                promotions.current_page === 1
                                    ? null
                                    : pageHref(promotions.current_page - 1)
                            }
                            disabled={promotions.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === promotions.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                promotions.current_page === promotions.last_page
                                    ? null
                                    : pageHref(promotions.current_page + 1)
                            }
                            disabled={
                                promotions.current_page ===
                                    promotions.last_page ||
                                promotions.last_page === 0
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
                                <DialogTitle>Delete Promotion?</DialogTitle>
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

function PromotionRow({
    promotion,
    canUpdate,
    canDelete,
    canStatus,
    onDelete,
}: {
    promotion: Promotion;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    onDelete: () => void;
}) {
    const today = new Date().toISOString().split('T')[0];
    const isRunning =
        promotion.is_active &&
        promotion.start_date <= today &&
        promotion.end_date >= today;

    return (
        <ListRow className="group">
            <ListCell primary>
                <span className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[11px] font-bold text-[#1e3a5f]">
                        {promotion.name
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((word) => word[0])
                            .join('')
                            .toUpperCase()}
                    </span>
                    <Link
                        href={`/promotions/${promotion.id}`}
                        className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                    >
                        {promotion.name}
                    </Link>
                </span>
            </ListCell>
            <ListCell>
                <span className="text-xs font-medium text-slate-700">
                    {typeLabel(promotion.type)}
                </span>
            </ListCell>
            <ListCell>
                <span className="font-semibold text-slate-700">
                    {promotion.type === 'percentage'
                        ? `${promotion.value}%`
                        : promotion.type === 'fixed'
                          ? formatCurrency(promotion.value)
                          : promotion.type === 'bxgy'
                            ? `Buy ${promotion.buy_quantity ?? 0} Get ${promotion.get_quantity ?? 0}`
                            : formatCurrency(promotion.value)}
                </span>
            </ListCell>
            <ListCell className="whitespace-nowrap">
                <span className="text-sm text-slate-700">
                    {formatDate(promotion.start_date)}
                </span>
                <span className="text-xs text-slate-500">
                    to {formatDate(promotion.end_date)}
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
                        : promotion.is_active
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
                            aria-label={`Actions for ${promotion.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Promotion actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/promotions/${promotion.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        {canUpdate && (
                            <DropdownMenuItem asChild>
                                <Link href={`/promotions/${promotion.id}/edit`}>
                                    <Edit3 className="size-4" />
                                    Edit promotion
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canStatus && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() =>
                                        router.patch(
                                            `/promotions/${promotion.id}/status`,
                                            { is_active: !promotion.is_active },
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Power className="size-4" />
                                    {promotion.is_active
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
                                    Delete promotion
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
        { title: 'Marketing', href: '/promotions' },
        { title: 'Promotions', href: '/promotions' },
    ] satisfies BreadcrumbItem[],
};
