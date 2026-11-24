import { Receipt } from 'lucide-react';
import type { ExpenseSummary as ExpenseSummaryData } from '@/types';
import { ListCardHeader } from '@/components/ui/list-card';
import { formatCurrency } from './format';

const BAR_COLORS = [
    '#2f4f7a',
    '#047857',
    '#0369a1',
    '#b45309',
    '#6d28d9',
    '#475569',
];

export function ExpenseSummary({ data }: { data: ExpenseSummaryData }) {
    const max = Math.max(...data.by_category.map((c) => c.total), 0);

    return (
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <ListCardHeader
                icon={Receipt}
                eyebrow="Finance"
                title="Expense Summary"
                viewAllHref="/expenses"
            />
            <div className="grid grid-cols-2 gap-px border-b border-slate-100 bg-slate-100">
                <div className="bg-white px-4 py-3">
                    <p className="text-base font-bold tracking-tight text-slate-900">
                        {formatCurrency(data.today)}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                        Today&apos;s expenses
                    </p>
                </div>
                <div className="bg-white px-4 py-3">
                    <p className="text-base font-bold tracking-tight text-slate-900">
                        {formatCurrency(data.month)}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                        This month
                    </p>
                </div>
            </div>
            <div className="flex-1 px-5 py-3">
                <p className="pb-1 text-xs font-semibold text-slate-500">
                    Top categories · this month
                </p>
                {data.by_category.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-400">
                        No expenses recorded this month.
                    </p>
                ) : (
                    <div className="flex flex-col gap-2 py-1">
                        {data.by_category.map((category, i) => (
                            <div key={category.name}>
                                <div className="flex items-center justify-between gap-2 text-[13px]">
                                    <span className="truncate font-medium text-slate-600">
                                        {category.name}
                                    </span>
                                    <span className="shrink-0 font-bold text-slate-800 tabular-nums">
                                        {formatCurrency(category.total)}
                                    </span>
                                </div>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                        className="h-full rounded-full"
                                        style={{
                                            width: `${max > 0 ? (category.total / max) * 100 : 0}%`,
                                            backgroundColor:
                                                BAR_COLORS[
                                                    i % BAR_COLORS.length
                                                ],
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}
