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
import type { RecentSale } from '@/types';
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
    credit: {
        label: 'Credit',
        className: 'border-orange-200 bg-orange-50 text-orange-700',
    },
    hold: { label: 'Hold', className: 'border-sky-200 bg-sky-50 text-sky-700' },
    returned: {
        label: 'Returned',
        className: 'border-violet-200 bg-violet-50 text-violet-700',
    },
    cancelled: {
        label: 'Cancelled',
        className: 'border-slate-200 bg-slate-100 text-slate-500',
    },
};

export function RecentSales({ sales }: { sales: RecentSale[] }) {
    return (
        <ListCard>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                        Transactions
                    </p>
                    <h3 className="text-base font-bold tracking-tight text-slate-900">
                        Recent Sales
                    </h3>
                    <p className="mt-0.5 text-[13px] text-slate-500">
                        Latest bills across all registers
                    </p>
                </div>
                <span className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600">
                    {sales.length} recent
                </span>
            </div>
            {sales.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-400">
                    No sales recorded yet.
                </p>
            ) : (
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Invoice</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell className="hidden md:table-cell">
                            Cashier
                        </ListHeadCell>
                        <ListHeadCell className="hidden text-right sm:table-cell">
                            Items
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell className="hidden lg:table-cell">
                            Payment
                        </ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="hidden xl:table-cell">
                            Date
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {sales.map((sale) => {
                            const status =
                                statusConfig[sale.status] ??
                                statusConfig.credit;
                            return (
                                <ListRow key={sale.id}>
                                    <ListCell primary>
                                        {sale.invoice_no}
                                    </ListCell>
                                    <ListCell className="max-w-36 truncate font-medium text-slate-700">
                                        {sale.customer}
                                    </ListCell>
                                    <ListCell className="hidden max-w-28 truncate md:table-cell">
                                        {sale.cashier}
                                    </ListCell>
                                    <ListCell className="hidden text-right sm:table-cell">
                                        {formatNumber(sale.items)}
                                    </ListCell>
                                    <ListCell primary className="text-right">
                                        {formatCurrencyExact(sale.total)}
                                    </ListCell>
                                    <ListCell className="hidden lg:table-cell">
                                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                                            {sale.payment_method}
                                        </span>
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
                                    <ListCell className="hidden xl:table-cell">
                                        {sale.date ?? '—'}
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
                        {sales.length}
                    </span>{' '}
                    latest sales
                </span>
                <a
                    href="/sales"
                    className="flex items-center gap-1 text-[13px] font-semibold text-[#2f4f7a] hover:underline"
                >
                    View all sales
                    <ArrowRight className="size-3.5" />
                </a>
            </ListFooter>
        </ListCard>
    );
}
