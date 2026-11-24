import {
    AlertTriangle,
    ArrowRightLeft,
    Boxes,
    CalendarClock,
    CircleDollarSign,
    PackageX,
    Tag,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { InventorySummary as InventorySummaryData } from '@/types';
import { formatCurrency, formatNumber, formatQty } from './format';

type Indicator = {
    label: string;
    value: string;
    icon: LucideIcon;
    tile: string;
    iconColor: string;
    href: string;
};

export function InventorySummary({ data }: { data: InventorySummaryData }) {
    const indicators: Indicator[] = [
        {
            label: 'Products',
            value: formatNumber(data.total_products),
            icon: Boxes,
            tile: 'bg-slate-100',
            iconColor: 'text-slate-600',
            href: '/products',
        },
        {
            label: 'Stock qty',
            value: formatQty(data.total_qty),
            icon: Tag,
            tile: 'bg-sky-50',
            iconColor: 'text-sky-600',
            href: '/products/stock',
        },
        {
            label: 'Cost value',
            value: formatCurrency(data.cost_value),
            icon: CircleDollarSign,
            tile: 'bg-emerald-50',
            iconColor: 'text-emerald-600',
            href: '/reports/inventory-valuation',
        },
        {
            label: 'Selling value',
            value: formatCurrency(data.selling_value),
            icon: CircleDollarSign,
            tile: 'bg-[#1e3a5f]/10',
            iconColor: 'text-[#1e3a5f]',
            href: '/reports/inventory-valuation',
        },
        {
            label: 'Low stock',
            value: formatNumber(data.low_stock),
            icon: AlertTriangle,
            tile: 'bg-amber-50',
            iconColor: 'text-amber-600',
            href: '/inventory/alerts',
        },
        {
            label: 'Out of stock',
            value: formatNumber(data.out_of_stock),
            icon: PackageX,
            tile: 'bg-rose-50',
            iconColor: 'text-rose-600',
            href: '/inventory/alerts',
        },
        {
            label: 'Expiring soon',
            value: formatNumber(data.expiring_soon),
            icon: CalendarClock,
            tile: 'bg-orange-50',
            iconColor: 'text-orange-600',
            href: '/inventory/expiry',
        },
        {
            label: 'In transit',
            value: formatNumber(data.in_transit_transfers ?? 0),
            icon: ArrowRightLeft,
            tile: 'bg-blue-50',
            iconColor: 'text-blue-600',
            href: '/inventory/transfers',
        },
    ];

    return (
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                    Stock
                </p>
                <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold tracking-tight text-slate-900">
                        Inventory Summary
                    </h3>
                    <a
                        href="/inventory"
                        className="shrink-0 text-[13px] font-semibold text-[#1e3a5f] hover:underline"
                    >
                        View inventory
                    </a>
                </div>
            </div>
            <div className="grid flex-1 grid-cols-2 content-start gap-px bg-slate-100 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
                {indicators.map((item) => {
                    const Icon = item.icon;
                    return (
                        <a
                            key={item.label}
                            href={item.href}
                            className="flex flex-col gap-1.5 bg-white px-4 py-3 transition-colors hover:bg-slate-50"
                        >
                            <span className="flex items-center gap-1.5">
                                <span
                                    className={`flex size-6 items-center justify-center rounded-md ${item.tile}`}
                                >
                                    <Icon
                                        className={`size-3.5 ${item.iconColor}`}
                                    />
                                </span>
                                <span className="truncate text-[11px] font-medium text-slate-500">
                                    {item.label}
                                </span>
                            </span>
                            <span className="truncate text-[15px] font-bold tracking-tight text-slate-900">
                                {item.value}
                            </span>
                        </a>
                    );
                })}
            </div>
        </section>
    );
}
