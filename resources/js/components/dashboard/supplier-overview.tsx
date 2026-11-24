import { Truck } from 'lucide-react';
import type { SupplierOverview as SupplierOverviewData } from '@/types';
import { ListCardHeader } from '@/components/ui/list-card';
import { formatCurrency, formatNumber } from './format';

export function SupplierOverview({ data }: { data: SupplierOverviewData }) {
    const stats = [
        { label: 'Total suppliers', value: formatNumber(data.total) },
        { label: 'Active', value: formatNumber(data.active) },
        {
            label: 'Payable amount',
            value: formatCurrency(data.payable),
            highlight: 'text-rose-700',
        },
        {
            label: 'Purchased this month',
            value: formatCurrency(data.purchase_month),
        },
    ];

    return (
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <ListCardHeader
                icon={Truck}
                eyebrow="Suppliers"
                title="Supplier Overview"
                viewAllHref="/suppliers"
            />
            <div className="grid flex-1 grid-cols-2 content-start gap-px bg-slate-100">
                {stats.map((stat) => (
                    <div key={stat.label} className="bg-white px-4 py-3.5">
                        <p
                            className={`text-base font-bold tracking-tight text-slate-900 ${stat.highlight ?? ''}`}
                        >
                            {stat.value}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500">
                            {stat.label}
                        </p>
                    </div>
                ))}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[13px]">
                <span className="text-slate-500">
                    Manage vendors & payables
                </span>
                <a
                    href="/suppliers"
                    className="font-semibold text-[#2f4f7a] hover:underline"
                >
                    All suppliers
                </a>
            </div>
        </section>
    );
}
