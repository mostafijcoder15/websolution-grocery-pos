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
import type { StockAdjustment } from '@/types/stock-adjustment';
import {
    entryNo,
    isApplied,
    reasonTypeLabel,
    statusLabel,
} from '@/types/stock-adjustment';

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
    adjustment,
    canUpdate,
    canConfirm,
    canCancel,
    canDelete,
}: {
    adjustment: StockAdjustment;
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
    const items = adjustment.items ?? [];
    const applied = isApplied(adjustment.status);
    const cancelled = adjustment.status === 'cancelled';

    const confirmAdjustment = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/adjustments/${adjustment.id}/confirm`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowConfirmDialog(false);
                    toast.success('Adjustment confirmed.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Adjustment could not be confirmed.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmCancel = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/adjustments/${adjustment.id}/cancel`,
            { reason: cancelReason || null },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCancelDialog(false);
                    setCancelReason('');
                    toast.success('Adjustment cancelled.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Adjustment could not be cancelled.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        router.delete(`/inventory/adjustments/${adjustment.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Adjustment could not be deleted.',
                ),
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 print:max-w-none print:p-0">
            <div className="print:hidden">
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/adjustments">
                        <ArrowLeft className="size-4" /> Back to adjustments
                    </Link>
                </Button>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Adjustment
                        </p>
                        <h1 className="mt-1 font-mono text-2xl font-bold text-slate-900">
                            {entryNo(adjustment)}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            {reasonTypeLabel(adjustment.reference_type)} ·{' '}
                            {adjustment.warehouse?.name ?? '—'}
                        </p>
                    </div>
                    <span className="flex flex-wrap gap-2">
                        {canUpdate && (
                            <Button size="sm" variant="outline" asChild>
                                <Link
                                    href={`/inventory/adjustments/${adjustment.id}/edit`}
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
                                Adjustment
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
                    Stock Adjustment {entryNo(adjustment)}
                </h1>
                <p className="text-sm text-slate-600">
                    {adjustment.company?.name ?? ''} ·{' '}
                    {adjustment.branch?.name ?? ''} ·{' '}
                    {adjustment.warehouse?.name ?? ''} ·{' '}
                    {formatDate(adjustment.adjustment_date)} ·{' '}
                    {reasonTypeLabel(adjustment.reference_type)}
                    {adjustment.reference_number
                        ? ` · Ref ${adjustment.reference_number}`
                        : ''}
                </p>
            </div>

            {cancelled && (
                <p className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700 print:hidden">
                    This adjustment was cancelled
                    {adjustment.cancelledBy?.name
                        ? ` by ${adjustment.cancelledBy.name}`
                        : ''}
                    {adjustment.cancel_reason
                        ? ` — ${adjustment.cancel_reason}`
                        : ''}
                    . Reversing movements were recorded; history is preserved.
                </p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Adjustment</CardTitle>
                        <CardDescription>
                            Reason and reconciliation state.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Reason Type"
                            value={reasonTypeLabel(adjustment.reference_type)}
                        />
                        <InfoItem
                            label="Status"
                            value={statusLabel(adjustment.status)}
                        />
                        <InfoItem
                            label="Adjustment Date"
                            value={formatDate(adjustment.adjustment_date)}
                        />
                        <InfoItem
                            label="Warehouse"
                            value={adjustment.warehouse?.name}
                        />
                        <InfoItem
                            label="Branch"
                            value={adjustment.branch?.name}
                        />
                        <InfoItem
                            label="Reference"
                            value={adjustment.reference_number}
                            mono
                        />
                        <InfoItem
                            label="Created By"
                            value={adjustment.creator?.name}
                        />
                        <InfoItem
                            label="Confirmed By"
                            value={
                                adjustment.confirmer?.name ??
                                adjustment.approver?.name
                            }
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
                                    Increase quantity
                                </dt>
                                <dd className="font-mono text-emerald-700">
                                    +
                                    {qty(
                                        adjustment.total_increase_quantity,
                                    )}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">
                                    Decrease quantity
                                </dt>
                                <dd className="font-mono text-red-700">
                                    −
                                    {qty(
                                        adjustment.total_decrease_quantity,
                                    )}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Adjustment value</dt>
                                <dd className="font-mono">
                                    {money(
                                        adjustment.total_adjustment_value,
                                    )}
                                </dd>
                            </div>
                        </dl>
                        {(adjustment.reason || adjustment.notes) && (
                            <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm break-words text-slate-700">
                                {adjustment.reason && (
                                    <p>{adjustment.reason}</p>
                                )}
                                {adjustment.notes && (
                                    <p className="text-slate-500">
                                        {adjustment.notes}
                                    </p>
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Items ({items.length})</CardTitle>
                    <CardDescription>
                        System vs counted physical quantities.{' '}
                        {applied
                            ? 'Applied to stock on confirm.'
                            : 'Applied to stock on confirm.'}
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
                                    <th className="py-2 pr-3 text-right font-medium">
                                        System
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Physical
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Difference
                                    </th>
                                    <th className="py-2 pr-3 font-medium">
                                        Type
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Unit Cost
                                    </th>
                                    <th className="py-2 text-right font-medium">
                                        Value
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item) => {
                                    const diff = Number(item.quantity ?? 0);
                                    return (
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
                                                {item.batch?.batch_no ?? '—'}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {item.system_quantity !== null
                                                    ? qty(item.system_quantity)
                                                    : '—'}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {item.physical_quantity !==
                                                null
                                                    ? qty(
                                                          item.physical_quantity,
                                                      )
                                                    : '—'}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono font-semibold">
                                                <span
                                                    className={
                                                        diff > 0
                                                            ? 'text-emerald-700'
                                                            : diff < 0
                                                              ? 'text-red-700'
                                                              : ''
                                                    }
                                                >
                                                    {diff > 0 ? '+' : ''}
                                                    {qty(item.quantity)}
                                                </span>
                                            </td>
                                            <td className="py-2 pr-3">
                                                <span
                                                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                                        item.adjustment_type ===
                                                        'increase'
                                                            ? 'bg-emerald-50 text-emerald-700'
                                                            : 'bg-red-50 text-red-700'
                                                    }`}
                                                >
                                                    {item.adjustment_type ===
                                                    'increase'
                                                        ? 'Increase'
                                                        : 'Decrease'}
                                                </span>
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(item.unit_cost)}
                                            </td>
                                            <td className="py-2 text-right font-mono font-medium">
                                                {money(item.line_value)}
                                            </td>
                                        </tr>
                                    );
                                })}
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
                        value={adjustment.creator?.name}
                    />
                    <InfoItem
                        label="Created At"
                        value={formatDateTime(adjustment.created_at)}
                    />
                    <InfoItem
                        label="Confirmed By"
                        value={
                            adjustment.confirmer?.name ??
                            adjustment.approver?.name
                        }
                    />
                    <InfoItem
                        label="Confirmed At"
                        value={formatDateTime(adjustment.confirmed_at)}
                    />
                    <InfoItem
                        label="Cancelled By"
                        value={adjustment.cancelledBy?.name}
                    />
                    <InfoItem
                        label="Cancelled At"
                        value={formatDateTime(adjustment.cancelled_at)}
                    />
                </CardContent>
            </Card>

            <div className="flex items-center gap-2 print:hidden">
                <StatusDot
                    dotClassName={
                        applied
                            ? 'bg-emerald-500'
                            : cancelled
                              ? 'bg-slate-400'
                              : 'bg-amber-500'
                    }
                    textClassName={
                        applied
                            ? 'text-emerald-700'
                            : cancelled
                              ? 'text-slate-600'
                              : 'text-amber-700'
                    }
                >
                    {applied
                        ? 'Confirmed — inventory reconciled'
                        : cancelled
                          ? 'Cancelled with reversal'
                          : 'Draft — not yet applied'}
                </StatusDot>
            </div>

            <div className="hidden print:block text-sm text-slate-600">
                <p>Prepared by: {adjustment.creator?.name ?? '—'}</p>
                <p>
                    Confirmed by:{' '}
                    {adjustment.confirmer?.name ??
                        adjustment.approver?.name ??
                        '—'}
                </p>
                {adjustment.reason && <p>Reason: {adjustment.reason}</p>}
                {adjustment.notes && <p>Notes: {adjustment.notes}</p>}
            </div>

            <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Confirm this adjustment?</DialogTitle>
                        <DialogDescription>
                            {entryNo(adjustment)} will update inventory: +
                            {qty(adjustment.total_increase_quantity)} / −
                            {qty(adjustment.total_decrease_quantity)} in{' '}
                            {adjustment.warehouse?.name ?? 'the warehouse'}.
                            System quantities are re-checked at confirm time.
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
                        <Button onClick={confirmAdjustment} disabled={busy}>
                            {busy ? 'Confirming...' : 'Confirm Adjustment'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            Cancel {applied ? 'confirmed' : 'draft'} adjustment?
                        </DialogTitle>
                        <DialogDescription>
                            {applied
                                ? `${entryNo(adjustment)} will be reversed with mirror movements and stock restored. History is preserved.`
                                : `${entryNo(adjustment)} will be marked cancelled without touching stock.`}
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
                            placeholder="e.g. counted twice"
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
                            {busy ? 'Cancelling...' : 'Cancel Adjustment'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete draft adjustment?</DialogTitle>
                        <DialogDescription>
                            {entryNo(adjustment)} and its {items.length} line(s)
                            will be removed. Confirmed adjustments cannot be
                            deleted — cancel them instead.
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
        { title: 'Adjustments', href: '/inventory/adjustments' },
        { title: 'Adjustment Detail', href: '#' },
    ] satisfies BreadcrumbItem[],
};
