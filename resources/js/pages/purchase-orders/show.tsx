import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    BookOpenText,
    Building2,
    MoreHorizontal,
    Package,
    Pencil,
    Printer,
    Download,
    Send,
    CheckCircle2,
    ShoppingBag,
    Trash2,
    Truck,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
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
        maximumFractionDigits: 2,
    });
}

export default function Show({
    order,
    canUpdate,
    canDelete,
    canTransition,
}: {
    order: PurchaseOrder;
    canUpdate: boolean;
    canDelete: boolean;
    canTransition: boolean;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [cancelNote, setCancelNote] = useState('');
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const style = STATUS_STYLES[order.status];
    const items = order.items ?? [];

    const patch = (action: 'send' | 'confirm', success: string): void => {
        setBusy(true);
        router.patch(
            `/purchase-orders/${order.id}/${action}`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success(success),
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
                            onClick={() =>
                                patch('send', 'Order sent to supplier.')
                            }
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Send className="size-4" /> Send
                        </Button>
                    )}
                    {canTransition && order.status === 'sent' && (
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => patch('confirm', 'Order confirmed.')}
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <CheckCircle2 className="size-4" /> Confirm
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
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-9"
                        onClick={() => window.print()}
                    >
                        <Printer className="size-4" /> Print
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
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem label="PO Number" value={order.po_no} />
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
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                                <th className="py-2 pr-3 font-medium">
                                                    Product
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Qty
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Received
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Unit Cost
                                                </th>
                                                <th className="py-2 text-right font-medium">
                                                    Line Total
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((item) => (
                                                <tr
                                                    key={item.id}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2 pr-3">
                                                        <span className="font-medium text-slate-900">
                                                            {item.product
                                                                ?.name ??
                                                                `#${item.product_id}`}
                                                        </span>
                                                        {item.product?.code && (
                                                            <code className="block text-xs text-slate-400">
                                                                {
                                                                    item.product
                                                                        .code
                                                                }
                                                            </code>
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(item.quantity)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(
                                                            item.received_quantity,
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(item.unit_cost)}
                                                    </td>
                                                    <td className="py-2 text-right font-mono">
                                                        {money(item.line_total)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <BookOpenText className="size-4 text-[#1e3a5f]" />
                                Totals & Notes
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Subtotal"
                                value={money(order.subtotal)}
                            />
                            <InfoItem
                                label="Discount"
                                value={money(order.discount)}
                            />
                            <InfoItem label="Tax" value={money(order.tax)} />
                            <InfoItem
                                label="Total"
                                value={money(order.total)}
                            />
                            <InfoItem label="Notes" value={order.note} />
                        </CardContent>
                    </Card>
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
