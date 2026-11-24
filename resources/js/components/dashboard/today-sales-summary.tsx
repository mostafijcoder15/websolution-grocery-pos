import {
    Banknote,
    CreditCard,
    Landmark,
    Receipt,
    Smartphone,
    Undo2,
    Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PaymentSummary } from '@/types';
import { formatCurrency, formatNumber } from './format';

type Row = {
    label: string;
    value: number;
    icon: LucideIcon;
    tile: string;
    iconColor: string;
    negative?: boolean;
};

export function TodaySalesSummary({ summary }: { summary: PaymentSummary }) {
    const rows: Row[] = [
        {
            label: 'Cash sales',
            value: summary.cash,
            icon: Banknote,
            tile: 'bg-emerald-50',
            iconColor: 'text-emerald-600',
        },
        {
            label: 'Card sales',
            value: summary.card,
            icon: CreditCard,
            tile: 'bg-sky-50',
            iconColor: 'text-sky-600',
        },
        {
            label: 'Bank transfer',
            value: summary.bank,
            icon: Landmark,
            tile: 'bg-indigo-50',
            iconColor: 'text-indigo-600',
        },
        {
            label: 'Mobile payment',
            value: summary.mobile,
            icon: Smartphone,
            tile: 'bg-violet-50',
            iconColor: 'text-violet-600',
        },
        {
            label: 'Credit sales',
            value: summary.credit,
            icon: Wallet,
            tile: 'bg-amber-50',
            iconColor: 'text-amber-600',
        },
        {
            label: 'Refunds / returns',
            value: summary.refunds,
            icon: Undo2,
            tile: 'bg-rose-50',
            iconColor: 'text-rose-600',
            negative: true,
        },
    ];

    const collected =
        summary.cash +
        summary.card +
        summary.bank +
        summary.mobile +
        summary.gift_card +
        summary.store_credit +
        summary.other;

    return (
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                    Payments
                </p>
                <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold tracking-tight text-slate-900">
                        Today&apos;s Collection
                    </h3>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        {formatNumber(summary.invoices)} invoices
                    </span>
                </div>
                <p className="mt-0.5 text-[13px] text-slate-500">
                    Collected{' '}
                    <span className="font-bold text-slate-800">
                        {formatCurrency(collected)}
                    </span>
                </p>
            </div>
            <div className="divide-y divide-slate-100">
                {rows.map((row) => {
                    const Icon = row.icon;
                    return (
                        <div
                            key={row.label}
                            className="flex items-center justify-between gap-3 px-5 py-2.5"
                        >
                            <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${row.tile}`}
                                >
                                    <Icon
                                        className={`size-4 ${row.iconColor}`}
                                    />
                                </span>
                                <span className="truncate text-[13px] font-medium text-slate-600">
                                    {row.label}
                                </span>
                            </div>
                            <span
                                className={`shrink-0 text-[13px] font-bold ${row.negative ? 'text-rose-600' : 'text-slate-900'}`}
                            >
                                {row.negative && row.value > 0 ? '−' : ''}
                                {formatCurrency(row.value)}
                            </span>
                        </div>
                    );
                })}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[13px]">
                <span className="flex items-center gap-2 text-slate-500">
                    <Receipt className="size-4 text-slate-400" />
                    Outstanding on credit
                </span>
                <span className="font-bold text-amber-700">
                    {formatCurrency(summary.credit)}
                </span>
            </div>
        </section>
    );
}
