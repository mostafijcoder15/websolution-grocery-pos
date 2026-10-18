import { Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

type PrintQuotation = {
    id: number;
    quote_no: string;
    quote_date: string;
    valid_until?: string | null;
    status: string;
    subtotal: string | number;
    discount: string | number;
    tax: string | number;
    other_charges?: string | number | null;
    total: string | number;
    reference?: string | null;
    note?: string | null;
    terms?: string | null;
    company?: { id: number; name: string } | null;
    branch?: {
        id: number;
        name: string;
        address?: string | null;
        phone?: string | null;
    } | null;
    warehouse?: { id: number; name: string } | null;
    customer?: {
        id: number;
        name: string;
        phone?: string | null;
        email?: string | null;
        address?: string | null;
    } | null;
    creator?: { id: number; name: string } | null;
    items: {
        id: number;
        product_name?: string | null;
        product?: { id: number; name: string; sku?: string | null } | null;
        sku?: string | null;
        unit_name?: string | null;
        quantity: string | number;
        unit_price: string | number;
        discount: string | number | null;
        tax_amount: string | number | null;
        line_total: string | number;
    }[];
};

export default function Print({ quotation }: { quotation: PrintQuotation }) {
    const items = quotation.items ?? [];

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/quotations/${quotation.id}`}>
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
                    Print / Save PDF
                </Button>
            </div>

            <article className="rounded-xl border border-slate-200 bg-white p-8 text-sm shadow-sm print:rounded-none print:border-0 print:shadow-none">
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-xl font-bold text-slate-900">
                            {quotation.company?.name}
                        </h1>
                        <p className="mt-1 text-slate-500">
                            {quotation.branch?.name}
                            {(
                                quotation.branch as
                                    | {
                                          address?: string | null;
                                          phone?: string | null;
                                      }
                                    | undefined
                            )?.address
                                ? ` · ${(quotation.branch as { address?: string }).address}`
                                : ''}
                        </p>
                    </div>
                    <div className="text-right">
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Quotation
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold">
                            {quotation.quote_no}
                        </p>
                    </div>
                </header>

                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                    <div>
                        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                            Billed To
                        </p>
                        <p className="mt-1 font-medium">
                            {quotation.customer?.name ?? 'Walk-in'}
                        </p>
                        {quotation.customer?.phone && (
                            <p className="text-slate-500">
                                {quotation.customer.phone}
                            </p>
                        )}
                        {quotation.customer?.email && (
                            <p className="text-slate-500">
                                {quotation.customer.email}
                            </p>
                        )}
                        {quotation.customer?.address && (
                            <p className="text-slate-500">
                                {quotation.customer.address}
                            </p>
                        )}
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                            Quotation Details
                        </p>
                        <p className="mt-1">
                            Date: {String(quotation.quote_date).slice(0, 10)}
                        </p>
                        <p>
                            Valid until:{' '}
                            {quotation.valid_until
                                ? String(quotation.valid_until).slice(0, 10)
                                : '—'}
                        </p>
                        {quotation.reference && (
                            <p>Reference: {quotation.reference}</p>
                        )}
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                            Prepared By
                        </p>
                        <p className="mt-1">{quotation.creator?.name ?? '—'}</p>
                        {quotation.warehouse?.name && (
                            <p className="text-slate-500">
                                Warehouse: {quotation.warehouse.name}
                            </p>
                        )}
                    </div>
                </div>

                <table className="mt-6 w-full">
                    <thead>
                        <tr className="border-y border-slate-200 text-left text-xs text-slate-500">
                            <th className="py-2 pr-3 font-medium">#</th>
                            <th className="py-2 pr-3 font-medium">Product</th>
                            <th className="py-2 pr-3 text-right font-medium">
                                Qty
                            </th>
                            <th className="py-2 pr-3 text-right font-medium">
                                Unit Price
                            </th>
                            <th className="py-2 pr-3 text-right font-medium">
                                Discount
                            </th>
                            <th className="py-2 pr-3 text-right font-medium">
                                Tax
                            </th>
                            <th className="py-2 text-right font-medium">
                                Total
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item, index) => (
                            <tr
                                key={item.id}
                                className="border-b border-slate-100 last:border-0"
                            >
                                <td className="py-2 pr-3 text-slate-400">
                                    {index + 1}
                                </td>
                                <td className="py-2 pr-3">
                                    <span className="font-medium">
                                        {item.product_name ??
                                            item.product?.name ??
                                            `#${item.id}`}
                                    </span>
                                    <span className="block text-xs text-slate-400">
                                        {item.sku ?? item.product?.sku ?? ''}
                                        {item.unit_name
                                            ? ` · ${item.unit_name}`
                                            : ''}
                                    </span>
                                </td>
                                <td className="py-2 pr-3 text-right font-mono">
                                    {money(item.quantity)}
                                </td>
                                <td className="py-2 pr-3 text-right font-mono">
                                    {money(item.unit_price)}
                                </td>
                                <td className="py-2 pr-3 text-right font-mono">
                                    {money(item.discount)}
                                </td>
                                <td className="py-2 pr-3 text-right font-mono">
                                    {money(item.tax_amount)}
                                </td>
                                <td className="py-2 text-right font-mono font-semibold">
                                    {money(item.line_total)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <div className="mt-4 flex justify-end">
                    <dl className="grid w-64 grid-cols-2 gap-x-4 gap-y-1">
                        <dt className="text-slate-500">Subtotal</dt>
                        <dd className="text-right font-mono">
                            {money(quotation.subtotal)}
                        </dd>
                        <dt className="text-slate-500">Discount</dt>
                        <dd className="text-right font-mono">
                            {money(quotation.discount)}
                        </dd>
                        <dt className="text-slate-500">Tax</dt>
                        <dd className="text-right font-mono">
                            {money(quotation.tax)}
                        </dd>
                        <dt className="text-slate-500">Other charges</dt>
                        <dd className="text-right font-mono">
                            {money(quotation.other_charges)}
                        </dd>
                        <dt className="font-bold">Grand Total</dt>
                        <dd className="text-right font-mono font-bold">
                            {money(quotation.total)}
                        </dd>
                    </dl>
                </div>

                {(quotation.note || quotation.terms) && (
                    <div className="mt-6 grid gap-3 border-t border-slate-200 pt-4">
                        {quotation.note && (
                            <p>
                                <span className="font-medium">Notes: </span>
                                {quotation.note}
                            </p>
                        )}
                        {quotation.terms && (
                            <p>
                                <span className="font-medium">
                                    Terms & conditions:{' '}
                                </span>
                                {quotation.terms}
                            </p>
                        )}
                    </div>
                )}

                <div className="mt-10 grid grid-cols-2 gap-8 text-center text-xs text-slate-400">
                    <p className="border-t border-slate-300 pt-2">
                        Customer Signature
                    </p>
                    <p className="border-t border-slate-300 pt-2">
                        Authorized Signature
                    </p>
                </div>
            </article>
        </main>
    );
}

Print.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Quotations', href: '/quotations' },
        { title: 'Print Quotation', href: '#' },
    ] satisfies BreadcrumbItem[],
};
