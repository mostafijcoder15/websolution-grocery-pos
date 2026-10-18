import { Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { SalesReturnDetail } from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

export default function Receipt({
    return: salesReturn,
}: {
    return: SalesReturnDetail;
}) {
    const items = salesReturn.items ?? [];

    return (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/sales-returns/${salesReturn.id}`}>
                        <ArrowLeft className="size-4" />
                        Back
                    </Link>
                </Button>
                <Button
                    size="sm"
                    className="h-9"
                    onClick={() => window.print()}
                >
                    <Printer className="size-4" />
                    Print Return Receipt
                </Button>
            </div>

            <article className="rounded-xl border border-slate-200 bg-white p-6 font-mono text-sm shadow-sm print:border-0 print:shadow-none">
                <div className="text-center">
                    <h1 className="text-base font-bold">
                        {
                            (
                                salesReturn as {
                                    company?: { name?: string };
                                }
                            ).company?.name
                        }
                    </h1>
                    <p className="mt-0.5">
                        {
                            (
                                salesReturn as {
                                    branch?: { name?: string };
                                }
                            ).branch?.name
                        }
                    </p>
                    <p className="mt-2 text-xs tracking-widest uppercase">
                        Sales Return Receipt
                    </p>
                </div>

                <hr className="my-3 border-dashed border-slate-300" />

                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <dt className="text-slate-500">Return No</dt>
                    <dd className="text-right font-bold">
                        {salesReturn.return_no}
                    </dd>
                    <dt className="text-slate-500">Invoice</dt>
                    <dd className="text-right">{salesReturn.sale?.sale_no}</dd>
                    <dt className="text-slate-500">Date</dt>
                    <dd className="text-right">
                        {String(salesReturn.return_date).slice(0, 10)}
                    </dd>
                    <dt className="text-slate-500">Customer</dt>
                    <dd className="text-right">
                        {salesReturn.customer?.name ?? 'Walk-in'}
                    </dd>
                    <dt className="text-slate-500">Cashier</dt>
                    <dd className="text-right">{salesReturn.creator?.name}</dd>
                </dl>

                <hr className="my-3 border-dashed border-slate-300" />

                <table className="w-full text-xs">
                    <thead>
                        <tr className="text-left text-slate-500">
                            <th className="pb-1 font-medium">Item</th>
                            <th className="pb-1 text-right font-medium">Qty</th>
                            <th className="pb-1 text-right font-medium">
                                Price
                            </th>
                            <th className="pb-1 text-right font-medium">
                                Total
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item) => (
                            <tr key={item.id}>
                                <td className="py-0.5 pr-2">
                                    {item.product?.name ??
                                        `#${item.product_id}`}
                                    {item.condition &&
                                        item.condition !== 'resalable' && (
                                            <span className="block text-slate-400">
                                                [{item.condition}]
                                            </span>
                                        )}
                                </td>
                                <td className="py-0.5 text-right">
                                    {money(item.quantity)}
                                </td>
                                <td className="py-0.5 text-right">
                                    {money(item.unit_price)}
                                </td>
                                <td className="py-0.5 text-right">
                                    {money(item.line_total)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <hr className="my-3 border-dashed border-slate-300" />

                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <dt className="text-slate-500">Return Amount</dt>
                    <dd className="text-right font-bold">
                        {money(salesReturn.total)}
                    </dd>
                    <dt className="text-slate-500">Due Reduced</dt>
                    <dd className="text-right">
                        {money(salesReturn.due_reduction)}
                    </dd>
                    <dt className="text-slate-500">Refunded</dt>
                    <dd className="text-right">
                        {money(salesReturn.refunded_amount)} (
                        {salesReturn.refund_method})
                    </dd>
                </dl>

                <p className="mt-4 text-center text-xs text-slate-400">
                    Thank you for shopping with us
                </p>
            </article>
        </main>
    );
}

Receipt.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
        { title: 'Return Receipt', href: '#' },
    ] satisfies BreadcrumbItem[],
};
