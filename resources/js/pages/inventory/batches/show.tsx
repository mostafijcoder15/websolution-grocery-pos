import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    ClipboardCheck,
    History,
    MoreHorizontal,
    Package,
    Pencil,
    Power,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { Batch, BatchMovement } from '@/types/batch';
import type { BreadcrumbItem } from '@/types/navigation';

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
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
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

export default function Show({
    batch,
    movements,
    canUpdate,
    canQc,
    canStatus,
}: {
    batch: Batch;
    movements: BatchMovement[];
    canUpdate: boolean;
    canQc: boolean;
    canStatus: boolean;
}) {
    const [qc, setQc] = useState(batch.qc_status);
    const [status, setStatus] = useState(batch.status);
    const [showQc, setShowQc] = useState(false);
    const [showStatus, setShowStatus] = useState(false);
    const [busy, setBusy] = useState(false);

    const submitQc = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/batches/${batch.id}/qc`,
            { qc_status: qc },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowQc(false);
                    toast.success('Batch QC updated.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'QC could not be updated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const submitStatus = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/batches/${batch.id}/status`,
            { status },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowStatus(false);
                    toast.success('Batch status updated.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Status could not be updated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const failedQc = batch.qc_status === 'failed';
    const hasStock = Number(batch.remaining_qty ?? 0) > 0;

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Package className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Batches
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {batch.batch_no}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    batch.status === 'active'
                                        ? 'bg-emerald-500'
                                        : 'bg-amber-500'
                                }
                                textClassName={
                                    batch.status === 'active'
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                }
                            >
                                {batch.status.replace('_', ' ')}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {batch.product?.name ?? `#${batch.product_id}`} ·{' '}
                            {batch.warehouse?.name ?? '—'}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/inventory/batches">
                            <ArrowLeft className="size-4" />
                            Back to Batches
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            asChild
                        >
                            <Link href={`/inventory/batches/${batch.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Batch
                            </Link>
                        </Button>
                    )}
                    {(canQc || canStatus) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for batch ${batch.batch_no}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canQc && (
                                    <DropdownMenuItem
                                        onClick={() => setShowQc(true)}
                                    >
                                        <ClipboardCheck className="size-4" />
                                        Update QC
                                    </DropdownMenuItem>
                                )}
                                {canStatus && (
                                    <DropdownMenuItem
                                        onClick={() => setShowStatus(true)}
                                    >
                                        <Power className="size-4" />
                                        Change status
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            {failedQc && hasStock && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    This batch failed QC but still holds{' '}
                    {qty(batch.remaining_qty)} units. Write it off or adjust it
                    out of stock — quantities cannot be edited here.
                </p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Stock & Identity</CardTitle>
                        <CardDescription>
                            System quantities — managed by receiving, transfers
                            and adjustments.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Received Qty"
                            value={qty(batch.received_qty)}
                            mono
                        />
                        <InfoItem
                            label="Remaining Qty"
                            value={qty(batch.remaining_qty)}
                            mono
                        />
                        <InfoItem
                            label="Unit Cost"
                            value={Number(batch.unit_cost ?? 0).toLocaleString(
                                'en-US',
                                { maximumFractionDigits: 2 },
                            )}
                            mono
                        />
                        <InfoItem
                            label="Storage Location"
                            value={batch.storage_location}
                        />
                        <InfoItem label="Status" value={batch.status} />
                        <InfoItem label="QC Status" value={batch.qc_status} />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Traceability</CardTitle>
                        <CardDescription>
                            Product, warehouse, supplier and inspection trail.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Product"
                            value={
                                batch.product?.name ?? `#${batch.product_id}`
                            }
                        />
                        <InfoItem
                            label="Product Code"
                            value={batch.product?.code}
                            mono
                        />
                        <InfoItem
                            label="Warehouse"
                            value={batch.warehouse?.name}
                        />
                        <InfoItem
                            label="Branch"
                            value={batch.warehouse?.branch?.name}
                        />
                        <InfoItem
                            label="Supplier"
                            value={batch.supplier?.name}
                        />
                        <InfoItem
                            label="QC Checked By"
                            value={batch.qcCheckedBy?.name}
                        />
                        <InfoItem
                            label="Manufacturing"
                            value={formatDate(batch.manufacturing_date)}
                        />
                        <InfoItem
                            label="Expiry"
                            value={formatDate(batch.expiry_date)}
                        />
                        <InfoItem
                            label="Best Before"
                            value={formatDate(batch.best_before_date)}
                        />
                        <InfoItem
                            label="QC Checked At"
                            value={formatDateTime(batch.qc_checked_at)}
                        />
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Recent Movements</CardTitle>
                    <CardDescription>
                        Latest stock movements referencing this batch.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {movements.length === 0 ? (
                        <EmptyState
                            icon={History}
                            title="No movements yet"
                            description="Receiving, sales, transfers and adjustments will appear here."
                            className="py-6"
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                        <th className="py-2 pr-3 font-medium">
                                            Date
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Reference
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Type
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Qty
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Balance
                                        </th>
                                        <th className="py-2 font-medium">By</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {movements.map((movement) => (
                                        <tr
                                            key={movement.id}
                                            className="border-b border-slate-50 last:border-0"
                                        >
                                            <td className="py-2 pr-3 whitespace-nowrap">
                                                {formatDateTime(
                                                    movement.created_at,
                                                )}
                                            </td>
                                            <td className="py-2 pr-3">
                                                <span className="font-medium text-slate-900">
                                                    {movement.reference_no ??
                                                        movement.reference_type ??
                                                        '—'}
                                                </span>
                                                {movement.reason && (
                                                    <span className="block max-w-56 truncate text-xs text-slate-400">
                                                        {movement.reason}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2 pr-3">
                                                <StatusDot
                                                    dotClassName={
                                                        Number(
                                                            movement.quantity ??
                                                                0,
                                                        ) < 0
                                                            ? 'bg-red-500'
                                                            : 'bg-emerald-500'
                                                    }
                                                    textClassName="text-slate-700"
                                                >
                                                    {movement.movement_type ??
                                                        '—'}
                                                </StatusDot>
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {qty(movement.quantity)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {qty(movement.balance_after)}
                                            </td>
                                            <td className="py-2">
                                                {movement.creator?.name ?? '—'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={showQc} onOpenChange={setShowQc}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Update QC</DialogTitle>
                        <DialogDescription>
                            QC inspection result for batch {batch.batch_no}. The
                            inspector and timestamp are recorded.
                        </DialogDescription>
                    </DialogHeader>
                    <select
                        aria-label="QC status"
                        value={qc}
                        onChange={(event) => setQc(event.target.value)}
                        className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                    >
                        <option value="pending">Pending</option>
                        <option value="passed">Passed</option>
                        <option value="failed">Failed</option>
                    </select>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowQc(false)}
                            disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button onClick={submitQc} disabled={busy}>
                            {busy ? 'Saving...' : 'Save QC'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showStatus} onOpenChange={setShowStatus}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Change Status</DialogTitle>
                        <DialogDescription>
                            Exhausted is automatic when stock runs out and
                            written-off batches cannot be reopened.
                        </DialogDescription>
                    </DialogHeader>
                    <select
                        aria-label="Batch status"
                        value={status}
                        onChange={(event) => setStatus(event.target.value)}
                        className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                    >
                        <option value="active">Active</option>
                        <option value="expired">Expired</option>
                        <option value="written_off">Written off</option>
                    </select>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowStatus(false)}
                            disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button onClick={submitStatus} disabled={busy}>
                            {busy ? 'Saving...' : 'Save Status'}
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
        { title: 'Batches', href: '/inventory/batches' },
        { title: 'Batch Detail', href: '#' },
    ] satisfies BreadcrumbItem[],
};
