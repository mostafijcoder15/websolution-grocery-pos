import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Building2,
    CalendarClock,
    CheckCircle2,
    Download,
    MoreHorizontal,
    Package,
    Pencil,
    Printer,
    Receipt,
    Send,
    ShoppingBag,
    Trash2,
    Truck,
    XCircle,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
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
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    PurchaseOrder,
    PurchaseOrderStatus,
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

function formatDateTime(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function SummaryStat({
    label,
    value,
    hint,
    icon,
}: {
    label: string;
    value: ReactNode;
    hint?: ReactNode;
    icon: ReactNode;
}) {
    return (
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                {icon}
            </span>
            <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                    {label}
                </p>
                <p className="mt-0.5 truncate text-base font-bold text-slate-900">
                    {value}
                </p>
                {hint && (
                    <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
                )}
            </div>
        </div>
    );
}

export default function Show({
    order,
    canUpdate,
    canDelete,
    canTransition,
    canReceive,
    linkedPurchase,
}: {
    order: PurchaseOrder;
    canUpdate: boolean;
    canDelete: boolean;
    canTransition: boolean;
    canReceive: boolean;
    linkedPurchase: { id: number; purchase_no: string } | null;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [cancelNote, setCancelNote] = useState('');
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const style = STATUS_STYLES[order.status];
    const items = order.items ?? [];

    const orderedQuantity = items.reduce(
        (sum, item) => sum + Number(item.quantity ?? 0),
        0,
    );
    const receivedQuantity = items.reduce(
        (sum, item) => sum + Number(item.received_quantity ?? 0),
        0,
    );

    const patch = (action: 'send' | 'confirm', success?: string): void => {
        setBusy(true);
        router.patch(
            `/purchase-orders/${order.id}/${action}`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    // The server flashes the exact send outcome: email sent,
                    // no supplier address, or delivery failure.
                    if (success) {
                        toast.success(success);
                    }
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Status could not be changed.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmCancel = (): void => {
        setBusy(true);
        router.patch(
            `/purchase-orders/${order.id}/cancel`,
            { note: cancelNote === '' ? undefined : cancelNote },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCancelDialog(false);
                    setCancelNote('');
                    toast.success('Purchase order cancelled.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Order could not be cancelled.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/purchase-orders/${order.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.order as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This order could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6 print:max-w-none print:p-0">
            <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <ShoppingBag className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Purchases · Purchase Orders
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {order.po_no}
                            </h1>
                            <StatusDot
                                dotClassName={style.dot}
                                textClassName={style.text}
                            >
                                {style.label}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {order.supplier?.name} · {order.branch?.name}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/purchase-orders">
                            <ArrowLeft className="size-4" />
                            Back to Orders
                        </Link>
                    </Button>
                    {canTransition && order.status === 'draft' && (
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => patch('send')}
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Send className="size-4" /> Send to Supplier
                        </Button>
                    )}
                    {canTransition && order.status === 'sent' && (
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => patch('confirm', 'Order confirmed.')}
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <CheckCircle2 className="size-4" /> Confirm Order
                        </Button>
                    )}
                    {canReceive &&
                        order.status === 'confirmed' &&
                        !linkedPurchase && (
                            <Button
                                size="sm"
                                className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                                asChild
                            >
                                <Link
                                    href={`/purchase-receivings/create?purchase_order_id=${order.id}`}
                                >
                                    <Truck className="size-4" /> New Receiving
                                </Link>
                            </Button>
                        )}
                    {canReceive &&
                        linkedPurchase &&
                        ['confirmed', 'partially_received'].includes(
                            order.status,
                        ) && (
                            <Button
                                size="sm"
                                className="h-9 bg-amber-600 text-white hover:bg-amber-700"
                                asChild
                            >
                                <Link
                                    href={`/purchase-receivings/create?purchase_id=${linkedPurchase.id}`}
                                >
                                    <Truck className="size-4" /> Continue
                                    Receiving
                                </Link>
                            </Button>
                        )}
                    {canTransition &&
                        ['draft', 'sent', 'confirmed'].includes(
                            order.status,
                        ) && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setShowCancelDialog(true)}
                                className="h-9"
                            >
                                <XCircle className="size-4" /> Cancel
                            </Button>
                        )}
                    {canUpdate && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link href={`/purchase-orders/${order.id}/edit`}>
                                <Pencil className="size-4" /> Edit
                            </Link>
                        </Button>
                    )}
                    <Button size="sm" variant="outline" className="h-9" asChild>
                        <a
                            href={`/purchase-orders/${order.id}/print`}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <Printer className="size-4" /> Print
                        </a>
                    </Button>
                    <Button size="sm" variant="outline" className="h-9" asChild>
                        <a href={`/purchase-orders/${order.id}/export`}>
                            <Download className="size-4" /> CSV
                        </a>
                    </Button>
                    {canDelete && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${order.po_no}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onClick={() => {
                                        setDeleteError(null);
                                        setShowDeleteDialog(true);
                                    }}
                                    className="text-red-600 focus:text-red-600"
                                >
                                    <Trash2 className="size-4" />
                                    Delete order
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
                <SummaryStat
                    label="Order Total"
                    value={money(order.total)}
                    hint={`${items.length} line${items.length === 1 ? '' : 's'} on this order`}
                    icon={<Receipt className="size-4" />}
                />
                <SummaryStat
                    label="Ordered Qty"
                    value={qty(orderedQuantity)}
                    hint={`${qty(receivedQuantity)} received so far`}
                    icon={<Package className="size-4" />}
                />
                <SummaryStat
                    label="Expected Date"
                    value={
                        order.expected_date
                            ? String(order.expected_date).slice(0, 10)
                            : 'Not set'
                    }
                    hint={`Ordered ${String(order.order_date).slice(0, 10)}`}
                    icon={<CalendarClock className="size-4" />}
                />
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <ShoppingBag className="size-4 text-[#1e3a5f]" />
                                Order Information
                            </CardTitle>
                            <CardDescription>
                                Supplier, destination and schedule.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                            <InfoItem
                                label="PO Number"
                                value={order.po_no}
                                mono
                            />
                            <InfoItem label="Status" value={style.label} />
                            <InfoItem
                                label="Supplier"
                                value={order.supplier?.name}
                            />
                            <InfoItem
                                label="Branch"
                                value={order.branch?.name}
                            />
                            <InfoItem
                                label="Order Date"
                                value={String(order.order_date).slice(0, 10)}
                            />
                            <InfoItem
                                label="Expected Date"
                                value={
                                    order.expected_date
                                        ? String(order.expected_date).slice(
                                              0,
                                              10,
                                          )
                                        : null
                                }
                            />
                            <InfoItem
                                label="Company"
                                value={order.company?.name}
                            />
                            <InfoItem
                                label="Confirmed By"
                                value={order.approver?.name}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Package className="size-4 text-[#1e3a5f]" />
                                Order Items
                            </CardTitle>
                            <CardDescription>
                                {items.length} line
                                {items.length === 1 ? '' : 's'} · receiving
                                progress updates here.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {items.length === 0 ? (
                                <EmptyState
                                    icon={Package}
                                    title="No items"
                                    description="This order has no line items."
                                    className="py-6"
                                />
                            ) : (
                                <>
                                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                                        <table className="w-full min-w-[560px] text-sm">
                                            <thead>
                                                <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white uppercase">
                                                    <th className="w-10 px-3 py-2.5 font-semibold">
                                                        #
                                                    </th>
                                                    <th className="px-3 py-2.5 font-semibold">
                                                        Product
                                                    </th>
                                                    <th className="w-20 px-3 py-2.5 text-right font-semibold">
                                                        Qty
                                                    </th>
                                                    <th className="w-24 px-3 py-2.5 text-right font-semibold">
                                                        Received
                                                    </th>
                                                    <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                                        Unit Cost
                                                    </th>
                                                    <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                                        Line Total
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {items.map((item, index) => {
                                                    const quantity = Number(
                                                        item.quantity ?? 0,
                                                    );
                                                    const received = Number(
                                                        item.received_quantity ??
                                                            0,
                                                    );
                                                    const linePercent =
                                                        quantity > 0
                                                            ? Math.min(
                                                                  100,
                                                                  Math.round(
                                                                      (received /
                                                                          quantity) *
                                                                          100,
                                                                  ),
                                                              )
                                                            : 0;
                                                    return (
                                                        <tr
                                                            key={item.id}
                                                            className="border-t border-slate-100 bg-white transition-colors first:border-t-0 hover:bg-slate-50/70"
                                                        >
                                                            <td className="px-3 py-2.5 align-middle">
                                                                <span className="inline-flex size-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                                                                    {index + 1}
                                                                </span>
                                                            </td>
                                                            <td className="px-3 py-2.5">
                                                                <span className="font-medium text-slate-900">
                                                                    {item
                                                                        .product
                                                                        ?.name ??
                                                                        `#${item.product_id}`}
                                                                </span>
                                                                {item.product
                                                                    ?.code && (
                                                                    <code className="mt-0.5 block text-xs text-slate-400">
                                                                        {
                                                                            item
                                                                                .product
                                                                                .code
                                                                        }
                                                                    </code>
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                                                                {qty(
                                                                    item.quantity,
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right">
                                                                <span className="font-mono text-slate-700">
                                                                    {qty(
                                                                        item.received_quantity,
                                                                    )}
                                                                </span>
                                                                <span className="mt-0.5 block text-xs text-slate-400">
                                                                    {
                                                                        linePercent
                                                                    }
                                                                    % received
                                                                </span>
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                                                                {money(
                                                                    item.unit_cost,
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                                                                {money(
                                                                    item.line_total,
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className="mt-4 flex justify-end">
                                        <dl className="w-full max-w-sm rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                                            <div className="flex items-center justify-between gap-4 py-1">
                                                <dt className="text-sm text-slate-500">
                                                    Subtotal
                                                </dt>
                                                <dd className="font-mono text-sm font-medium text-slate-700">
                                                    {money(order.subtotal)}
                                                </dd>
                                            </div>
                                            <div className="flex items-center justify-between gap-4 py-1">
                                                <dt className="text-sm text-slate-500">
                                                    Discount
                                                </dt>
                                                <dd className="font-mono text-sm font-medium text-emerald-600">
                                                    −{money(order.discount)}
                                                </dd>
                                            </div>
                                            <div className="flex items-center justify-between gap-4 py-1">
                                                <dt className="text-sm text-slate-500">
                                                    Tax
                                                </dt>
                                                <dd className="font-mono text-sm font-medium text-slate-700">
                                                    +{money(order.tax)}
                                                </dd>
                                            </div>
                                            <div className="mt-2 flex items-center justify-between gap-4 border-t border-slate-200 pt-3">
                                                <dt className="text-sm font-semibold text-slate-900">
                                                    Total
                                                </dt>
                                                <dd className="font-mono text-lg font-bold text-[#1b5bb5]">
                                                    {money(order.total)}
                                                </dd>
                                            </div>
                                        </dl>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {order.note && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Receipt className="size-4 text-[#1e3a5f]" />
                                    Notes
                                </CardTitle>
                                <CardDescription>
                                    Internal notes for this order.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <p className="text-sm leading-6 whitespace-pre-line text-slate-600">
                                    {order.note}
                                </p>
                            </CardContent>
                        </Card>
                    )}
                </div>

                <aside className="grid min-w-0 gap-4 print:hidden">
                    <Card>
                        <CardHeader>
                            <CardTitle>Operational Status</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem label="Status" value={style.label} />
                            <InfoItem
                                label="Created By"
                                value={order.creator?.name}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(order.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(order.updated_at)}
                            />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Truck className="size-4 text-[#1e3a5f]" />
                                Supplier Contact
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Supplier"
                                value={order.supplier?.name}
                            />
                            <InfoItem
                                label="Phone"
                                value={order.supplier?.phone}
                            />
                            <InfoItem
                                label="Email"
                                value={order.supplier?.email}
                            />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Building2 className="size-4 text-[#1e3a5f]" />
                                Destination
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Branch"
                                value={order.branch?.name}
                            />
                            <InfoItem
                                label="Company"
                                value={order.company?.name}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Cancel Order {order.po_no}?</DialogTitle>
                        <DialogDescription>
                            Optionally record why this order was cancelled.
                            Cancelled orders cannot be received.
                        </DialogDescription>
                    </DialogHeader>
                    <Input
                        value={cancelNote}
                        maxLength={500}
                        onChange={(event) => setCancelNote(event.target.value)}
                        placeholder="Cancellation reason (optional)"
                        className="h-9"
                    />
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowCancelDialog(false)}
                        >
                            Keep Order
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmCancel}
                        >
                            Cancel Order
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={showDeleteDialog}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setShowDeleteDialog(false);
                        setDeleteError(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Order?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete order “
                                    {order.po_no}”? This action cannot be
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
                            disabled={busy}
                            onClick={() => {
                                setShowDeleteDialog(false);
                                setDeleteError(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmDelete}
                        >
                            {busy ? 'Deleting...' : 'Delete'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchase-orders' },
        { title: 'Purchase Orders', href: '/purchase-orders' },
        { title: 'Order Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
