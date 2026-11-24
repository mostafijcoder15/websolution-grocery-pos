import { ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
    ListBody,
    ListCard,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
} from '@/components/ui/list-card';
import { cn } from '@/lib/utils';
import type { RecentPurchase } from '@/types';
import { formatCurrencyExact, formatNumber } from './format';

const statusConfig: Record<string, { label: string; className: string }> = {
    paid: {
        label: 'Paid',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    },
    partial: {
        label: 'Partial',
        className: 'border-amber-200 bg-amber-50 text-amber-700',
    },
    unpaid: {
        label: 'Unpaid',
        className: 'border-rose-200 bg-rose-50 text-rose-700',
    },
};

export function RecentPurchases({
    purchases,
}: {
    purchases: RecentPurchase[];
}) {
    return (
        <ListCard>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                        Procurement
                    </p>
                    <h3 className="text-base font-bold tracking-tight text-slate-900">
                        Recent Purchases
                    </h3>
                    <p className="mt-0.5 text-[13px] text-slate-500">
                        Latest supplier bills
                    </p>
                </div>
                <span className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600">
                    {purchases.length} recent
                </span>
            </div>
            {purchases.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-400">
                    No purchases recorded yet.
                </p>
            ) : (
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Invoice</ListHeadCell>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell className="hidden sm:table-cell">
                            Date
                        </ListHeadCell>
                        <ListHeadCell className="hidden text-right md:table-cell">
                            Items
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell>Payment</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {purchases.map((purchase) => {
                            const status =
                                statusConfig[purchase.payment_status] ??
                                statusConfig.unpaid;
                            return (
                                <ListRow key={purchase.id}>
                                    <ListCell primary>
                                        {purchase.invoice_no}
                                    </ListCell>
                                    <ListCell className="max-w-36 truncate font-medium text-slate-700">
                                        {purchase.supplier}
                                    </ListCell>
                                    <ListCell className="hidden sm:table-cell">
                                        {purchase.date ?? '—'}
                                    </ListCell>
                                    <ListCell className="hidden text-right md:table-cell">
                                        {formatNumber(purchase.items)}
                                    </ListCell>
                                    <ListCell primary className="text-right">
                                        {formatCurrencyExact(purchase.total)}
                                    </ListCell>
                                    <ListCell>
                                        <Badge
                                            variant="outline"
                                            className={cn(
                                                'rounded-full font-semibold',
                                                status.className,
                                            )}
                                        >
                                            {status.label}
                                        </Badge>
                                    </ListCell>
                                </ListRow>
                            );
                        })}
                    </ListBody>
                </ListTable>
            )}
            <ListFooter>
                <span>
                    Showing{' '}
                    <span className="font-semibold text-slate-700">
                        {purchases.length}
                    </span>{' '}
                    latest purchases
                </span>
                <a
                    href="/purchases"
                    className="flex items-center gap-1 text-[13px] font-semibold text-[#2f4f7a] hover:underline"
                >
                    View all purchases
                    <ArrowRight className="size-3.5" />
                </a>
            </ListFooter>
        </ListCard>
    );
}
