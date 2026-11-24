import { Link } from '@inertiajs/react';
import {
    BarChart3,
    PackagePlus,
    PauseCircle,
    RotateCcw,
    Search,
    ShoppingCart,
    Truck,
    UserPlus,
    Wallet,
    WalletCards,
} from 'lucide-react';
import { index as salesReturns } from '@/routes/sales-returns';
import { cn } from '@/lib/utils';

const actions = [
    {
        title: 'Add Sale',
        description: 'POS terminal',
        href: '/pos',
        icon: ShoppingCart,
        primary: true,
    },
    {
        title: 'Hold Sale',
        description: 'Park bill',
        href: '/pos',
        icon: PauseCircle,
        primary: false,
    },
    {
        title: 'Sales Return',
        description: 'Refund / return',
        href: salesReturns().url,
        icon: RotateCcw,
        primary: false,
    },
    {
        title: 'Customer Payment',
        description: 'Collect due',
        href: '/customers/payments',
        icon: WalletCards,
        primary: false,
    },
    {
        title: 'Product Search',
        description: 'Find item',
        href: '/products',
        icon: Search,
        primary: false,
    },
    {
        title: 'Add Product',
        description: 'New item',
        href: '/products/create',
        icon: PackagePlus,
        primary: false,
    },
    {
        title: 'New Purchase',
        description: 'From supplier',
        href: '/purchases/create',
        icon: Truck,
        primary: false,
    },
    {
        title: 'Add Customer',
        description: 'Register',
        href: '/customers/create',
        icon: UserPlus,
        primary: false,
    },
    {
        title: 'Add Supplier',
        description: 'New vendor',
        href: '/suppliers/create',
        icon: Wallet,
        primary: false,
    },
    {
        title: 'View Reports',
        description: 'Analytics',
        href: '/reports/sales',
        icon: BarChart3,
        primary: false,
    },
];

export function QuickActions() {
    return (
        <section className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {actions.map((action) => {
                    const Icon = action.icon;
                    return (
                        <Link
                            key={action.title}
                            href={action.href}
                            prefetch
                            className={cn(
                                'group flex items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-colors',
                                action.primary
                                    ? 'border-[#1e3a5f] bg-[#1b5bb5] text-white hover:bg-[#164e96]'
                                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
                            )}
                        >
                            <span
                                className={cn(
                                    'flex size-8 shrink-0 items-center justify-center rounded-lg',
                                    action.primary
                                        ? 'bg-white/15 text-white'
                                        : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200',
                                )}
                            >
                                <Icon className="size-4" />
                            </span>
                            <span className="min-w-0">
                                <span
                                    className={cn(
                                        'block truncate text-[13px] leading-tight font-semibold',
                                        action.primary
                                            ? 'text-white'
                                            : 'text-slate-800',
                                    )}
                                >
                                    {action.title}
                                </span>
                                <span
                                    className={cn(
                                        'block truncate text-[11px] leading-tight',
                                        action.primary
                                            ? 'text-white/70'
                                            : 'text-slate-400',
                                    )}
                                >
                                    {action.description}
                                </span>
                            </span>
                        </Link>
                    );
                })}
            </div>
        </section>
    );
}
