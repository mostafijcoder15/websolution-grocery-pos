import { Link, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Ban,
    Printer,
    Receipt,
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
import type { SaleDetail, SalePaymentRow } from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

export default function Show({
    sale,
    sourceQuotation,
    payments,
    previousDue,
    can,
}: {
    sale: SaleDetail;
    sourceQuotation?: {
        id: number;
        quote_no: string;
        quote_date: string;
        total: string | number;
        status: string;
    } | null;
    payments: SalePaymentRow[];
    previousDue: string | null;
    can: { cancel: boolean; return: boolean; collectPayment: boolean };
}) {
    const [showCancel, setShowCancel] = useState(false);
    const [showPayment, setShowPayment] = useState(false);
    const [busy, setBusy] = useState(false);

    const cancelForm = useForm({ reason: '' });
    const paymentForm = useForm({
        amount: String(sale.due_amount ?? ''),
        payment_method: 'cash',
        note: '',
    });

    const confirmCancel = (): void => {
        setBusy(true);
        cancelForm.patch(`/sales/${sale.id}/cancel`, {
            preserveScroll: true,
            onSuccess: () => {
                setShowCancel(false);
                toast.success('Sale cancelled and reversed.');
            },
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Sale could not be cancelled.',
                ),
            onFinish: () => setBusy(false),
        });
    };

    const confirmPayment = (): void => {
        setBusy(true);
        paymentForm.post(`/sales/${sale.id}/payments`, {
            preserveScroll: true,
            onSuccess: () => {
                setShowPayment(false);
                toast.success('Due payment recorded.');
            },
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Payment could not be recorded.',
                ),
            onFinish: () => setBusy(false),
        });
    };

    const items = sale.items ?? [];
    const returns = sale.returns ?? [];

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Receipt className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Sales · Invoice
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {sale.sale_no}
                            </h1>
                            <StatusDot
                                dotClassName="bg-emerald-500"
                                textClassName="text-emerald-700"
                            >
                                {sale.status}
                            </StatusDot>
                            <StatusDot
                                dotClassName="bg-sky-500"
                                textClassName="text-sky-700"
                            >
                                {sale.payment_status}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {String(sale.sale_date).slice(0, 10)} ·{' '}
                            {sale.channel} · {sale.branch?.name}
                            {sourceQuotation && (
                                <>
                                    {' '}
                                    · Source:{' '}
                                    <Link
                                        href={`/quotations/${sourceQuotation.id}`}
                                        className="font-mono hover:text-[#1e3a5f]"
                                    >
                                        {sourceQuotation.quote_no}
                                    </Link>
                                </>
                            )}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/sales">
                            <ArrowLeft className="size-4" />
                            Back
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href={`/pos/receipt/${sale.id}`}>
                            <Printer className="size-4" />
                            Receipt
                        </Link>
                    </Button>
                    {can.collectPayment && (
                        <Button
                            size="sm"
                            className="h-9"
                            onClick={() => setShowPayment(true)}
                        >
                            <Wallet className="size-4" />
                            Collect Due
                        </Button>
                    )}
                    {can.return && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href={`/sales/${sale.id}/returns/create`}>
                                <Undo2 className="size-4" />
                                Return Items
                            </Link>
                        </Button>
                    )}
                    {can.cancel && (
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-9"
                            onClick={() => setShowCancel(true)}
                        >
                            <Ban className="size-4" />
                            Cancel Sale
                        </Button>
                    )}
                </div>
            </header>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Sale Information</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-3">
                            <InfoItem
                                label="Invoice"
                                value={sale.sale_no}
                                mono
                            />
                            <InfoItem
                                label="Date"
                                value={String(sale.sale_date).slice(0, 10)}
                            />
                            <InfoItem label="Source" value={sale.channel} />
                            <InfoItem
                                label="Company"
                                value={sale.company?.name}
                            />
                            <InfoItem
                                label="Branch"
                                value={sale.branch?.name}
                            />
                            <InfoItem
                                label="Warehouse"
                                value={sale.warehouse?.name}
                            />
                            <InfoItem
                                label="Cashier"
                                value={sale.cashier?.name}
                            />
                            <InfoItem
                                label="Created By"
                                value={
                                    (sale as { creator?: { name?: string } })
                                        .creator?.name
                                }
                            />
                            <InfoItem label="Note" value={sale.note} />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Items</CardTitle>
                            <CardDescription>
                                {items.length} line
                                {items.length === 1 ? '' : 's'} · server-priced
                                at checkout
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
                                                Variant / Batch
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Qty
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Unit Price
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Discount
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Tax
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
                                                    <code className="block text-xs text-slate-400">
                                                        {item.product?.sku ??
                                                            item.product
                                                                ?.code ??
                                                            ''}
                                                        {item.unit?.short_code
                                                            ? ` · ${item.unit.short_code}`
                                                            : ''}
                                                    </code>
                                                    {Number(
                                                        item.returned_quantity ??
                                                            0,
                                                    ) > 0 && (
                                                        <span className="mt-0.5 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
                                                            Returned{' '}
                                                            {money(
                                                                item.returned_quantity,
                                                            )}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-2 pr-3 text-xs text-slate-500">
                                                    {item.variant?.name ?? '—'}
                                                    <span className="block font-mono">
                                                        {item.batch?.batch_no ??
                                                            ''}
                                                        {item.batch?.expiry_date
                                                            ? ` · exp ${String(item.batch.expiry_date).slice(0, 10)}`
                                                            : ''}
                                                    </span>
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.quantity)}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.unit_price)}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.discount)}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(item.tax_amount)}
                                                </td>
                                                <td className="py-2 text-right font-mono font-semibold">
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
                            <CardTitle>Payment History</CardTitle>
                            <CardDescription>
                                Checkout payments, due collections and refunds.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {payments.length === 0 ? (
                                <p className="py-4 text-center text-sm text-slate-500">
                                    No payments recorded.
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
                                            {payments.map((payment) => (
                                                <tr
                                                    key={payment.id}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2 pr-3 text-xs">
                                                        {String(payment.paid_at)
                                                            .slice(0, 16)
                                                            .replace('T', ' ')}
                                                    </td>
                                                    <td className="py-2 pr-3 font-mono text-xs">
                                                        {payment.reference_no ??
                                                            `#${payment.id}`}
                                                    </td>
                                                    <td className="py-2 pr-3">
                                                        {payment.direction ===
                                                        'out'
                                                            ? '↩ '
                                                            : ''}
                                                        {payment.payment_method}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {payment.direction ===
                                                        'out'
                                                            ? '−'
                                                            : ''}
                                                        {money(payment.amount)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-xs">
                                                        {payment.paid_by
                                                            ?.name ?? '—'}
                                                    </td>
                                                    <td className="py-2 text-xs">
                                                        {payment.status}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {returns.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Returns</CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-2">
                                {returns.map((entry) => (
                                    <Link
                                        key={entry.id}
                                        href={`/sales-returns/${entry.id}`}
                                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm hover:border-[#1e3a5f]/30"
                                    >
                                        <span className="font-mono font-medium">
                                            {entry.return_no}
                                            <span className="ml-2 text-xs text-slate-400">
                                                {entry.status}
                                            </span>
                                        </span>
                                        <span className="font-mono">
                                            {money(entry.refund_amount)}
                                        </span>
                                    </Link>
                                ))}
                            </CardContent>
                        </Card>
                    )}
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Customer</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Name"
                                value={sale.customer?.name ?? 'Walk-in'}
                            />
                            <InfoItem
                                label="Phone"
                                value={sale.customer?.phone}
                                mono
                            />
                            <InfoItem
                                label="Address"
                                value={sale.customer?.address}
                            />
                            <InfoItem
                                label="Previous Due"
                                value={
                                    previousDue !== null
                                        ? money(previousDue)
                                        : '—'
                                }
                                mono
                            />
                            <InfoItem
                                label="This Sale Due"
                                value={money(sale.due_amount)}
                                mono
                            />
                            <InfoItem
                                label="Balance Now"
                                value={
                                    sale.customer
                                        ? money(sale.customer.current_balance)
                                        : '—'
                                }
                                mono
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Summary</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-2 text-sm">
                            <SummaryRow
                                label="Subtotal"
                                value={money(sale.subtotal)}
                            />
                            <SummaryRow
                                label="Discount"
                                value={`−${money(sale.total_discount)}`}
                            />
                            <SummaryRow
                                label="Tax"
                                value={money(sale.total_tax)}
                            />
                            <SummaryRow
                                label="Grand Total"
                                value={money(sale.total)}
                                bold
                            />
                            <SummaryRow
                                label="Paid"
                                value={money(sale.paid_amount)}
                            />
                            <SummaryRow
                                label="Due"
                                value={money(sale.due_amount)}
                                bold
                            />
                            <SummaryRow
                                label="Change"
                                value={money(
                                    (
                                        sale as {
                                            change_amount?: string | number;
                                        }
                                    ).change_amount,
                                )}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showCancel} onOpenChange={setShowCancel}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Cancel this sale?</DialogTitle>
                                <DialogDescription>
                                    Stock will be restored, checkout payments
                                    voided with a refund entry, and the customer
                                    due reversed. The record stays for audit.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <Input
                        value={cancelForm.data.reason}
                        onChange={(event) =>
                            cancelForm.setData('reason', event.target.value)
                        }
                        placeholder="Cancellation reason (required)"
                    />
                    {cancelForm.errors.reason && (
                        <p className="text-xs text-red-600">
                            {cancelForm.errors.reason}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowCancel(false)}
                        >
                            Keep Sale
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={busy || !cancelForm.data.reason.trim()}
                            onClick={confirmCancel}
                        >
                            {busy ? 'Reversing...' : 'Cancel Sale'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showPayment} onOpenChange={setShowPayment}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Collect due payment</DialogTitle>
                        <DialogDescription>
                            Outstanding due: {money(sale.due_amount)}. The
                            payment is FIFO-allocated by Customer Payments.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Amount</span>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={paymentForm.data.amount}
                                onChange={(event) =>
                                    paymentForm.setData(
                                        'amount',
                                        event.target.value,
                                    )
                                }
                            />
                        </label>
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Method</span>
                            <select
                                value={paymentForm.data.payment_method}
                                onChange={(event) =>
                                    paymentForm.setData(
                                        'payment_method',
                                        event.target.value,
                                    )
                                }
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="cash">Cash</option>
                                <option value="card">Card</option>
                                <option value="mobile">
                                    Mobile (bKash / Nagad)
                                </option>
                                <option value="bank">Bank</option>
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Note</span>
                            <Input
                                value={paymentForm.data.note}
                                onChange={(event) =>
                                    paymentForm.setData(
                                        'note',
                                        event.target.value,
                                    )
                                }
                                placeholder="Optional reference"
                            />
                        </label>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowPayment(false)}
                        >
                            Close
                        </Button>
                        <Button disabled={busy} onClick={confirmPayment}>
                            {busy ? 'Recording...' : 'Record Payment'}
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
        { title: 'Sales List', href: '/sales' },
        { title: 'Sale Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
