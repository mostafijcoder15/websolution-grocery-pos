import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PosCustomer, PosPayment } from '@/types/pos';
import { money } from '@/types/pos';

const METHOD_LABELS: Record<string, string> = {
    cash: 'CASH',
    card: 'CARD',
    mobile: 'MFS',
    bank: 'BANK',
    gift_card: 'GIFT',
    store_credit: 'CREDIT',
    other: 'OTHER',
};

const MFS_PROVIDERS = ['bKash', 'Nagad', 'Rocket', 'Upay'];

export default function PosPaymentModal({
    open,
    grandTotal,
    customer,
    canCreateDue,
    submitting,
    methods,
    onClose,
    onConfirm,
}: {
    open: boolean;
    grandTotal: number;
    customer: PosCustomer | null;
    canCreateDue: boolean;
    submitting: boolean;
    methods: string[];
    onClose: () => void;
    onConfirm: (payments: PosPayment[], tendered: string) => void;
}) {
    const [payments, setPayments] = useState<PosPayment[]>([
        { method: 'cash', amount: '' },
    ]);
    const [tendered, setTendered] = useState('');
    const [provider, setProvider] = useState('bKash');
    const [dirty, setDirty] = useState(false);

    // Initialize on open; refresh from the server quote only until the
    // cashier starts editing, so a late quote never wipes typed amounts.
    useEffect(() => {
        if (open) {
            setDirty(false);
            setPayments([
                { method: 'cash', amount: String(grandTotal.toFixed(2)) },
            ]);
            setTendered(String(grandTotal.toFixed(2)));
        }
    }, [open]);

    useEffect(() => {
        if (open && !dirty) {
            setPayments([
                { method: 'cash', amount: String(grandTotal.toFixed(2)) },
            ]);
            setTendered(String(grandTotal.toFixed(2)));
        }
    }, [open, grandTotal, dirty]);

    const paid = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const due = Math.max(0, grandTotal - paid);
    const change = Math.max(0, (Number(tendered) || paid) - grandTotal);
    const short = Math.max(0, grandTotal - paid);

    const setMethod = (i: number, method: PosPayment['method']) => {
        setDirty(true);
        setPayments((prev) =>
            prev.map((p, idx) =>
                idx === i
                    ? {
                          ...p,
                          method,
                          wallet_provider:
                              method === 'mobile' ? provider : undefined,
                      }
                    : p,
            ),
        );
    };

    const setAmount = (i: number, amount: string) => {
        setDirty(true);
        setPayments((prev) =>
            prev.map((p, idx) => (idx === i ? { ...p, amount } : p)),
        );
    };

    const valid =
        paid > 0 && (due === 0 || (customer !== null && canCreateDue));

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Payment — ৳{money(grandTotal)}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                    {payments.map((p, i) => (
                        <div
                            key={i}
                            className="rounded-lg border border-slate-200 p-2.5"
                        >
                            <div className="grid grid-cols-3 gap-1.5">
                                {methods.map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        onClick={() =>
                                            setMethod(
                                                i,
                                                m as PosPayment['method'],
                                            )
                                        }
                                        className={`h-10 rounded-md text-xs font-bold tracking-wide ${
                                            p.method === m
                                                ? 'bg-primary text-primary-foreground'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        {METHOD_LABELS[m] ?? m.toUpperCase()}
                                    </button>
                                ))}
                            </div>
                            <div className="mt-2 flex gap-2">
                                <div className="flex-1">
                                    <Label className="text-[11px]">
                                        Amount
                                    </Label>
                                    <Input
                                        value={p.amount}
                                        onChange={(e) =>
                                            setAmount(i, e.target.value)
                                        }
                                        inputMode="decimal"
                                        className="h-10 font-mono text-base font-bold"
                                        autoFocus={i === 0}
                                    />
                                </div>
                                {p.method === 'cash' && (
                                    <div className="flex-1">
                                        <Label className="text-[11px]">
                                            Received
                                        </Label>
                                        <Input
                                            value={tendered}
                                            onChange={(e) => {
                                                setDirty(true);
                                                setTendered(e.target.value);
                                            }}
                                            inputMode="decimal"
                                            className="h-10 font-mono text-base font-bold"
                                        />
                                    </div>
                                )}
                            </div>
                            {p.method === 'mobile' && (
                                <div className="mt-2 flex gap-1.5">
                                    {MFS_PROVIDERS.map((name) => (
                                        <button
                                            key={name}
                                            type="button"
                                            onClick={() => {
                                                setProvider(name);
                                                setPayments((prev) =>
                                                    prev.map((row, idx) =>
                                                        idx === i
                                                            ? {
                                                                  ...row,
                                                                  wallet_provider:
                                                                      name,
                                                              }
                                                            : row,
                                                    ),
                                                );
                                            }}
                                            className={`h-8 flex-1 rounded-md text-xs font-semibold ${
                                                (p.wallet_provider ??
                                                    provider) === name
                                                    ? 'bg-pink-600 text-white'
                                                    : 'bg-slate-100 text-slate-600'
                                            }`}
                                        >
                                            {name}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {payments.length > 1 && (
                                <button
                                    type="button"
                                    className="mt-1 text-xs text-rose-600 hover:underline"
                                    onClick={() =>
                                        setPayments((prev) =>
                                            prev.filter((_, idx) => idx !== i),
                                        )
                                    }
                                >
                                    Remove this payment
                                </button>
                            )}
                        </div>
                    ))}
                    <button
                        type="button"
                        className="h-9 w-full rounded-md border border-dashed border-slate-300 text-xs font-semibold text-slate-500 hover:bg-slate-50"
                        onClick={() =>
                            setPayments((prev) => [
                                ...prev,
                                {
                                    method: 'card',
                                    amount:
                                        short > 0
                                            ? String(short.toFixed(2))
                                            : '',
                                },
                            ])
                        }
                    >
                        + Split payment
                    </button>
                    <div className="rounded-lg bg-slate-50 p-3 font-mono text-sm">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Payable</span>
                            <span className="font-bold">
                                ৳{money(grandTotal)}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Paid</span>
                            <span>৳{money(paid)}</span>
                        </div>
                        {due > 0 && (
                            <div className="flex justify-between text-amber-700">
                                <span>
                                    Due{' '}
                                    {customer
                                        ? `(${customer.name})`
                                        : '(no customer!)'}
                                </span>
                                <span className="font-bold">৳{money(due)}</span>
                            </div>
                        )}
                        {paysCash(payments) && (
                            <div className="flex justify-between text-emerald-700">
                                <span>Change</span>
                                <span className="text-lg font-bold">
                                    ৳{money(change)}
                                </span>
                            </div>
                        )}
                    </div>
                    {due > 0 && customer === null && (
                        <p className="text-xs font-semibold text-rose-600">
                            Due sales require a registered customer. Select a
                            customer or collect full payment.
                        </p>
                    )}
                    {due > 0 && customer !== null && !canCreateDue && (
                        <p className="text-xs font-semibold text-rose-600">
                            You do not have permission to create due sales.
                        </p>
                    )}
                </div>
                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={submitting}
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={() => {
                            const clean = payments
                                .filter((p) => (Number(p.amount) || 0) > 0)
                                .map((p) => ({
                                    ...p,
                                    amount: Number(p.amount).toFixed(2),
                                    wallet_provider:
                                        p.method === 'mobile'
                                            ? (p.wallet_provider ?? provider)
                                            : undefined,
                                }));
                            onConfirm(
                                clean,
                                tendered || String(paid.toFixed(2)),
                            );
                        }}
                        disabled={!valid || submitting}
                        className="min-w-36"
                    >
                        {submitting ? 'Processing…' : `Confirm ৳${money(paid)}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function paysCash(payments: PosPayment[]): boolean {
    return payments.some((p) => p.method === 'cash');
}
