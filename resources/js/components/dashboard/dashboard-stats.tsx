import {
    Banknote,
    CircleDollarSign,
    Landmark,
    ShoppingBag,
    TrendingUp,
    TriangleAlert,
    Truck,
    Wallet,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type StatCard = {
    title: string;
    value: string;
    description: string;
    icon: React.ElementType;
    iconColor: string;
    iconBg: string;
};

const stats: StatCard[] = [
    {
        title: "Today's Sales",
        value: '৳0',
        description: 'Gross retail sales',
        icon: ShoppingBag,
        iconColor: 'text-emerald-600',
        iconBg: 'bg-emerald-50',
    },
    {
        title: "Today's Purchase",
        value: '৳0',
        description: 'Supplier purchases',
        icon: Truck,
        iconColor: 'text-sky-600',
        iconBg: 'bg-sky-50',
    },
    {
        title: "Today's Expense",
        value: '৳0',
        description: 'Operating costs',
        icon: Wallet,
        iconColor: 'text-amber-700',
        iconBg: 'bg-amber-50',
    },
    {
        title: "Today's Income",
        value: '৳0',
        description: 'Net after expense',
        icon: CircleDollarSign,
        iconColor: 'text-[#1e3a5f]',
        iconBg: 'bg-slate-200/70',
    },
    {
        title: 'Monthly Revenue',
        value: '৳0',
        description: 'Month to date',
        icon: TrendingUp,
        iconColor: 'text-violet-600',
        iconBg: 'bg-violet-50',
    },
    {
        title: 'Cash Balance',
        value: '৳0',
        description: 'Drawer / till',
        icon: Banknote,
        iconColor: 'text-emerald-600',
        iconBg: 'bg-emerald-50',
    },
    {
        title: 'Bank Balance',
        value: '৳0',
        description: 'Linked accounts',
        icon: Landmark,
        iconColor: 'text-sky-700',
        iconBg: 'bg-sky-50',
    },
    {
        title: 'Pending Due',
        value: '৳0',
        description: 'Receivables outstanding',
        icon: TriangleAlert,
        iconColor: 'text-rose-600',
        iconBg: 'bg-rose-50',
    },
];

function StatCardComponent({ stat }: { stat: StatCard }) {
    const Icon = stat.icon;

    return (
        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
            <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                    <p className="text-[13px] font-semibold tracking-wide text-slate-500 uppercase">
                        {stat.title}
                    </p>
                    <div
                        className={cn(
                            'flex size-11 shrink-0 items-center justify-center rounded-xl',
                            stat.iconBg,
                        )}
                    >
                        <Icon className={cn('size-5', stat.iconColor)} />
                    </div>
                </div>
                <p className="mt-1 text-[28px] leading-tight font-bold tracking-tight text-slate-900">
                    {stat.value}
                </p>
                <p className="mt-0.5 text-[13px] text-slate-400">
                    {stat.description}
                </p>
            </CardContent>
        </Card>
    );
}

export function DashboardStats() {
    return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((stat) => (
                <StatCardComponent key={stat.title} stat={stat} />
            ))}
        </div>
    );
}
