import {
    ArrowDownRight,
    ArrowUpRight,
    Minus,
    Package,
    ShoppingBag,
    TrendingUp,
    Truck,
    Users,
    Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DashboardStats, SalesTrendPoint } from '@/types';
import { MiniSparkline } from './charts';
import { formatCurrency, formatNumber, formatPercent } from './format';

function ChangeBadge({
    change,
    invert = false,
}: {
    change: number;
    invert?: boolean;
}) {
    const positive = change > 0.05;
    const negative = change < -0.05;
    const good = invert ? negative : positive;
    const bad = invert ? positive : negative;
    const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;

    return (
        <span
            className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                good && 'bg-emerald-50 text-emerald-700',
                bad && 'bg-rose-50 text-rose-700',
                !good && !bad && 'bg-slate-100 text-slate-500',
            )}
            title="vs previous day"
        >
            <Icon className="size-3" />
            {formatPercent(change)}
        </span>
    );
}

type KpiCard = {
    title: string;
    value: string;
    sub: string;
    change: number;
    invertChange?: boolean;
    icon: LucideIcon;
    iconClass: string;
    tileClass: string;
    spark: number[];
    sparkColor: string;
};

export function KpiStats({
    stats,
    trend,
    periodLabel,
}: {
    stats: DashboardStats;
    trend: SalesTrendPoint[];
    periodLabel: string;
}) {
    const salesSpark = trend.map((t) => t.sales);
    const purchaseSpark = trend.map((t) => t.purchases);
    const expenseSpark = trend.map((t) => t.expenses);
    const prefix = periodLabel === 'Today' ? "Today's" : periodLabel;

    const cards: KpiCard[] = [
        {
            title: `${prefix} Sales`,
            value: formatCurrency(stats.sales.today),
            sub: `${formatNumber(stats.sales.invoices)} invoices`,
            change: stats.sales.change,
            icon: ShoppingBag,
            iconClass: 'text-emerald-700',
            tileClass: 'bg-emerald-50',
            spark: salesSpark,
            sparkColor: '#047857',
        },
        {
            title: `${prefix} Purchase`,
            value: formatCurrency(stats.purchases.today),
            sub: `${formatNumber(stats.purchases.invoices)} bills`,
            change: stats.purchases.change,
            icon: Truck,
            iconClass: 'text-sky-700',
            tileClass: 'bg-sky-50',
            spark: purchaseSpark,
            sparkColor: '#0369a1',
        },
        {
            title: `${prefix} Profit`,
            value: formatCurrency(stats.profit.today),
            sub: `${stats.profit.margin?.toFixed(1) ?? '0.0'}% margin`,
            change: stats.profit.change,
            icon: TrendingUp,
            iconClass: 'text-[#1e3a5f]',
            tileClass: 'bg-[#1e3a5f]/10',
            spark: salesSpark.map((s, i) => Math.max(s - purchaseSpark[i], 0)),
            sparkColor: '#1e3a5f',
        },
        {
            title: `${prefix} Expenses`,
            value: formatCurrency(stats.expenses.today),
            sub: 'Operating costs',
            change: stats.expenses.change,
            invertChange: true,
            icon: Wallet,
            iconClass: 'text-amber-700',
            tileClass: 'bg-amber-50',
            spark: expenseSpark,
            sparkColor: '#b45309',
        },
        {
            title: 'Total Customers',
            value: formatNumber(stats.customers.total),
            sub: `+${formatNumber(stats.customers.new_today)} this period`,
            change: 0,
            icon: Users,
            iconClass: 'text-violet-700',
            tileClass: 'bg-violet-50',
            spark: [],
            sparkColor: '#6d28d9',
        },
        {
            title: 'Total Products',
            value: formatNumber(stats.products.total),
            sub: `${formatNumber(stats.products.low_stock)} low stock`,
            change: 0,
            icon: Package,
            iconClass: 'text-slate-600',
            tileClass: 'bg-slate-100',
            spark: [],
            sparkColor: '#475569',
        },
    ];

    return (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {cards.map((card) => {
                const Icon = card.icon;
                return (
                    <div
                        key={card.title}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                {card.title}
                            </p>
                            <span
                                className={cn(
                                    'flex size-8 shrink-0 items-center justify-center rounded-lg',
                                    card.tileClass,
                                )}
                            >
                                <Icon
                                    className={cn('size-4', card.iconClass)}
                                />
                            </span>
                        </div>
                        <p className="mt-1 truncate text-xl font-bold tracking-tight text-slate-900">
                            {card.value}
                        </p>
                        <div className="mt-1.5 flex items-end justify-between gap-2">
                            <div className="flex min-w-0 flex-col gap-1">
                                <span className="truncate text-xs text-slate-400">
                                    {card.sub}
                                </span>
                                {(card.change !== 0 ||
                                    card.title.startsWith('Today')) && (
                                    <ChangeBadge
                                        change={card.change}
                                        invert={card.invertChange}
                                    />
                                )}
                            </div>
                            {card.spark.length > 1 && (
                                <MiniSparkline
                                    values={card.spark.slice(-14)}
                                    color={card.sparkColor}
                                />
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
