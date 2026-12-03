import { router } from '@inertiajs/react';
import { Check, FileText, Trash2, Wallet, X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    PAYMENT_METHOD_LABELS,
    type Purchase,
    type PurchasePaymentDetails,
} from '@/types/purchase';

function formatMoney(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export function PurchasePaymentsDialog({
    open,
    purchase,
    canPay,
    onOpenChange,
}: {
    open: boolean;
    purchase: Purchase | null;
    canPay: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="[&>button:last-child]:text-primary-foreground overflow-hidden p-0 sm:max-w-5xl">
                <div className="bg-primary text-primary-foreground flex items-center gap-4 px-6 py-5 pr-14">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                        <Wallet className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <DialogTitle className="text-lg font-semibold">
                            Payments
                        </DialogTitle>
                        {purchase && (
                            <DialogDescription className="text-primary-foreground/80 mt-0.5 truncate text-sm">
                                {purchase.supplier?.name ?? 'Supplier'} ·{' '}
                                {purchase.purchase_no}
                            </DialogDescription>
                        )}
                    </div>
                    {purchase && (
                        <div className="flex shrink-0 items-center gap-3">
                            <Button
                                asChild
                                size="sm"
                                className="h-9 border border-emerald-300/50 bg-emerald-500 text-white shadow-sm hover:bg-emerald-400 hover:text-emerald-950"
                            >
                                <a
                                    href={`/purchases/${purchase.id}/payments/receipt?print=1`}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Download payment receipt as PDF"
                                >
                                    <FileText className="size-4" /> Receipt
                                </a>
                            </Button>
                            <PaymentStatusBadge purchase={purchase} />
                        </div>
                    )}
                </div>
                <div className="grid gap-4 p-6">
                    {purchase && (
                        <PaymentDetails
                            key={purchase.id}
                            purchaseId={purchase.id}
                            canPay={canPay}
                        />
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Close
                        </Button>
                    </DialogFooter>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function PaymentStatusBadge({ purchase }: { purchase: Purchase }) {
    const paid = Number(purchase.paid_amount ?? 0);
    const due = Number(purchase.due_amount ?? 0);

    let label = 'Partial';
    let dotClassName = 'bg-amber-300';
    if (paid <= 0) {
        label = 'Unpaid';
        dotClassName = 'bg-red-300';
    } else if (due <= 0) {
        label = 'Paid';
        dotClassName = 'bg-emerald-300';
    }

    return (
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <span className={`size-2 rounded-full ${dotClassName}`} />
            {label}
        </span>
    );
}

function PaymentDetails({
    purchaseId,
    canPay,
}: {
    purchaseId: number;
    canPay: boolean;
}) {
    const [details, setDetails] = useState<PurchasePaymentDetails | null>(null);
    const [failed, setFailed] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [confirmingId, setConfirmingId] = useState<number | null>(null);
    const [reversingId, setReversingId] = useState<number | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        fetch(`/purchases/${purchaseId}/payments`, {
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
            signal: controller.signal,
        })
            .then((response) => {
                if (!response.ok) throw new Error('Payments request failed.');

                return response.json() as Promise<PurchasePaymentDetails>;
            })
            .then(setDetails)
            .catch(() => {
                if (!controller.signal.aborted) setFailed(true);
            });

        return () => controller.abort();
    }, [purchaseId, refreshKey]);

    function reversePayment(paymentId: number) {
        setReversingId(paymentId);

        router.patch(
            `/purchases/${purchaseId}/payments/${paymentId}/reverse`,
            {},
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setConfirmingId(null);
                    setRefreshKey((key) => key + 1);
                },
                onFinish: () => setReversingId(null),
            },
        );
    }

    if (failed) {
        return (
            <p className="py-10 text-center text-sm text-red-600">
                Payments could not be loaded. Please try again.
            </p>
        );
    }

    if (details === null) {
        return (
            <p className="py-10 text-center text-sm text-slate-500">
                Loading payments…
            </p>
        );
    }

    const { purchase, supplier, payments } = details;

    return (
        <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
                <InfoCard title="Supplier Details">
                    <p className="font-semibold text-slate-900">
                        {supplier.name}
                    </p>
                    {supplier.phone && <p>Mobile: {supplier.phone}</p>}
                    {supplier.email && <p>Email: {supplier.email}</p>}
                </InfoCard>
                <InfoCard title="Purchase Details">
                    <InfoRow label="Invoice No" value={purchase.purchase_no} />
                    <InfoRow label="Date" value={purchase.purchase_date} />
                    <InfoRow
                        label="Grand Total"
                        value={formatMoney(purchase.total)}
                    />
                </InfoCard>
                <InfoCard title="Payment Summary">
                    <InfoRow
                        label="Paid Payment"
                        value={formatMoney(purchase.paid_amount)}
                        valueClassName="text-emerald-700"
                    />
                    <InfoRow
                        label="Due Amount"
                        value={formatMoney(purchase.due_amount)}
                        valueClassName="text-red-600"
                    />
                </InfoCard>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs">
                    <thead className="bg-primary/10 text-primary text-left text-xs font-semibold tracking-wide uppercase">
                        <tr>
                            <th className="w-12 px-4 py-2.5">#</th>
                            <th className="px-4 py-2.5">Payment Date</th>
                            <th className="px-4 py-2.5">Payment Type</th>
                            <th className="px-4 py-2.5">Payment Note</th>
                            <th className="px-4 py-2.5">Created By</th>
                            <th className="px-4 py-2.5 text-right">Payment</th>
                            {canPay && (
                                <th className="px-4 py-2.5 text-right">
                                    Action
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {payments.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={canPay ? 7 : 6}
                                    className="px-4 py-6 text-center text-slate-500"
                                >
                                    No payments recorded yet.
                                </td>
                            </tr>
                        ) : (
                            payments.map((payment, index) => (
                                <tr key={payment.id}>
                                    <td className="px-4 py-2.5 text-slate-500">
                                        {index + 1}
                                    </td>
                                    <td className="px-4 py-2.5 text-slate-700">
                                        {payment.paid_at}
                                    </td>
                                    <td className="px-4 py-2.5 text-slate-700">
                                        {payment.method
                                            ? (PAYMENT_METHOD_LABELS[
                                                  payment.method
                                              ] ?? payment.method)
                                            : '—'}
                                    </td>
                                    <td className="px-4 py-2.5 text-slate-700">
                                        {payment.note ?? '—'}
                                    </td>
                                    <td className="px-4 py-2.5 text-slate-700">
                                        {payment.created_by ?? '—'}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                                        {formatMoney(payment.amount)}
                                    </td>
                                    {canPay && (
                                        <td className="px-4 py-2 text-right">
                                            {confirmingId === payment.id ? (
                                                <div className="flex justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="destructive"
                                                        className="size-7"
                                                        title="Confirm delete"
                                                        aria-label="Confirm delete"
                                                        disabled={
                                                            reversingId !== null
                                                        }
                                                        onClick={() =>
                                                            reversePayment(
                                                                payment.id,
                                                            )
                                                        }
                                                    >
                                                        <Check className="size-3.5" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="outline"
                                                        className="size-7"
                                                        title="Cancel"
                                                        aria-label="Cancel delete"
                                                        disabled={
                                                            reversingId !== null
                                                        }
                                                        onClick={() =>
                                                            setConfirmingId(
                                                                null,
                                                            )
                                                        }
                                                    >
                                                        <X className="size-3.5" />
                                                    </Button>
                                                </div>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="size-7 text-red-600 hover:bg-red-50 hover:text-red-700"
                                                    title="Delete payment"
                                                    aria-label={`Delete payment ${index + 1}`}
                                                    onClick={() =>
                                                        setConfirmingId(
                                                            payment.id,
                                                        )
                                                    }
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </Button>
                                            )}
                                        </td>
                                    )}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="grid content-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-600">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {title}
            </p>
            {children}
        </div>
    );
}

function InfoRow({
    label,
    value,
    valueClassName,
}: {
    label: string;
    value: string;
    valueClassName?: string;
}) {
    return (
        <p className="flex justify-between gap-3">
            <span>{label}</span>
            <span
                className={`font-semibold text-slate-900 ${valueClassName ?? ''}`}
            >
                {value}
            </span>
        </p>
    );
}
