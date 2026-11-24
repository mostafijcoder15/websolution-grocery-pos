import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PosCustomer, PosPayment } from '@/types/pos';
import { money } from '@/types/pos';

const METHOD_LABELS: Record<string, string> = {
    cash: 'Cash',
    card: 'Card',
    mobile: 'MFS',
    bank: 'Bank',
    gift_card: 'Gift Card',
    store_credit: 'Store Credit',
    other: 'Other',
};

const MFS_PROVIDERS = ['bKash', 'Nagad', 'Rocket', 'Upay'];
const QUICK_CASH = ['Exact', '100', '500', '1000', '2000'] as const;

export default function PosPaymentPanel({
    subtotal,
    itemDiscount,
    orderDiscount,
    orderDiscountType,
    onOrderDiscount,
    onOrderDiscountType,
    canDiscount,
    tax,
    taxPending,
    grand,
    groupPercent,
    customer,
    canCreateDue,
    methods,
    submitting,
    clearSignal,
    onComplete,
    onSplit,
}: {
    subtotal: number;
    itemDiscount: number;
    orderDiscount: string;
    orderDiscountType: 'fixed' | 'percent';
    onOrderDiscount: (v: string) => void;
    onOrderDiscountType: (t: 'fixed' | 'percent') => void;
    canDiscount: boolean;
    tax: number;
    taxPending: boolean;
    grand: number;
    groupPercent: number;
    customer: PosCustomer | null;
    canCreateDue: boolean;
    methods: string[];
    submitting: boolean;
    clearSignal: number;
    onComplete: (payments: PosPayment[], tendered: string) => void;
    onSplit: () => void;
}) {
    const [method, setMethod] = useState<PosPayment['method']>('cash');
    const [paid, setPaid] = useState('');
    const [provider, setProvider] = useState('bKash');

    useEffect(() => {
        setPaid('');
        setMethod('cash');
    }, [clearSignal]);

    const paidNum = Number(paid) || 0;
    const due = Math.max(0, grand - paidNum);
    const change = Math.max(0, paidNum - grand);
    const dueBlocked = due > 0 && (customer === null || !canCreateDue);

    const complete = () => {
        if (paidNum <= 0 || submitting) return;
        if (due > 0 && dueBlocked) return;
        onComplete(
            [
                {
                    method,
                    amount: paidNum.toFixed(2),
                    wallet_provider: method === 'mobile' ? provider : undefined,
                },
            ],
            paidNum.toFixed(2),
        );
    };

    return (
        <div className="flex flex-col gap-2">
            {/* Sale Summary */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                    Sale Summary
                </h2>
                <div className="mt-2 space-y-1.5 text-sm">
                    <div className="flex justify-between">
                        <span className="text-slate-500">Subtotal</span>
                        <span className="font-mono">৳ {money(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-slate-500">Item Discount</span>
                        <span className="font-mono text-rose-600">
                            -৳ {money(itemDiscount)}
                        </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-slate-500">
                            Overall Discount
                            <span className="flex overflow-hidden rounded border border-slate-200">
                                <button
                                    type="button"
                                    onClick={() => onOrderDiscountType('fixed')}
                                    className={`px-1.5 text-[11px] font-bold ${orderDiscountType === 'fixed' ? 'bg-primary text-primary-foreground' : 'text-slate-400'}`}
                                    aria-label="Fixed discount"
                                >
                                    ৳
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onOrderDiscountType('percent')
                                    }
                                    className={`px-1.5 text-[11px] font-bold ${orderDiscountType === 'percent' ? 'bg-primary text-primary-foreground' : 'text-slate-400'}`}
                                    aria-label="Percent discount"
                                >
                                    %
                                </button>
                            </span>
                        </span>
                        <Input
                            value={orderDiscount}
                            onChange={(e) => onOrderDiscount(e.target.value)}
                            disabled={!canDiscount}
                            className="h-8 w-24 text-right font-mono"
                            inputMode="decimal"
                            placeholder="0"
                            aria-label="Overall discount"
                        />
                    </div>
                    <div className="flex justify-between">
                        <span className="text-slate-500">
                            Tax{taxPending ? '…' : ''}
                        </span>
                        <span className="font-mono">৳ {money(tax)}</span>
                    </div>
                    {groupPercent > 0 && (
                        <p className="text-right text-[11px] font-semibold text-emerald-700">
                            Group −{groupPercent}% auto-applied
                        </p>
                    )}
                    <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-black">
                        <span>Grand Total</span>
                        <span className="text-primary font-mono">
                            ৳ {money(grand)}
                        </span>
                    </div>
                </div>
            </section>

            {/* Payment */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">Payment</h2>
                <div className="mt-2 rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between">
                        <Label className="text-xs text-slate-500">
                            Payment Method{' '}
                            <span className="text-rose-500">*</span>
                        </Label>
                        <button
                            type="button"
                            onClick={onSplit}
                            className="text-primary text-xs font-semibold hover:underline"
                        >
                            Split payment
                        </button>
                    </div>
                    <select
                        value={method}
                        onChange={(e) =>
                            setMethod(e.target.value as PosPayment['method'])
                        }
                        className="mt-1.5 h-10 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
                        aria-label="Payment method"
                    >
                        {methods.map((m) => (
                            <option key={m} value={m}>
                                {METHOD_LABELS[m] ?? m}
                            </option>
                        ))}
                    </select>
                    {method === 'mobile' && (
                        <select
                            value={provider}
                            onChange={(e) => setProvider(e.target.value)}
                            className="mt-2 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
                            aria-label="MFS provider"
                        >
                            {MFS_PROVIDERS.map((p) => (
                                <option key={p} value={p}>
                                    {p}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="mt-3">
                    <Label className="text-xs text-slate-500">
                        Paid Amount
                    </Label>
                    <Input
                        value={paid}
                        onChange={(e) => setPaid(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') complete();
                        }}
                        className="mt-1 h-11 font-mono text-lg font-bold"
                        inputMode="decimal"
                        placeholder="0"
                        aria-label="Paid amount"
                    />
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                    {QUICK_CASH.map((c) => (
                        <button
                            key={c}
                            type="button"
                            onClick={() =>
                                setPaid(c === 'Exact' ? grand.toFixed(2) : c)
                            }
                            className="h-10 rounded-md border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                        >
                            {c}
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={() => setPaid('')}
                        className="h-10 rounded-md border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                        aria-label="Clear paid amount"
                    >
                        ✕
                    </button>
                </div>

                <div className="mt-3 rounded-lg border border-slate-200 p-3 font-mono text-sm">
                    <div className="flex justify-between">
                        <span className="font-sans text-slate-500">
                            Grand Total
                        </span>
                        <span className="font-bold">৳ {money(grand)}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="font-sans text-slate-500">Paid</span>
                        <span className="font-bold text-emerald-700">
                            ৳ {money(paidNum)}
                        </span>
                    </div>
                    {change > 0 && (
                        <div className="flex justify-between">
                            <span className="font-sans text-slate-500">
                                Change
                            </span>
                            <span className="font-bold text-emerald-700">
                                ৳ {money(change)}
                            </span>
                        </div>
                    )}
                    {due > 0 && (
                        <div className="flex justify-between">
                            <span className="font-sans text-slate-500">
                                Due
                            </span>
                            <span className="font-bold text-rose-600">
                                ৳ {money(due)}
                            </span>
                        </div>
                    )}
                    <Button
                        className={`mt-2 h-11 w-full text-base font-semibold ${due > 0 ? 'bg-[#1b5bb5] text-white hover:bg-[#164e96]' : ''}`}
                        disabled={paidNum <= 0 || dueBlocked || submitting}
                        onClick={complete}
                    >
                        {submitting
                            ? 'Processing…'
                            : due > 0
                              ? `DUE ৳ ${money(due)}`
                              : `COMPLETE SALE`}
                    </Button>
                    {dueBlocked && (
                        <p className="mt-1.5 text-center text-[11px] font-semibold text-rose-600">
                            {customer === null
                                ? 'Select a customer for due sales.'
                                : 'No permission for due sales — collect full payment.'}
                        </p>
                    )}
                </div>
            </section>
        </div>
    );
}
