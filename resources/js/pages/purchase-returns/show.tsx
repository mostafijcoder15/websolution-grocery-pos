import { Link, router } from '@inertiajs/react';
import { AlertTriangle, ArrowLeft, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DownloadPdfButton } from '@/components/download-pdf-button';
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
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { PurchaseReturn } from '@/types/purchase';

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
    return: purchaseReturn,
    canCancel,
}: {
    return: PurchaseReturn;
    canCancel: boolean;
}) {
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [busy, setBusy] = useState(false);
    const items = purchaseReturn.items ?? [];

    const confirmCancel = (): void => {
        setBusy(true);
        router.patch(
            `/purchase-returns/${purchaseReturn.id}/cancel`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCancelDialog(false);
                    toast.success('Return cancelled and reversed.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Return could not be cancelled.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Undo2 className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Purchases · Purchase Returns
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {purchaseReturn.return_no}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    purchaseReturn.status === 'completed'
                                        ? 'bg-emerald-500'
                                        : purchaseReturn.status === 'cancelled'
                                          ? 'bg-red-500'
                                          : 'bg-slate-400'
                                }
                                textClassName={
                                    purchaseReturn.status === 'completed'
                                        ? 'text-emerald-700'
                                        : purchaseReturn.status === 'cancelled'
                                          ? 'text-red-700'
                                          : 'text-slate-500'
                                }
                            >
                                {purchaseReturn.status}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            Against{' '}
                            <Link
                                href={`/purchases/${purchaseReturn.purchase_id}`}
                                className="font-mono hover:text-[#1e3a5f]"
                            >
                                {purchaseReturn.purchase?.purchase_no ??
                                    `#${purchaseReturn.purchase_id}`}
                            </Link>{' '}
                            · {purchaseReturn.supplier?.name}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/purchase-returns">
                            <ArrowLeft className="size-4" />
                            Back to Returns
                        </Link>
                    </Button>
                    <DownloadPdfButton
                        href={`/purchase-returns/${purchaseReturn.id}/print?print=1`}
                        title="Download this purchase return as PDF"
                        className="h-9"
                    />
                    {canCancel && (
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-9"
                            onClick={() => setShowCancelDialog(true)}
                        >
                            Cancel Return
                        </Button>
                    )}
                </div>
            </header>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Undo2 className="size-4 text-[#1e3a5f]" />
                                Return Information
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Return No"
                                value={purchaseReturn.return_no}
                            />
                            <InfoItem
                                label="Status"
                                value={purchaseReturn.status}
                            />
                            <InfoItem
                                label="Purchase"
                                value={purchaseReturn.purchase?.purchase_no}
                            />
                            <InfoItem
                                label="Supplier"
                                value={purchaseReturn.supplier?.name}
                            />
                            <InfoItem
                                label="Branch"
                                value={purchaseReturn.branch?.name}
                            />
                            <InfoItem
                                label="Warehouse"
                                value={purchaseReturn.warehouse?.name}
                            />
                            <InfoItem
                                label="Return Date"
                                value={String(purchaseReturn.return_date).slice(
                                    0,
                                    10,
                                )}
                            />
                            <InfoItem
                                label="Reason"
                                value={purchaseReturn.reason}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Returned Items</CardTitle>
                            <CardDescription>
                                {items.length} line
                                {items.length === 1 ? '' : 's'} returned to the
                                supplier.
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
                                                Qty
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
                                                        '—'}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.quantity)}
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
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Return Totals</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Subtotal"
                                value={money(purchaseReturn.subtotal)}
                            />
                            <InfoItem
                                label="Tax"
                                value={money(purchaseReturn.tax)}
                            />
                            <InfoItem
                                label="Total"
                                value={money(purchaseReturn.total)}
                            />
                            <InfoItem
                                label="Cash Refund"
                                value={money(purchaseReturn.refund_amount)}
                            />
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Record</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Created By"
                                value={purchaseReturn.creator?.name}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(
                                    purchaseReturn.created_at,
                                )}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Cancel Return?</DialogTitle>
                                <DialogDescription>
                                    The return effects (totals, dues, ledger)
                                    will be reversed.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowCancelDialog(false)}
                        >
                            Keep Return
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmCancel}
                        >
                            {busy ? 'Reversing...' : 'Cancel Return'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Purchase Returns', href: '/purchase-returns' },
        { title: 'Return Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
