import { useState } from 'react';
import { CircleDollarSign } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
    ProfitBreakdown,
    ProfitOverview as ProfitOverviewData,
} from '@/types';
import { ListCardHeader } from '@/components/ui/list-card';
import { formatCurrency } from './format';

type Period = 'today' | 'week' | 'month';

function CalcRow({
    label,
    value,
    operator,
    bold = false,
    negative = false,
    accent = false,
}: {
    label: string;
    value: number;
    operator?: string;
    bold?: boolean;
    negative?: boolean;
    accent?: boolean;
}) {
    return (
        <div className="flex items-center justify-between gap-2 py-1.5">
            <span className="flex items-center gap-2 text-[13px] text-slate-500">
                {operator && (
                    <span className="flex size-5 items-center justify-center rounded bg-slate-100 text-[11px] font-bold text-slate-500">
                        {operator}
                    </span>
                )}
                {label}
            </span>
            <span
                className={cn(
                    'text-[13px] tabular-nums',
                    bold
                        ? 'text-sm font-bold text-slate-900'
                        : 'font-semibold text-slate-700',
                    negative && 'text-rose-600',
                    accent && 'text-emerald-700',
                )}
            >
                {negative && value > 0 ? '−' : ''}
                {formatCurrency(value)}
            </span>
        </div>
    );
}

export function ProfitOverview({ data }: { data: ProfitOverviewData }) {
    const [period, setPeriod] = useState<Period>('today');
    const breakdown: ProfitBreakdown = data[period];

    const tabs: { label: string; value: Period }[] = [
        { label: 'Today', value: 'today' },
        { label: 'Week', value: 'week' },
        { label: 'Month', value: 'month' },
    ];

    return (
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <ListCardHeader
                icon={CircleDollarSign}
                eyebrow="Finance"
                title="Profit Overview"
                viewAllHref="/reports/profit-loss"
                actions={
                    <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                        {tabs.map((tab) => (
                            <button
                                key={tab.value}
                                type="button"
                                onClick={() => setPeriod(tab.value)}
                                className={cn(
                                    'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                                    period === tab.value
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800',
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                }
            />
            <div className="flex-1 px-5 py-3">
                <CalcRow label="Revenue" value={breakdown.revenue} />
                <CalcRow
                    label="Sales returns"
                    value={breakdown.returns}
                    operator="−"
                    negative
                />
                <CalcRow
                    label="Net revenue"
                    value={breakdown.net_revenue}
                    bold
                />
                <div className="my-1 border-t border-dashed border-slate-200" />
                <CalcRow
                    label="Cost of goods sold"
                    value={breakdown.cogs}
                    operator="−"
                    negative
                />
                <CalcRow
                    label="Gross profit"
                    value={breakdown.gross_profit}
                    operator="="
                    bold
                    accent
                />
                <div className="my-1 border-t border-dashed border-slate-200" />
                <CalcRow
                    label="Operating expenses"
                    value={breakdown.expenses}
                    operator="−"
                    negative
                />
                <div className="mt-1 flex items-center justify-between rounded-lg bg-[#1e3a5f] px-3 py-2.5">
                    <span className="text-[13px] font-semibold text-white">
                        Net profit
                    </span>
                    <span className="text-base font-bold text-white tabular-nums">
                        {formatCurrency(breakdown.net_profit)}
                    </span>
                </div>
                <p className="mt-2 text-center text-[11px] text-slate-400">
                    Gross margin {breakdown.gross_margin.toFixed(1)}%
                </p>
            </div>
        </section>
    );
}
