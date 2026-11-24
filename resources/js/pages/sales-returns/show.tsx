import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Download,
    Pencil,
    Printer,
    Undo2,
    Wallet,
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
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { ReturnRefundRow, SalesReturnDetail } from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

export default function Show({
    return: salesReturn,
    refunds,
    discount,
    credit,
    restockedQty,
    quarantinedQty,
    can,
}: {
    return: SalesReturnDetail;
    refunds: ReturnRefundRow[];
    discount: string;
    credit: string;
    restockedQty: string;
    quarantinedQty: string;
    can: {
        cancel: boolean;
        approve: boolean;
        refund: boolean;
        edit: boolean;
    };
}) {
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [showRefundDialog, setShowRefundDialog] = useState(false);
    const [reason, setReason] = useState('');
    const [refundAmount, setRefundAmount] = useState(credit);
    const [busy, setBusy] = useState(false);
    const items = salesReturn.items ?? [];

    const confirmCancel = (): void => {
        if (!reason.trim()) {
            toast.error('A cancellation reason is required.');
            return;
        }
        setBusy(true);
        router.patch(
            `/sales-returns/${salesReturn.id}/cancel`,
            { reason },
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

    const confirmApprove = (): void => {
        setBusy(true);
        router.post(
            `/sales-returns/${salesReturn.id}/approve`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Return could not be approved.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmRefund = (): void => {
        setBusy(true);
        router.post(
            `/sales-returns/${salesReturn.id}/refunds`,
            { amount: refundAmount },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowRefundDialog(false);
                    toast.success('Refund recorded.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Refund could not be recorded.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const statusDot =
        salesReturn.status === 'completed'
            ? { dot: 'bg-emerald-500', text: 'text-emerald-700' }
            : salesReturn.status === 'cancelled'
              ? { dot: 'bg-red-500', text: 'text-red-700' }
              : { dot: 'bg-amber-500', text: 'text-amber-700' };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Undo2 className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Sales · Sales Returns
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {salesReturn.return_no}
                            </h1>
                            <StatusDot
                                dotClassName={statusDot.dot}
                                textClassName={statusDot.text}
                            >
                                {salesReturn.status === 'draft'
                                    ? 'draft · pending approval'
                                    : salesReturn.status}
                            </StatusDot>
                            {salesReturn.is_full && (
                                <StatusDot
                                    dotClassName="bg-sky-500"
                                    textClassName="text-sky-700"
                                >
                                    full return
                                </StatusDot>
                            )}
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            Against{' '}
                            <Link
                                href={`/sales/${salesReturn.sale_id}`}
                                className="font-mono hover:text-[#1e3a5f]"
                            >
                                {salesReturn.sale?.sale_no ??
                                    `#${salesReturn.sale_id}`}
                            </Link>{' '}
                            · {salesReturn.customer?.name ?? 'Walk-in'}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/sales-returns">
                            <ArrowLeft className="size-4" />
                            Back
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href={`/sales-returns/${salesReturn.id}/receipt`}>
                            <Printer className="size-4" />
                            Return Slip
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <a
                            href={`/sales-returns/${salesReturn.id}/receipt?print=1`}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <Download className="size-4" />
                            Download PDF
                        </a>
                    </Button>
                    {can.edit && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link
                                href={`/sales-returns/${salesReturn.id}/edit`}
                            >
                                <Pencil className="size-4" />
                                Edit Draft
                            </Link>
                        </Button>
                    )}
                    {can.approve && (
                        <Button
                            size="sm"
                            className="h-9"
                            disabled={busy}
                            onClick={confirmApprove}
                        >
                            <CheckCircle2 className="size-4" />
                            Approve & Complete
                        </Button>
                    )}
                    {can.refund && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            onClick={() => {
                                setRefundAmount(credit);
                                setShowRefundDialog(true);
                            }}
                        >
                            <Wallet className="size-4" />
                            Record Refund
                        </Button>
                    )}
                    {can.cancel && (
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

            {salesReturn.status === 'draft' && (
                <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    This return is held for manager approval. No stock, refund
                    or ledger effects have been applied yet.
                </p>
            )}

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Return Information</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Return No"
                                value={salesReturn.return_no}
                                mono
                            />
                            <InfoItem
                                label="Status"
                                value={salesReturn.status}
                            />
                            <InfoItem
                                label="Invoice"
                                value={salesReturn.sale?.sale_no}
                                mono
                            />
                            <InfoItem
                                label="Customer"
                                value={salesReturn.customer?.name ?? 'Walk-in'}
                            />
                            <InfoItem
                                label="Branch"
                                value={
                                    (
                                        salesReturn as {
                                            branch?: { name?: string };
                                        }
                                    ).branch?.name
                                }
                            />
                            <InfoItem
                                label="Reason"
                                value={
                                    salesReturn.returnReason?.name ??
                                    salesReturn.reason
                                }
                            />
                            <InfoItem
                                label="Refund Method"
                                value={salesReturn.refund_method}
                            />
                            <InfoItem
                                label="Return Date"
                                value={String(salesReturn.return_date).slice(
                                    0,
                                    10,
                                )}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Returned Items</CardTitle>
                            <CardDescription>
                                {items.length} line
                                {items.length === 1 ? '' : 's'} · original sale
                                pricing preserved.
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
                                                Batch / Expiry
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Qty
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Unit Price
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Line Total
                                            </th>
                                            <th className="py-2 pr-3 font-medium">
                                                Condition
                                            </th>
                                            <th className="py-2 font-medium">
                                                Reason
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
                                                    <code className="block text-xs text-slate-400">
                                                        {item.product?.sku ??
                                                            item.product
                                                                ?.code ??
                                                            ''}
                                                        {item.saleItem?.variant
                                                            ?.name
                                                            ? ` · ${item.saleItem.variant.name}`
                                                            : ''}
                                                    </code>
                                                </td>
                                                <td className="py-2 pr-3 font-mono text-xs">
                                                    {item.saleItem?.batch
                                                        ?.batch_no ?? '—'}
                                                    {item.saleItem?.batch
                                                        ?.expiry_date && (
                                                        <span className="block text-slate-400">
                                                            exp{' '}
                                                            {String(
                                                                item.saleItem
                                                                    .batch
                                                                    .expiry_date,
                                                            ).slice(0, 10)}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.quantity)}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.unit_price)}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.line_total)}
                                                </td>
                                                <td className="py-2 pr-3">
                                                    <span
                                                        className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${
                                                            item.condition ===
                                                                'resalable' ||
                                                            !item.condition
                                                                ? 'bg-emerald-50 text-emerald-700'
                                                                : 'bg-amber-50 text-amber-700'
                                                        }`}
                                                    >
                                                        {item.condition ??
                                                            'resalable'}
                                                    </span>
                                                    {item.stock_action ===
                                                        'quarantine' && (
                                                        <span className="block text-[11px] text-slate-400">
                                                            quarantined
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-2 text-xs text-slate-500">
                                                    {item.reason ?? '—'}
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
                            <CardTitle>Refund History</CardTitle>
                            <CardDescription>
                                Every payout against this return.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {refunds.length === 0 ? (
                                <p className="py-4 text-center text-sm text-slate-500">
                                    No refund paid out yet.
                                </p>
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
                                                    Method
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Amount
                                                </th>
                                                <th className="py-2 pr-3 font-medium">
                                                    By
                                                </th>
                                                <th className="py-2 font-medium">
                                                    Status
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {refunds.map((refund) => (
                                                <tr
                                                    key={refund.id}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2 pr-3 text-xs">
                                                        {String(refund.paid_at)
                                                            .slice(0, 16)
                                                            .replace('T', ' ')}
                                                    </td>
                                                    <td className="py-2 pr-3 font-mono text-xs">
                                                        {refund.reference_no ??
                                                            `#${refund.id}`}
                                                    </td>
                                                    <td className="py-2 pr-3">
                                                        {refund.payment_method}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(refund.amount)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-xs">
                                                        {refund.paid_by?.name ??
                                                            '—'}
                                                    </td>
                                                    <td className="py-2 text-xs">
                                                        {refund.status}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Financial Summary</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-2 text-sm">
                            <SummaryRow
                                label="Subtotal"
                                value={money(salesReturn.subtotal)}
                            />
                            <SummaryRow
                                label="Discount"
                                value={`−${money(discount)}`}
                            />
                            <SummaryRow
                                label="Tax"
                                value={money(salesReturn.tax)}
                            />
                            <SummaryRow
                                label="Return Total"
                                value={money(salesReturn.total)}
                                bold
                            />
                            {Number(salesReturn.restocking_fee ?? 0) > 0 && (
                                <SummaryRow
                                    label={`Restocking Fee (${salesReturn.restocking_fee_rate ?? 0}%)`}
                                    value={`−${money(salesReturn.restocking_fee)}`}
                                />
                            )}
                            <SummaryRow
                                label="Due Reduced"
                                value={money(salesReturn.due_reduction)}
                            />
                            <SummaryRow
                                label="Refunded"
                                value={money(salesReturn.refunded_amount)}
                            />
                            <SummaryRow
                                label="Remaining Credit"
                                value={money(credit)}
                                bold
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Inventory Summary</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-2 text-sm">
                            <SummaryRow
                                label="Stock Restored"
                                value={money(restockedQty)}
                            />
                            <SummaryRow
                                label="Quarantined"
                                value={money(quarantinedQty)}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Record</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Created By"
                                value={salesReturn.creator?.name}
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
                                    {salesReturn.status === 'draft'
                                        ? 'The draft will be cancelled with no stock or money movement.'
                                        : 'Stock will be deducted again, the refund voided, and the invoice due restored.'}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <Input
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        placeholder="Cancellation reason (required)"
                    />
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
                            disabled={busy || !reason.trim()}
                            onClick={confirmCancel}
                        >
                            {busy ? 'Reversing...' : 'Cancel Return'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showRefundDialog} onOpenChange={setShowRefundDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Record refund</DialogTitle>
                        <DialogDescription>
                            Remaining credit on this return: {money(credit)}.
                        </DialogDescription>
                    </DialogHeader>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Amount</span>
                        <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={refundAmount}
                            onChange={(event) =>
                                setRefundAmount(event.target.value)
                            }
                        />
                    </label>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowRefundDialog(false)}
                        >
                            Close
                        </Button>
                        <Button disabled={busy} onClick={confirmRefund}>
                            {busy ? 'Recording...' : 'Record Refund'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function SummaryRow({
    label,
    value,
    bold,
}: {
    label: string;
    value: string;
    bold?: boolean;
}) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-slate-500">{label}</span>
            <span
                className={`font-mono ${bold ? 'font-bold text-slate-900' : ''}`}
            >
                {value}
            </span>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
        { title: 'Return Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
