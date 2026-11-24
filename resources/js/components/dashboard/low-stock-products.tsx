import { Link } from '@inertiajs/react';
import { PackageOpen } from 'lucide-react';
import {
    ListCard,
    ListCardHeader,
    ListFooter,
    StatusDot,
} from '@/components/ui/list-card';
import { cn } from '@/lib/utils';
import type { LowStockItem } from '@/types';
import { formatQty } from './format';

const statusConfig = {
    critical: {
        label: 'Critical',
        textClassName: 'text-red-700',
        dotClassName: 'bg-red-500',
        tileClassName: 'bg-red-50 text-red-600',
    },
    low: {
        label: 'Low Stock',
        textClassName: 'text-amber-600',
        dotClassName: 'bg-amber-500',
        tileClassName: 'bg-amber-50 text-amber-600',
    },
} as const;

export function LowStockProducts({ items }: { items: LowStockItem[] }) {
    return (
        <ListCard>
            <ListCardHeader
                icon={PackageOpen}
                eyebrow="Inventory"
                title="Low Stock Alert"
                description="Items at or below reorder level"
                count={items.length}
                viewAllHref="/inventory/alerts"
            />
            {items.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-400">
                    All stocked items are above reorder level.
                </p>
            ) : (
                <div className="divide-y divide-slate-100">
                    {items.map((product) => {
                        const status = statusConfig[product.status];
                        return (
                            <div
                                key={product.id}
                                className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                            >
                                <div className="flex min-w-0 items-center gap-3">
                                    <div
                                        className={cn(
                                            'flex size-9 shrink-0 items-center justify-center rounded-lg',
                                            status.tileClassName,
                                        )}
                                    >
                                        <PackageOpen className="size-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-slate-900">
                                            {product.name}
                                        </p>
                                        <p className="truncate text-xs text-slate-400">
                                            {product.sku ?? '—'}
                                            {product.category
                                                ? ` · ${product.category}`
                                                : ''}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-3">
                                    <div className="text-right">
                                        <p className="text-sm font-bold text-slate-900">
                                            {formatQty(product.stock)}
                                        </p>
                                        <p className="text-xs text-slate-400">
                                            Min:{' '}
                                            {formatQty(product.reorder_level)}
                                        </p>
                                    </div>
                                    <StatusDot
                                        dotClassName={status.dotClassName}
                                        textClassName={status.textClassName}
                                    >
                                        {status.label}
                                    </StatusDot>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            <ListFooter>
                <span>
                    <span className="font-semibold text-slate-700">
                        {items.length} {items.length === 1 ? 'item' : 'items'}
                    </span>{' '}
                    {items.length === 0 ? 'need attention' : 'need restocking'}
                </span>
                {items.length > 0 && (
                    <Link
                        href="/purchases/create"
                        className="font-semibold text-[#2f4f7a] hover:underline"
                    >
                        Create Purchase
                    </Link>
                )}
            </ListFooter>
        </ListCard>
    );
}
