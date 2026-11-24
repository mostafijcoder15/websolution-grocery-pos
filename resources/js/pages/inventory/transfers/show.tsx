import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRightLeft,
    CheckCircle2,
    MoreHorizontal,
    Pencil,
    PencilLine,
    Printer,
    Truck,
    Undo2,
} from 'lucide-react';
import { useRef, useState } from 'react';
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
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { StockTransfer, TransferItem } from '@/types/stock-transfer';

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

function formatDateTime(value: string | null): string | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

function statusState(status: string): {
    dot: string;
    text: string;
    label: string;
} {
    if (status === 'received')
        return {
            dot: 'bg-emerald-500',
            text: 'text-emerald-700',
            label: 'Received',
        };
    if (status === 'partial')
        return {
            dot: 'bg-teal-500',
            text: 'text-teal-700',
            label: 'Partially Received',
        };
    if (status === 'in_transit')
        return {
            dot: 'bg-blue-500',
            text: 'text-blue-700',
            label: 'In Transit',
        };
    if (status === 'cancelled')
        return {
            dot: 'bg-slate-400',
            text: 'text-slate-600',
            label: 'Cancelled',
        };
    return { dot: 'bg-amber-500', text: 'text-amber-700', label: 'Draft' };
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function TimelineStep({
    done,
    current,
    title,
    detail,
}: {
    done: boolean;
    current: boolean;
    title: string;
    detail: string | null;
}) {
    return (
        <li className="flex gap-3">
            <span className="flex flex-col items-center">
                <span
                    className={`mt-0.5 flex size-5 items-center justify-center rounded-full text-[10px] font-bold ${
                        done
                            ? 'bg-emerald-500 text-white'
                            : current
                              ? 'bg-blue-500 text-white'
                              : 'bg-slate-200 text-slate-500'
                    }`}
                >
                    {done ? '✓' : '·'}
                </span>
                <span className="w-px flex-1 bg-slate-200" aria-hidden="true" />
            </span>
            <span className="pb-4">
                <span
                    className={`block text-sm font-medium ${done || current ? 'text-slate-900' : 'text-slate-400'}`}
                >
                    {title}
                </span>
                {detail && (
                    <span className="block text-xs text-slate-500">
                        {detail}
                    </span>
                )}
            </span>
        </li>
    );
}

export default function Show({
    transfer,
    canUpdate,
    canDelete,
    canDispatch,
    canReceive,
    canCancel,
}: {
    transfer: StockTransfer;
    canUpdate: boolean;
    canDelete: boolean;
    canDispatch: boolean;
    canReceive: boolean;
    canCancel: boolean;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [showDispatchDialog, setShowDispatchDialog] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [dialogError, setDialogError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    // Stable per page mount so retried dispatches carry the same key.
    const dispatchKey = useRef(
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    const state = statusState(transfer.status);
    const items = transfer.items ?? [];

    const remaining = (item: TransferItem): number =>
        Number(item.quantity) -
        Number(item.received_quantity ?? 0) -
        Number(item.damaged_quantity ?? 0);

    const runAction = (
        method: 'patch' | 'delete',
        url: string,
        payload: Record<string, string | null>,
        success: string,
        idempotencyKey?: string,
    ): void => {
        setBusy(true);
        setDialogError(null);
        const options = {
            preserveScroll: true,
            headers:
                idempotencyKey !== undefined
                    ? { 'X-Idempotency-Key': idempotencyKey }
                    : undefined,
            onSuccess: () => {
                setShowDeleteDialog(false);
                setShowCancelDialog(false);
                setShowDispatchDialog(false);
                setCancelReason('');
                setBusy(false);
                toast.success(success);
            },
            onError: (errors: Record<string, string>) => {
                setBusy(false);
                const message =
                    (Object.values(errors)[0] as string | undefined) ??
                    'Action could not be completed.';
                setDialogError(message);
                toast.error(message);
            },
        };
        if (method === 'patch') router.patch(url, payload, options);
        else router.delete(url, options);
    };

    const stageIndex: Record<string, number> = {
        draft: 0,
        in_transit: 1,
        partial: 2,
        received: 3,
        cancelled: -1,
    };
    const stage = stageIndex[transfer.status] ?? 0;

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6 print:max-w-none print:p-0">
            <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <ArrowRightLeft className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Transfers
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {transfer.transfer_no}
                            </h1>
                            <StatusDot
                                dotClassName={state.dot}
                                textClassName={state.text}
                            >
                                {state.label}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {transfer.from_warehouse?.name} →{' '}
                            {transfer.to_warehouse?.name} ·{' '}
                            {formatDate(String(transfer.transfer_date))}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/inventory/transfers">
                            <ArrowLeft className="size-4" /> Back
                        </Link>
                    </Button>
                    {canDispatch && (
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                                setDialogError(null);
                                setShowDispatchDialog(true);
                            }}
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Truck className="size-4" /> Dispatch
                        </Button>
                    )}
                    {canReceive && (
                        <Button
                            size="sm"
                            asChild
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <Link
                                href={`/inventory/transfers/${transfer.id}/receive`}
                            >
                                <CheckCircle2 className="size-4" /> Receive
                            </Link>
                        </Button>
                    )}
                    {canCancel && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            onClick={() => {
                                setDialogError(null);
                                setCancelReason('');
                                setShowCancelDialog(true);
                            }}
                        >
                            <Undo2 className="size-4" /> Cancel
                        </Button>
                    )}
                    {canUpdate && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link
                                href={`/inventory/transfers/${transfer.id}/edit`}
                            >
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
                    {canDelete && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${transfer.transfer_no}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onClick={() => {
                                        setDialogError(null);
                                        setShowDeleteDialog(true);
                                    }}
                                    className="text-red-600 focus:text-red-600"
                                >
                                    Delete draft
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <div className="hidden print:block">
                <h1 className="text-xl font-bold">
                    Stock Transfer {transfer.transfer_no}
                </h1>
                <p className="text-sm text-slate-600">
                    {transfer.company?.name ?? ''} ·{' '}
                    {transfer.from_warehouse?.name} →{' '}
                    {transfer.to_warehouse?.name} ·{' '}
                    {formatDate(String(transfer.transfer_date))}
                    {transfer.expected_receive_date
                        ? ` · Expected ${formatDate(transfer.expected_receive_date)}`
                        : ''}
                </p>
            </div>

            {transfer.status === 'cancelled' && (
                <p className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700 print:hidden">
                    This transfer was cancelled
                    {transfer.cancelledBy?.name
                        ? ` by ${transfer.cancelledBy.name}`
                        : ''}
                    {transfer.cancel_reason
                        ? ` — ${transfer.cancel_reason}`
                        : ''}
                    . Unreceived quantities were returned to source; history is
                    preserved.
                </p>
            )}

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Transfer Items</CardTitle>
                            <CardDescription>
                                {items.length} line
                                {items.length === 1 ? '' : 's'} with dispatched
                                / received / damaged progress.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {items.length === 0 ? (
                                <EmptyState
                                    icon={ArrowRightLeft}
                                    title="No items"
                                    description="This transfer has no line items."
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
                                                <th className="py-2 pr-3 font-medium">
                                                    Batch
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Dispatched
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Received
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Damaged
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Remaining
                                                </th>
                                                <th className="py-2 text-right font-medium">
                                                    Unit Cost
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
                                                                {item.product
                                                                    .sku
                                                                    ? ` · ${item.product.sku}`
                                                                    : ''}
                                                            </code>
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 font-mono text-xs">
                                                        {item.batch?.batch_no ??
                                                            '—'}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {String(item.quantity)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono text-emerald-700">
                                                        {String(
                                                            item.received_quantity ??
                                                                0,
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono text-red-700">
                                                        {String(
                                                            item.damaged_quantity ??
                                                                0,
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono font-medium">
                                                        {remaining(
                                                            item,
                                                        ).toLocaleString(
                                                            'en-US',
                                                            {
                                                                maximumFractionDigits: 3,
                                                            },
                                                        )}
                                                    </td>
                                                    <td className="py-2 text-right font-mono">
                                                        {money(item.unit_cost)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="print:hidden">
                        <CardHeader>
                            <CardTitle>Timeline</CardTitle>
                            <CardDescription>
                                One stage at a time — stock moves only on
                                dispatch and receive.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ol>
                                <TimelineStep
                                    done={
                                        stage > 0 ||
                                        transfer.status === 'received'
                                    }
                                    current={transfer.status === 'draft'}
                                    title="Created"
                                    detail={
                                        transfer.creator?.name
                                            ? `${transfer.creator.name} · ${formatDateTime(transfer.created_at) ?? ''}`
                                            : (formatDateTime(
                                                  transfer.created_at,
                                              ) ?? null)
                                    }
                                />
                                <TimelineStep
                                    done={
                                        stage > 1 ||
                                        transfer.status === 'received'
                                    }
                                    current={transfer.status === 'in_transit'}
                                    title="Dispatched"
                                    detail={
                                        transfer.dispatcher?.name
                                            ? `${transfer.dispatcher.name}${transfer.dispatched_at ? ` · ${formatDateTime(transfer.dispatched_at) ?? ''}` : ''}`
                                            : transfer.dispatched_at
                                              ? (formatDateTime(
                                                    transfer.dispatched_at,
                                                ) ?? null)
                                              : null
                                    }
                                />
                                <TimelineStep
                                    done={transfer.status === 'received'}
                                    current={transfer.status === 'partial'}
                                    title="Partially Received"
                                    detail={
                                        transfer.status === 'partial'
                                            ? 'Some lines still open'
                                            : null
                                    }
                                />
                                <TimelineStep
                                    done={transfer.status === 'received'}
                                    current={false}
                                    title="Received"
                                    detail={
                                        transfer.receivedBy?.name
                                            ? `${transfer.receivedBy.name}${transfer.received_date ? ` · ${formatDate(transfer.received_date)}` : ''}`
                                            : transfer.received_date
                                              ? formatDate(
                                                    transfer.received_date,
                                                )
                                              : null
                                    }
                                />
                                {transfer.status === 'cancelled' && (
                                    <TimelineStep
                                        done
                                        current={false}
                                        title="Cancelled"
                                        detail={
                                            transfer.cancelledBy?.name
                                                ? `${transfer.cancelledBy.name}${transfer.cancel_reason ? ` — ${transfer.cancel_reason}` : ''}`
                                                : (transfer.cancel_reason ??
                                                  null)
                                        }
                                    />
                                )}
                            </ol>
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Truck className="size-4 text-[#1e3a5f]" />
                                Route
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="From"
                                value={`${transfer.from_branch?.name ?? ''} · ${transfer.from_warehouse?.name ?? ''}`}
                            />
                            <InfoItem
                                label="To"
                                value={`${transfer.to_branch?.name ?? ''} · ${transfer.to_warehouse?.name ?? ''}`}
                            />
                            <InfoItem
                                label="Transfer Date"
                                value={formatDate(
                                    String(transfer.transfer_date),
                                )}
                            />
                            <InfoItem
                                label="Expected Receive"
                                value={formatDate(
                                    transfer.expected_receive_date,
                                )}
                            />
                            <InfoItem
                                label="Received Date"
                                value={formatDate(transfer.received_date)}
                            />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <PencilLine className="size-4 text-[#1e3a5f]" />
                                Record
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Created By"
                                value={transfer.creator?.name}
                            />
                            <InfoItem
                                label="Dispatched By"
                                value={transfer.dispatcher?.name}
                            />
                            <InfoItem
                                label="Received By"
                                value={
                                    transfer.receivedBy?.name ??
                                    transfer.received_by_user?.name
                                }
                            />
                            <InfoItem
                                label="Cancelled By"
                                value={transfer.cancelledBy?.name}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(transfer.created_at)}
                            />
                            <InfoItem label="Notes" value={transfer.note} />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <div className="hidden text-sm text-slate-600 print:block">
                <p>Prepared by: {transfer.creator?.name ?? '—'}</p>
                <p>Dispatched by: {transfer.dispatcher?.name ?? '—'}</p>
                <p>
                    Received by:{' '}
                    {transfer.receivedBy?.name ??
                        transfer.received_by_user?.name ??
                        '—'}
                </p>
                <div className="mt-6 flex gap-12">
                    <p>Signature (dispatch): ........................</p>
                    <p>Signature (receive): ........................</p>
                </div>
            </div>

            <Dialog
                open={showDispatchDialog}
                onOpenChange={setShowDispatchDialog}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Dispatch this transfer?</DialogTitle>
                        <DialogDescription>
                            Source stock is re-checked now and deducted on
                            dispatch. The destination receives nothing until you
                            record receiving.
                        </DialogDescription>
                    </DialogHeader>
                    {dialogError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {dialogError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowDispatchDialog(false)}
                            disabled={busy}
                        >
                            Keep Draft
                        </Button>
                        <Button
                            disabled={busy}
                            onClick={() =>
                                runAction(
                                    'patch',
                                    `/inventory/transfers/${transfer.id}/dispatch`,
                                    {},
                                    'Transfer dispatched.',
                                    dispatchKey.current,
                                )
                            }
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            {busy ? 'Dispatching...' : 'Dispatch'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={showCancelDialog}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setShowCancelDialog(false);
                        setDialogError(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Cancel Transfer?</DialogTitle>
                                <DialogDescription>
                                    Unreceived quantities return to the source
                                    warehouse. Already received stock stays at
                                    the destination.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="cancel-reason">Reason (optional)</Label>
                        <Input
                            id="cancel-reason"
                            value={cancelReason}
                            onChange={(event) =>
                                setCancelReason(event.target.value)
                            }
                            placeholder="e.g. duplicate request"
                            maxLength={2000}
                        />
                    </div>
                    {dialogError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {dialogError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowCancelDialog(false)}
                        >
                            Keep
                        </Button>
                        <Button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                                runAction(
                                    'patch',
                                    `/inventory/transfers/${transfer.id}/cancel`,
                                    { reason: cancelReason || null },
                                    'Transfer cancelled.',
                                )
                            }
                            className="bg-amber-600 text-white hover:bg-amber-700"
                        >
                            {busy ? 'Cancelling...' : 'Cancel Transfer'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={showDeleteDialog}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setShowDeleteDialog(false);
                        setDialogError(null);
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
                                <DialogTitle>Delete Draft?</DialogTitle>
                                <DialogDescription>
                                    Draft transfer “{transfer.transfer_no}” will
                                    be removed. This cannot be undone.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    {dialogError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {dialogError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                                setShowDeleteDialog(false);
                                setDialogError(null);
                            }}
                        >
                            Keep
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={() =>
                                runAction(
                                    'delete',
                                    `/inventory/transfers/${transfer.id}`,
                                    {},
                                    'Draft deleted.',
                                )
                            }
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
        { title: 'Transfers', href: '/inventory/transfers' },
        { title: 'Transfer Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
