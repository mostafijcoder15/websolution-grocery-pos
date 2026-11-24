import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Ban,
    CheckCircle2,
    Pencil,
    Printer,
    Trash2,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { StockOut } from '@/types/stock-out';
import { entryNo, reasonLabel } from '@/types/stock-out';

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

function formatDateTime(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
}

export default function Show({
    entry,
    canUpdate,
    canConfirm,
    canCancel,
    canDelete,
}: {
    entry: StockOut;
    canUpdate: boolean;
    canConfirm: boolean;
    canCancel: boolean;
    canDelete: boolean;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [showConfirmDialog, setShowConfirmDialog] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [busy, setBusy] = useState(false);
    const items = entry.items ?? [];
    const confirmed = entry.status === 'confirmed';
    const cancelled = entry.status === 'cancelled';

    const confirmStockOut = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/stock-out/${entry.id}/confirm`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowConfirmDialog(false);
                    toast.success('Stock out confirmed.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Stock out could not be confirmed.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmCancel = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/stock-out/${entry.id}/cancel`,
            { reason: cancelReason || null },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCancelDialog(false);
                    setCancelReason('');
                    toast.success('Stock out cancelled.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Stock out could not be cancelled.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        router.delete(`/inventory/stock-out/${entry.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Stock out could not be deleted.',
                ),
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 print:max-w-none print:p-0">
            <div className="print:hidden">
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/stock-out">
                        <ArrowLeft className="size-4" /> Back to stock out
                    </Link>
                </Button>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Stock Out
                        </p>
                        <h1 className="mt-1 font-mono text-2xl font-bold text-slate-900">
                            {entryNo(entry)}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            {reasonLabel(entry.reason_type)} ·{' '}
                            {entry.warehouse?.name ?? '—'}
                        </p>
                    </div>
                    <span className="flex flex-wrap gap-2">
                        {canUpdate && (
                            <Button size="sm" variant="outline" asChild>
                                <Link
                                    href={`/inventory/stock-out/${entry.id}/edit`}
                                >
                                    <Pencil className="size-3.5" /> Edit
                                </Link>
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => window.print()}
                        >
                            <Printer className="size-3.5" /> Print
                        </Button>
                        {canConfirm && (
                            <Button
                                size="sm"
                                onClick={() => setShowConfirmDialog(true)}
                                disabled={busy}
                            >
                                <CheckCircle2 className="size-3.5" /> Confirm
                                Stock Out
                            </Button>
                        )}
                        {canCancel && (
                            <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600"
                                onClick={() => setShowCancelDialog(true)}
                                disabled={busy}
                            >
                                <Ban className="size-3.5" /> Cancel
                            </Button>
                        )}
                        {canDelete && (
                            <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600"
                                onClick={() => setShowDeleteDialog(true)}
                                disabled={busy}
                            >
                                <Trash2 className="size-3.5" /> Delete
                            </Button>
                        )}
                    </span>
                </div>
            </div>

            <div className="hidden print:block">
                <h1 className="text-xl font-bold">
                    Stock Out {entryNo(entry)}
                </h1>
                <p className="text-sm text-slate-600">
                    {entry.company?.name ?? ''} · {entry.branch?.name ?? ''} ·{' '}
                    {entry.warehouse?.name ?? ''} ·{' '}
                    {formatDate(entry.stock_out_date)} ·{' '}
                    {reasonLabel(entry.reason_type)}
                    {entry.reference_number
                        ? ` · Ref ${entry.reference_number}`
                        : ''}
                </p>
            </div>

            {cancelled && (
                <p className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700 print:hidden">
                    This stock out was cancelled
                    {entry.cancelledBy?.name
                        ? ` by ${entry.cancelledBy.name}`
                        : ''}
                    {entry.cancel_reason ? ` — ${entry.cancel_reason}` : ''}.
                    Reversing movements were recorded; history is preserved.
                </p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Stock Out</CardTitle>
                        <CardDescription>
                            Reason and issue state.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Reason"
                            value={reasonLabel(entry.reason_type)}
                        />
                        <InfoItem
                            label="Status"
                            value={
                                confirmed
                                    ? 'Confirmed'
                                    : cancelled
                                      ? 'Cancelled'
                                      : 'Draft'
                            }
                        />
                        <InfoItem
                            label="Stock Out Date"
                            value={formatDate(entry.stock_out_date)}
                        />
                        <InfoItem
                            label="Warehouse"
                            value={entry.warehouse?.name}
                        />
                        <InfoItem
                            label="Branch"
                            value={entry.branch?.name}
                        />
                        <InfoItem
                            label="Reference"
                            value={entry.reference_number}
                            mono
                        />
                        <InfoItem
                            label="Created By"
                            value={entry.creator?.name}
                        />
                        <InfoItem
                            label="Confirmed By"
                            value={entry.confirmer?.name}
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Summary</CardTitle>
                        <CardDescription>
                            Server-calculated totals.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl className="space-y-1 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Total items</dt>
                                <dd className="font-mono">{items.length}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">
                                    Total quantity
                                </dt>
                                <dd className="font-mono">
                                    {qty(entry.total_quantity)}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Total value</dt>
                                <dd className="font-mono">
                                    {money(entry.total_value)}
                                </dd>
                            </div>
                        </dl>
                        {entry.notes && (
                            <p className="mt-3 border-t border-slate-100 pt-3 text-sm break-words text-slate-700">
                                {entry.notes}
                            </p>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Items ({items.length})</CardTitle>
                    <CardDescription>
                        Stock {confirmed || cancelled ? 'deducted' : 'to be deducted'} on
                        confirm.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                    <th className="py-2 pr-3 font-medium">
                                        Product
                                    </th>
                                    <th className="py-2 pr-3 font-medium">
                                        Batch
                                    </th>
                                    <th className="py-2 pr-3 font-medium">
                                        Expiry
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Qty
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Unit Cost
                                    </th>
                                    <th className="py-2 text-right font-medium">
                                        Total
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
                                                {item.product?.name ??
                                                    `#${item.product_id}`}
                                            </span>
                                            {item.product?.code && (
                                                <code className="block text-xs text-slate-400">
                                                    {item.product.code}
                                                    {item.product.sku
                                                        ? ` · ${item.product.sku}`
                                                        : ''}
                                                </code>
                                            )}
                                        </td>
                                        <td className="py-2 pr-3 font-mono text-xs">
                                            {item.batch?.batch_no ??
                                                item.batch_number ??
                                                '—'}
                                        </td>
                                        <td className="py-2 pr-3 whitespace-nowrap">
                                            {formatDate(
                                                item.batch?.expiry_date ??
                                                    item.expiry_date,
                                            )}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {qty(item.quantity)}
                                            {item.unit?.short_code
                                                ? ` ${item.unit.short_code}`
                                                : ''}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {money(item.unit_cost)}
                                        </td>
                                        <td className="py-2 text-right font-mono font-medium">
                                            {money(item.line_total)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>

            <Card className="print:hidden">
                <CardHeader>
                    <CardTitle>Audit</CardTitle>
                    <CardDescription>
                        Who did what and when.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <InfoItem
                        label="Created By"
                        value={entry.creator?.name}
                    />
                    <InfoItem
                        label="Created At"
                        value={formatDateTime(entry.created_at)}
                    />
                    <InfoItem
                        label="Confirmed By"
                        value={entry.confirmer?.name}
                    />
                    <InfoItem
                        label="Confirmed At"
                        value={formatDateTime(entry.confirmed_at)}
                    />
                    <InfoItem
                        label="Cancelled By"
                        value={entry.cancelledBy?.name}
                    />
                    <InfoItem
                        label="Cancelled At"
                        value={formatDateTime(entry.cancelled_at)}
                    />
                </CardContent>
            </Card>

            <div className="flex items-center gap-2 print:hidden">
                <StatusDot
                    dotClassName={
                        confirmed
                            ? 'bg-emerald-500'
                            : cancelled
                              ? 'bg-slate-400'
                              : 'bg-amber-500'
                    }
                    textClassName={
                        confirmed
                            ? 'text-emerald-700'
                            : cancelled
                              ? 'text-slate-600'
                              : 'text-amber-700'
                    }
                >
                    {confirmed
                        ? 'Confirmed — stock deducted'
                        : cancelled
                          ? 'Cancelled with reversal'
                          : 'Draft — not yet deducted'}
                </StatusDot>
            </div>

            <div className="hidden print:block text-sm text-slate-600">
                <p>Prepared by: {entry.creator?.name ?? '—'}</p>
                <p>Confirmed by: {entry.confirmer?.name ?? '—'}</p>
                {entry.notes && <p>Notes: {entry.notes}</p>}
            </div>

            <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Confirm this stock out?</DialogTitle>
                        <DialogDescription>
                            {entryNo(entry)} will deduct {qty(entry.total_quantity)}{' '}
                            unit(s) from {entry.warehouse?.name ?? 'the warehouse'}.
                            Once confirmed, inventory will be reduced.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowConfirmDialog(false)}
                            disabled={busy}
                        >
                            Keep Draft
                        </Button>
                        <Button onClick={confirmStockOut} disabled={busy}>
                            {busy ? 'Confirming...' : 'Confirm Stock Out'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            Cancel {confirmed ? 'confirmed' : 'draft'} stock out?
                        </DialogTitle>
                        <DialogDescription>
                            {confirmed
                                ? `${entryNo(entry)} will be reversed with IN movements and stock restored. History is preserved.`
                                : `${entryNo(entry)} will be marked cancelled without touching stock.`}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="cancel-reason">
                            Reason (optional)
                        </Label>
                        <Input
                            id="cancel-reason"
                            value={cancelReason}
                            onChange={(event) =>
                                setCancelReason(event.target.value)
                            }
                            placeholder="e.g. entered by mistake"
                            maxLength={2000}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowCancelDialog(false)}
                            disabled={busy}
                        >
                            Keep Entry
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={confirmCancel}
                            disabled={busy}
                        >
                            {busy ? 'Cancelling...' : 'Cancel Stock Out'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete draft stock out?</DialogTitle>
                        <DialogDescription>
                            {entryNo(entry)} and its {items.length} line(s) will
                            be removed. Confirmed entries cannot be deleted —
                            cancel them instead.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowDeleteDialog(false)}
                            disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={confirmDelete}
                            disabled={busy}
                        >
                            {busy ? 'Deleting...' : 'Delete Draft'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Out', href: '/inventory/stock-out' },
        { title: 'Entry Detail', href: '#' },
    ] satisfies BreadcrumbItem[],
};
