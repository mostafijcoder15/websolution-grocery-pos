import { Link } from '@inertiajs/react';
import {
    ArrowDownRight,
    ArrowUpRight,
    Minus,
    Package,
    TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TopProduct } from '@/types';
import {
    ListBody,
    ListCard,
    ListCardHeader,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
} from '@/components/ui/list-card';
import { formatCurrency, formatPercent, formatQty } from './format';

function Trend({ value }: { value: number }) {
    const up = value > 0.5;
    const down = value < -0.5;
    const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
    return (
        <span
            className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                up && 'bg-emerald-50 text-emerald-700',
                down && 'bg-rose-50 text-rose-700',
                !up && !down && 'bg-slate-100 text-slate-500',
            )}
        >
            <Icon className="size-3" />
            {formatPercent(value)}
        </span>
    );
}

export function TopSellingProducts({ products }: { products: TopProduct[] }) {
    return (
        <ListCard>
            <ListCardHeader
                icon={TrendingUp}
                eyebrow="Products"
                title="Top Selling Products"
                description="Last 30 days by revenue"
                count={products.length}
                viewAllHref="/products"
                viewAllLabel="View All Products"
            />
            {products.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-400">
                    No sales data available for this period.
                </p>
            ) : (
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell className="hidden md:table-cell">
                            Category
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Qty Sold
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Sales
                        </ListHeadCell>
                        <ListHeadCell className="hidden text-right sm:table-cell">
                            Profit
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Trend
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {products.map((product) => (
                            <ListRow key={product.id}>
                                <ListCell>
                                    <div className="flex items-center gap-2.5">
                                        {product.image ? (
                                            <img
                                                src={product.image}
                                                alt=""
                                                className="size-8 shrink-0 rounded-lg border border-slate-200 object-cover"
                                            />
                                        ) : (
                                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                                <Package className="size-4" />
                                            </span>
                                        )}
                                        <span className="min-w-0">
                                            <span className="block max-w-44 truncate font-semibold text-slate-900">
                                                {product.name}
                                            </span>
                                            <span className="block text-xs text-slate-400">
                                                {product.sku ?? '—'}
                                            </span>
                                        </span>
                                    </div>
                                </ListCell>
                                <ListCell className="hidden md:table-cell">
                                    {product.category ?? '—'}
                                </ListCell>
                                <ListCell className="text-right font-semibold text-slate-900">
                                    {formatQty(product.qty)}
                                </ListCell>
                                <ListCell className="text-right font-semibold text-slate-900">
                                    {formatCurrency(product.revenue)}
                                </ListCell>
                                <ListCell className="hidden text-right font-semibold text-emerald-700 sm:table-cell">
                                    {formatCurrency(product.profit)}
                                </ListCell>
                                <ListCell className="text-right">
                                    <Trend value={product.trend} />
                                </ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
            )}
            <ListFooter>
                <span>
                    Showing top{' '}
                    <span className="font-semibold text-slate-700">
                        {products.length}
                    </span>{' '}
                    products
                </span>
                <Link
                    href="/products"
                    className="font-semibold text-[#2f4f7a] hover:underline"
                >
                    View All Products
                </Link>
            </ListFooter>
        </ListCard>
    );
}
