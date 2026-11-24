import { Form, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    LoaderCircle,
    Printer,
    ReceiptText,
    Undo2,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Customer,
    CustomerLedgerEntry,
    CustomerPayment,
    CustomerSale,
} from '@/types/customer';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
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
    payment,
    customer,
    sales,
    ledger,
    canPay,
    canReverse,
}: {
    payment: CustomerPayment;
    customer: Customer;
    sales: CustomerSale[];
    ledger: CustomerLedgerEntry[];
    canPay: boolean;
    canReverse: boolean;
}) {
    const allocations = payment.allocations ?? [];
    const [showReverseDialog, setShowReverseDialog] = useState(false);
    const reversed = payment.status === 'cancelled';

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-700">
                        <ReceiptText className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Customers · Payments
                        </p>
                        <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                            Receipt #{payment.id}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            {customer.name} · {money(payment.amount)} via{' '}
                            <span className="capitalize">
                                {payment.payment_method ?? '—'}
                            </span>
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/customers/payments">
                            <ArrowLeft className="size-4" /> All Payments
                        </Link>
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-9"
                        onClick={() => window.print()}
                    >
                        <Printer className="size-4" /> Print
                    </Button>
                    {canPay && !reversed && (
                        <Button
                            size="sm"
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                            asChild
                        >
                            <Link
                                href={`/customers/${customer.id}/payments/create`}
                            >
                                <Wallet className="size-4" /> Collect Again
                            </Link>
                        </Button>
                    )}
                    {canReverse && !reversed && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9 text-red-600 hover:text-red-700"
                            onClick={() => setShowReverseDialog(true)}
                        >
                            <Undo2 className="size-4" /> Reverse
                        </Button>
                    )}
                    {reversed && (
                        <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                            Reversed
                        </span>
                    )}
                </div>
            </header>

            <div className="grid items-start gap-4 sm:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Payment</CardTitle>
                        <CardDescription>
                            {formatDateTime(
                                payment.paid_at ?? payment.created_at,
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <InfoItem
                            label="Amount"
                            value={money(payment.amount)}
                        />
                        <InfoItem
                            label="Method"
                            value={payment.payment_method ?? null}
                        />
                        <InfoItem label="Branch" value={payment.branch?.name} />
                        <InfoItem
                            label="Received By"
                            value={payment.paid_by?.name}
                        />
                        <InfoItem label="Note" value={payment.note} />
                        <InfoItem
                            label="Status"
                            value={
                                payment.status
                                    ? payment.status.charAt(0).toUpperCase() +
                                      payment.status.slice(1)
                                    : null
                            }
                        />
                        <InfoItem
                            label="Reference"
                            value={payment.reference_no}
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Customer</CardTitle>
                        <CardDescription>
                            Balance after this payment.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <InfoItem label="Name" value={customer.name} />
                        <InfoItem label="Phone" value={customer.phone} />
                        <InfoItem
                            label="Current Due"
                            value={money(customer.current_balance)}
                        />
                        <InfoItem label="Group" value={customer.group?.name} />
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Sale Allocation</CardTitle>
                    <CardDescription>
                        Oldest due sales are settled first. Unallocated
                        remainder adjusts the opening balance.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {allocations.length === 0 ? (
                        <p className="text-sm text-slate-500">
                            No open sales — applied against the customer
                            balance.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                        <th className="py-2 pr-3 font-medium">
                                            Invoice
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Allocated
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Sale Due Now
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {allocations.map((allocation) => {
                                        const sale = sales.find(
                                            (entry) =>
                                                entry.id ===
                                                allocation.allocatable_id,
                                        );
                                        return (
                                            <tr
                                                key={allocation.id}
                                                className="border-b border-slate-50 last:border-0"
                                            >
                                                <td className="py-2 pr-3 font-mono font-medium">
                                                    {sale?.sale_no ??
                                                        `#${allocation.allocatable_id}`}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono text-emerald-700">
                                                    {money(allocation.amount)}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {sale
                                                        ? money(sale.due_amount)
                                                        : '—'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {ledger.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>Ledger Entry</CardTitle>
                        <CardDescription>
                            Append-only balance chain for audit.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ul className="grid gap-2">
                            {ledger.map((entry) => (
                                <li
                                    key={entry.id}
                                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm"
                                >
                                    <div>
                                        <p className="font-medium text-slate-900 capitalize">
                                            {entry.type}
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            {entry.note ?? '—'}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-mono">
                                            {money(entry.amount)}
                                        </p>
                                        <p className="font-mono text-xs text-slate-500">
                                            {money(entry.balance_before)} →{' '}
                                            {money(entry.balance_after)}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}

            <Dialog
                open={showReverseDialog}
                onOpenChange={setShowReverseDialog}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Reverse this payment?</DialogTitle>
                        <DialogDescription>
                            {money(payment.amount)} will be added back to the
                            customer due, sale allocations restored, and a
                            reversing ledger entry posted. The receipt stays for
                            audit.
                        </DialogDescription>
                    </DialogHeader>
                    <Form
                        action={`/customers/payments/${payment.id}/reverse`}
                        method="patch"
                        onSuccess={() => setShowReverseDialog(false)}
                        className="grid gap-3"
                    >
                        {({ processing, errors }) => (
                            <>
                                <div>
                                    <label
                                        htmlFor="reverse-reason"
                                        className="mb-1 block text-xs font-medium text-slate-600"
                                    >
                                        Reason (optional)
                                    </label>
                                    <Input
                                        id="reverse-reason"
                                        name="reason"
                                        maxLength={500}
                                        placeholder="e.g. Wrong amount entered"
                                        className="h-9"
                                    />
                                    {(errors.reason as string | undefined) && (
                                        <p className="mt-1 text-xs text-red-600">
                                            {errors.reason as string}
                                        </p>
                                    )}
                                </div>
                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() =>
                                            setShowReverseDialog(false)
                                        }
                                    >
                                        Keep
                                    </Button>
                                    <Button
                                        type="submit"
                                        variant="destructive"
                                        disabled={processing}
                                    >
                                        {processing && (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        )}
                                        Reverse Payment
                                    </Button>
                                </DialogFooter>
                            </>
                        )}
                    </Form>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers' },
        { title: 'Customer Payments', href: '/customers/payments' },
        { title: 'Receipt', href: '#' },
    ] satisfies BreadcrumbItem[],
};
