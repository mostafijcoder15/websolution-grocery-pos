import { Users } from 'lucide-react';
import type {
    CustomerGrowthPoint,
    CustomerOverview as CustomerOverviewData,
} from '@/types';
import { ListCardHeader } from '@/components/ui/list-card';
import { LineAreaChart } from './charts';
import { formatCurrency, formatNumber } from './format';

export function CustomerOverview({
    data,
    growth,
}: {
    data: CustomerOverviewData;
    growth: CustomerGrowthPoint[];
}) {
    const stats = [
        { label: 'Total', value: formatNumber(data.total) },
        { label: 'New this month', value: `+${formatNumber(data.new_month)}` },
        { label: 'Active (30d)', value: formatNumber(data.active) },
        { label: 'On credit', value: formatNumber(data.credit_customers) },
    ];

    return (
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <ListCardHeader
                icon={Users}
                eyebrow="Customers"
                title="Customer Overview"
                viewAllHref="/customers"
            />
            <div className="grid grid-cols-2 gap-px border-b border-slate-100 bg-slate-100 sm:grid-cols-4">
                {stats.map((stat) => (
                    <div key={stat.label} className="bg-white px-4 py-3">
                        <p className="text-base font-bold tracking-tight text-slate-900">
                            {stat.value}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500">
                            {stat.label}
                        </p>
                    </div>
                ))}
            </div>
            <div className="px-4 pt-2 pb-3">
                <div className="flex items-center justify-between px-1 py-1.5">
                    <p className="text-xs font-semibold text-slate-500">
                        New customers · last 14 days
                    </p>
                    <p className="text-xs text-slate-400">
                        Receivable{' '}
                        <span className="font-bold text-amber-700">
                            {formatCurrency(data.receivable)}
                        </span>
                    </p>
                </div>
                <LineAreaChart
                    labels={growth.map((g) => g.label)}
                    series={[
                        {
                            key: 'new',
                            label: 'New customers',
                            color: '#6d28d9',
                            values: growth.map((g) => g.new),
                        },
                    ]}
                    height={150}
                />
            </div>
        </section>
    );
}
