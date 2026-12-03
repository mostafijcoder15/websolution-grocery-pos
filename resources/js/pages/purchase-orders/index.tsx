import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DownloadPdfButton } from '@/components/download-pdf-button';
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    BranchOption,
    PurchaseOrder,
    PurchaseOrderFilters,
    PurchaseOrderOption,
    PurchaseOrderPage,
    PurchaseOrderStatus,
    PurchaseOrderSummary,
} from '@/types/purchase-order';

const STATUS_STYLES: Record<
    PurchaseOrderStatus,
    { dot: string; text: string; label: string }
> = {
    draft: { dot: 'bg-slate-400', text: 'text-slate-500', label: 'Draft' },
    sent: { dot: 'bg-blue-500', text: 'text-blue-700', label: 'Sent' },
    confirmed: {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700',
        label: 'Confirmed',
    },
    partially_received: {
        dot: 'bg-amber-500',
        text: 'text-amber-700',
        label: 'Partially Received',
    },
    received: { dot: 'bg-teal-500', text: 'text-teal-700', label: 'Received' },
    cancelled: { dot: 'bg-red-500', text: 'text-red-700', label: 'Cancelled' },
};

export default function Index({
    orders,
    filters,
    summary,
    supplierOptions,
    branchOptions,
    canCreate,
    canUpdate,
    canDelete,
}: {
    orders: PurchaseOrderPage;
    filters: PurchaseOrderFilters;
    summary: PurchaseOrderSummary;
    supplierOptions: PurchaseOrderOption[];
    branchOptions: BranchOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<PurchaseOrder | null>(null);
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/purchase-orders',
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
    const exportHref = useMemo(() => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (filters.status) params.set('status', String(filters.status));
        if (filters.supplier) params.set('supplier', String(filters.supplier));
        if (filters.branch) params.set('branch', String(filters.branch));
        params.set('print', '1');
        return `/purchase-orders/export?${params.toString()}`;
    }, [search, filters.status, filters.supplier, filters.branch]);
    const pageHref = (page: number) =>
        `/purchase-orders?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    const confirmDelete = () => {
        if (!deleting) return;
        router.delete(`/purchase-orders/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.order as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Order could not be deleted.',
                ),
        });
    };
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Purchases
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Purchase Orders
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Draft, send and confirm supplier purchase orders.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DownloadPdfButton
                        href={exportHref}
                        title="Download the filtered purchase order list as PDF"
                        className="h-10"
                    />
                    {canCreate && (
                        <Button
                            asChild
                            className="h-10 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href="/purchase-orders/create">
                                <Plus className="size-4" /> New Purchase
                            </Link>
                        </Button>
                    )}
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-4">
                <Summary label="Total Orders" value={summary.total} />
                <Summary label="Draft" value={summary.draft} />
                <Summary label="Confirmed" value={summary.confirmed} />
                <Summary label="Order Value" value={summary.totalValue} money />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search PO number or supplier..."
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
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['draft', 'Draft'],
                        ['sent', 'Sent'],
                        ['confirmed', 'Confirmed'],
                        ['partially_received', 'Partially Received'],
                        ['received', 'Received'],
                        ['cancelled', 'Cancelled'],
                    ]}
                />
                <Select
                    value={filters.supplier ?? ''}
                    onChange={(value) =>
                        apply({ supplier: value || undefined })
                    }
                    options={[
                        ['', 'All suppliers'],
                        ...supplierOptions.map(
                            (option) =>
                                [String(option.id), option.name] as string[],
                        ),
                    ]}
                />
                <Select
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map(
                            (branch) =>
                                [String(branch.id), branch.name] as string[],
                        ),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>PO Number</ListHeadCell>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Order Date</ListHeadCell>
                        <ListHeadCell>Items</ListHeadCell>
                        <ListHeadCell>Total</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {orders.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No purchase orders found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create an order or adjust your filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            orders.data.map((order) => {
                                const style = STATUS_STYLES[order.status];
                                return (
                                    <ListRow key={order.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/purchase-orders/${order.id}`}
                                                className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {order.po_no}
                                            </Link>
                                        </ListCell>
                                        <ListCell>
                                            {order.supplier?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {order.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {String(order.order_date).slice(
                                                0,
                                                10,
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {order.items_count ?? 0}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {Number(
                                                    order.total ?? 0,
                                                ).toLocaleString('en-US', {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={style.dot}
                                                textClassName={style.text}
                                            >
                                                {style.label}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                    >
                                                        <MoreHorizontal className="size-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>
                                                        Order actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/purchase-orders/${order.id}`}
                                                        >
                                                            <ExternalLink className="size-4" />{' '}
                                                            View details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {canUpdate &&
                                                        order.status ===
                                                            'draft' && (
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={`/purchase-orders/${order.id}/edit`}
                                                                >
                                                                    <Edit3 className="size-4" />{' '}
                                                                    Edit order
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        )}
                                                    {canDelete &&
                                                        order.status ===
                                                            'draft' && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    variant="destructive"
                                                                    onSelect={() =>
                                                                        setDeleting(
                                                                            order,
                                                                        )
                                                                    }
                                                                >
                                                                    <Trash2 className="size-4" />{' '}
                                                                    Delete order
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {orders.data.length} of{' '}
                        {orders.total.toLocaleString()} orders
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                orders.current_page > 1
                                    ? pageHref(orders.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {orders.current_page} of {orders.last_page}
                        </span>
                        <Page
                            href={
                                orders.current_page < orders.last_page
                                    ? pageHref(orders.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
            <Dialog
                open={deleting !== null}
                onOpenChange={(open) => !open && setDeleting(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Order?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete order “
                                    {deleting?.po_no}”? This cannot be undone.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleting(null)}
                        >
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={confirmDelete}>
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function Summary({
    label,
    value,
    money,
}: {
    label: string;
    value: number | string;
    money?: boolean;
}) {
    const display = money
        ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
        : Number(value).toLocaleString();
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {display}
            </span>
        </div>
    );
}
function Select({
    value,
    onChange,
    options,
}: {
    value: string;
    onChange: (value: string) => void;
    options: string[][];
}) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            {options.map(([option, label]) => (
                <option key={option} value={option}>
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
Index.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchase-orders' },
        { title: 'Purchase Orders', href: '/purchase-orders' },
    ] satisfies BreadcrumbItem[],
};
