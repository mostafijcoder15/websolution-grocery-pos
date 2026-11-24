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
import type { StockIn } from '@/types/stock-in';
import { entryNo } from '@/types/stock-in';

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

function sourceLabel(source: string): string {
    if (source === 'opening') return 'Opening stock';
    if (source === 'gift') return 'Gift / free qty';
    if (source === 'production') return 'Production output';
    if (source === 'found') return 'Found goods';
    return 'Other';
}

export default function Show({
    entry,
    canUpdate,
    canPost,
    canCancel,
    canDelete,
}: {
    entry: StockIn;
    canUpdate: boolean;
    canPost: boolean;
    canCancel: boolean;
    canDelete: boolean;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [busy, setBusy] = useState(false);
    const items = entry.items ?? [];
    const posted = entry.status === 'posted';
    const cancelled = entry.status === 'cancelled';

    const confirmPost = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/stock-in/${entry.id}/post`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Stock in posted.'),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Entry could not be posted.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmCancel = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/stock-in/${entry.id}/cancel`,
            { reason: cancelReason || null },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCancelDialog(false);
                    setCancelReason('');
                    toast.success('Stock in cancelled.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Entry could not be cancelled.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        router.delete(`/inventory/stock-in/${entry.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Entry could not be deleted.',
                ),
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 print:max-w-none print:p-0">
            <div className="print:hidden">
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/stock-in">
                        <ArrowLeft className="size-4" /> Back to stock in
                    </Link>
                </Button>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Stock In
                        </p>
                        <h1 className="mt-1 font-mono text-2xl font-bold text-slate-900">
                            {entryNo(entry)}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            {sourceLabel(entry.source_type)} ·{' '}
                            {entry.warehouse?.name ?? '—'}
                        </p>
                    </div>
                    <span className="flex flex-wrap gap-2">
                        {canUpdate && (
                            <Button size="sm" variant="outline" asChild>
                                <Link
                                    href={`/inventory/stock-in/${entry.id}/edit`}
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
                        {canPost && (
                            <Button
                                size="sm"
                                onClick={confirmPost}
                                disabled={busy}
                            >
                                <CheckCircle2 className="size-3.5" /> Post Entry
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
                    Stock In {entryNo(entry)}
                </h1>
                <p className="text-sm text-slate-600">
                    {entry.company?.name ?? ''} · {entry.branch?.name ?? ''} ·{' '}
                    {entry.warehouse?.name ?? ''} ·{' '}
                    {formatDate(entry.entry_date)}
                </p>
            </div>

            {cancelled && (
                <p className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700 print:hidden">
                    This entry was cancelled
                    {entry.cancelledBy?.name
                        ? ` by ${entry.cancelledBy.name}`
                        : ''}
                    {entry.cancel_reason
                        ? ` — ${entry.cancel_reason}`
                        : ''}
                    . Reversing movements were recorded; history is preserved.
                </p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Entry</CardTitle>
                        <CardDescription>
                            Source and posting state.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem label="Source" value={sourceLabel(entry.source_type)} />
                        <InfoItem
                            label="Status"
                            value={
                                posted
                                    ? 'Posted'
                                    : cancelled
                                      ? 'Cancelled'
                                      : 'Draft'
                            }
                        />
                        <InfoItem
                            label="Entry Date"
                            value={formatDate(entry.entry_date)}
                        />
                        <InfoItem
                            label="Warehouse"
                            value={entry.warehouse?.name}
                        />
                        <InfoItem
                            label="Supplier"
                            value={entry.supplier?.name}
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
                            label="Posted By"
                            value={entry.poster?.name}
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Financial Summary</CardTitle>
                        <CardDescription>
                            Server-calculated totals.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl className="space-y-1 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Subtotal</dt>
                                <dd className="font-mono">
                                    {money(entry.subtotal)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Discount</dt>
                                <dd className="font-mono">
                                    {money(entry.discount_amount)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Tax</dt>
                                <dd className="font-mono">
                                    {money(entry.tax_amount)}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Grand total</dt>
                                <dd className="font-mono">
                                    {money(entry.grand_total)}
                                </dd>
                            </div>
                        </dl>
                        {entry.note && (
                            <p className="mt-3 border-t border-slate-100 pt-3 text-sm break-words text-slate-700">
                                {entry.note}
                            </p>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Items ({items.length})</CardTitle>
                    <CardDescription>
                        Batches {posted || cancelled ? 'created' : 'to be created'} on post.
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
                                        Free
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Cost
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Disc.
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Tax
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
                                                </code>
                                            )}
                                        </td>
                                        <td className="py-2 pr-3 font-mono text-xs">
                                            {item.batch?.batch_no ??
                                                item.batch_no}
                                        </td>
                                        <td className="py-2 pr-3 whitespace-nowrap">
                                            {formatDate(item.expiry_date)}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {qty(item.quantity)}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {qty(item.free_quantity)}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {money(item.unit_cost)}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {money(item.discount_amount)}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {money(item.tax_amount)}
                                            {item.tax_rate !== null && (
                                                <span className="block text-xs text-slate-400">
                                                    {Number(item.tax_rate)}%
                                                </span>
                                            )}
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

            <div className="flex items-center gap-2 print:hidden">
                <StatusDot
                    dotClassName={
                        posted
                            ? 'bg-emerald-500'
                            : cancelled
                              ? 'bg-slate-400'
                              : 'bg-amber-500'
                    }
                    textClassName={
                        posted
                            ? 'text-emerald-700'
                            : cancelled
                              ? 'text-slate-600'
                              : 'text-amber-700'
                    }
                >
                    {posted
                        ? 'Posted to stock'
                        : cancelled
                          ? 'Cancelled with reversal'
                          : 'Draft — not yet in stock'}
                </StatusDot>
            </div>

            <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Cancel posted entry?</DialogTitle>
                        <DialogDescription>
                            {entryNo(entry)} will be reversed with OUT
                            movements. This fails if any batch stock was
                            already consumed — adjust it out first.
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
                            placeholder="e.g. duplicate entry"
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
                            {busy ? 'Cancelling...' : 'Cancel Entry'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete draft entry?</DialogTitle>
                        <DialogDescription>
                            {entryNo(entry)} and its {items.length} line(s) will
                            be removed. Posted entries cannot be deleted —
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
        { title: 'Stock In', href: '/inventory/stock-in' },
        { title: 'Entry Detail', href: '#' },
    ] satisfies BreadcrumbItem[],
};
