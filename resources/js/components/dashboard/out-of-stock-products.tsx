import { Link } from '@inertiajs/react';
import { PackageX } from 'lucide-react';
import {
    ListCard,
    ListCardHeader,
    ListFooter,
} from '@/components/ui/list-card';
import type { OutOfStockItem } from '@/types';

export function OutOfStockProducts({ items }: { items: OutOfStockItem[] }) {
    return (
        <ListCard>
            <ListCardHeader
                icon={PackageX}
                eyebrow="Inventory"
                title="Out of Stock"
                description="Zero quantity on hand"
                count={items.length}
                viewAllHref="/inventory/alerts"
            />
            {items.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-400">
                    Nothing is out of stock right now.
                </p>
            ) : (
                <div className="divide-y divide-slate-100">
                    {items.map((product) => (
                        <div
                            key={product.id}
                            className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                    <PackageX className="size-4" />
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
                            <div className="shrink-0 text-right">
                                <Link
                                    href="/purchases/create"
                                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#2f4f7a] hover:bg-slate-50"
                                >
                                    Restock
                                </Link>
                                {product.last_purchase_date && (
                                    <p className="mt-1 text-[11px] text-slate-400">
                                        Last bought {product.last_purchase_date}
                                    </p>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
            <ListFooter>
                <span>
                    <span className="font-semibold text-slate-700">
                        {items.length}
                    </span>{' '}
                    {items.length === 1 ? 'product' : 'products'} unavailable
                    for sale
                </span>
            </ListFooter>
        </ListCard>
    );
}
