import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { CompanyLogo } from '@/components/company-logo';
import { Button } from '@/components/ui/button';
import { useFormatters } from '@/lib/format';

type PrintAddress = {
    address_line_1?: string | null;
    address_line_2?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
};

type PrintCompany = {
    id: number;
    name: string;
    legal_name?: string | null;
    email?: string | null;
    phone?: string | null;
    website?: string | null;
    vat_number?: string | null;
    tax_id?: string | null;
    logo?: string | null;
    currency?: string | null;
    address?: PrintAddress | null;
};

type PrintReturnItem = {
    id: number;
    quantity: string | number;
    unit_cost: string | number | null;
    line_total: string | number | null;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    batch?: { id: number; batch_no: string } | null;
};

type PrintReturn = {
    id: number;
    return_no: string;
    return_date: string;
    reason: string | null;
    subtotal: string | number | null;
    tax: string | number | null;
    total: string | number | null;
    refund_amount: string | number | null;
    status: string;
    company?: PrintCompany | null;
    branch?: {
        id: number;
        name: string;
        address?: string | null;
        phone?: string | null;
    } | null;
    warehouse?: { id: number; name: string } | null;
    supplier?: {
        id: number;
        name: string;
        contact_name?: string | null;
        phone?: string | null;
        email?: string | null;
    } | null;
    purchase?: {
        id: number;
        purchase_no: string;
        purchase_date?: string | null;
    } | null;
    creator?: { id: number; name: string } | null;
    items?: PrintReturnItem[];
};

const STATUS_LABELS: Record<string, string> = {
    draft: 'Draft',
    completed: 'Completed',
    cancelled: 'Cancelled',
};

function addressLines(address: PrintAddress | null | undefined): string[] {
    if (!address) {
        return [];
    }

    const cityLine = [address.city, address.state, address.postal_code]
        .filter((part) => part && String(part).trim() !== '')
        .join(', ');

    return [
        address.address_line_1,
        address.address_line_2,
        cityLine,
        address.country,
    ].filter((part): part is string =>
        Boolean(part && String(part).trim() !== ''),
    );
}

function MetaItem({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                {label}
            </p>
            <div className="mt-1 text-sm text-slate-800">{children}</div>
        </div>
    );
}

function SignatureBlock({
    title,
    name,
}: {
    title: string;
    name?: string | null;
}) {
    return (
        <div className="flex flex-col justify-end">
            <div className="h-14" />
            <div className="border-t border-slate-400 pt-2 text-center">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-700 uppercase">
                    {title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                    {name ?? 'Name & Signature'}
                </p>
                <p className="mt-2 text-[11px] text-slate-400">
                    Date: {'\u00a0'.repeat(2)}______________
                </p>
            </div>
        </div>
    );
}

export default function PrintDetail({
    return: purchaseReturn,
}: {
    return: PrintReturn;
}) {
    const formatters = useFormatters();
    const items = purchaseReturn.items ?? [];
    const company = purchaseReturn.company;
    const currency = company?.currency ?? formatters.context.currency;
    const completed = purchaseReturn.status === 'completed';
    const autoPrint = useRef(
        typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('print') === '1',
    );

    useEffect(() => {
        if (!autoPrint.current) {
            return;
        }

        autoPrint.current = false;
        const timer = window.setTimeout(() => window.print(), 250);

        return () => window.clearTimeout(timer);
    }, []);

    const companyLines = addressLines(company?.address);
    const totalQuantity = items.reduce(
        (sum, item) => sum + Number(item.quantity ?? 0),
        0,
    );

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6 print:max-w-none print:p-0">
            <Head title={`Purchase Return ${purchaseReturn.return_no} PDF`} />
            <style>{`
                @page {
                    size: A4 portrait;
                    margin: 10mm;
                }
            `}</style>

            <div className="app-print-hidden flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/purchase-returns/${purchaseReturn.id}`}>
                        <ArrowLeft className="size-4" /> Back to Return
                    </Link>
                </Button>
                <Button
                    size="sm"
                    className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    onClick={() => window.print()}
                >
                    <Printer className="size-4" /> Print / Save PDF
                </Button>
            </div>

            <p className="w-full text-center text-xs text-slate-400 print:hidden">
                Choose “Save as PDF” as the destination in the print dialog to
                download this return as a PDF file.
            </p>

            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:rounded-none print:border-0 print:shadow-none">
                <div className="h-1.5 bg-[#1b5bb5]" />

                <header className="flex flex-wrap items-start justify-between gap-6 px-8 pt-7 pb-5">
                    <div className="flex min-w-0 items-start gap-3">
                        <CompanyLogo
                            name={company?.name}
                            logo={company?.logo}
                            size="lg"
                            className="rounded-lg"
                        />
                        <div className="min-w-0">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {company?.name ?? 'Company'}
                            </h1>
                            {company?.legal_name && (
                                <p className="text-xs text-slate-500">
                                    {company.legal_name}
                                </p>
                            )}
                            <div className="mt-1.5 space-y-0.5 text-xs text-slate-500">
                                {companyLines.map((line) => (
                                    <p key={line}>{line}</p>
                                ))}
                                {(company?.phone || company?.email) && (
                                    <p>
                                        {[company?.phone, company?.email]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </p>
                                )}
                                {(company?.vat_number || company?.tax_id) && (
                                    <p>
                                        VAT/Tax No:{' '}
                                        {company?.vat_number ?? company?.tax_id}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="text-right">
                        <p className="text-[11px] font-bold tracking-[0.22em] text-[#1b5bb5] uppercase">
                            Purchase Return
                        </p>
                        <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                            {purchaseReturn.return_no}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                            Returned{' '}
                            {formatters.date(purchaseReturn.return_date)}
                        </p>
                        <span
                            className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                completed
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : purchaseReturn.status === 'cancelled'
                                      ? 'bg-red-50 text-red-700'
                                      : 'bg-slate-100 text-slate-600'
                            }`}
                        >
                            <span
                                className={`size-1.5 rounded-full ${
                                    completed
                                        ? 'bg-emerald-500'
                                        : purchaseReturn.status === 'cancelled'
                                          ? 'bg-red-500'
                                          : 'bg-slate-400'
                                }`}
                            />
                            {STATUS_LABELS[purchaseReturn.status] ??
                                purchaseReturn.status}
                        </span>
                    </div>
                </header>

                <section className="grid gap-4 border-y border-slate-200 bg-slate-50/70 px-8 py-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetaItem label="Supplier">
                        <p className="font-semibold text-slate-900">
                            {purchaseReturn.supplier?.name ?? '—'}
                        </p>
                        {(purchaseReturn.supplier?.phone ||
                            purchaseReturn.supplier?.email) && (
                            <p className="text-xs text-slate-500">
                                {[
                                    purchaseReturn.supplier?.phone,
                                    purchaseReturn.supplier?.email,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                        )}
                    </MetaItem>
                    <MetaItem label="Purchase">
                        <p className="font-mono font-semibold text-slate-900">
                            {purchaseReturn.purchase?.purchase_no ?? '—'}
                        </p>
                        {purchaseReturn.purchase?.purchase_date && (
                            <p className="text-xs text-slate-500">
                                {formatters.date(
                                    purchaseReturn.purchase.purchase_date,
                                )}
                            </p>
                        )}
                    </MetaItem>
                    <MetaItem label="Branch / Warehouse">
                        <p className="font-semibold text-slate-900">
                            {purchaseReturn.branch?.name ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            {purchaseReturn.warehouse?.name ?? '—'}
                        </p>
                    </MetaItem>
                    <MetaItem label="Created By">
                        <p className="font-semibold text-slate-900">
                            {purchaseReturn.creator?.name ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            {formatters.date(purchaseReturn.return_date)}
                        </p>
                    </MetaItem>
                </section>

                <section className="px-8 py-5">
                    <div className="overflow-hidden rounded-xl border border-slate-200 print:rounded-none">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-[#1b5bb5] text-left text-[10px] font-semibold tracking-[0.08em] text-white/90 uppercase">
                                    <th className="w-8 px-3 py-2.5 font-semibold">
                                        #
                                    </th>
                                    <th className="px-3 py-2.5 font-semibold">
                                        Product
                                    </th>
                                    <th className="px-3 py-2.5 font-semibold">
                                        Batch
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Qty
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Unit Cost
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Amount
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                                {items.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-3 py-10 text-center text-sm text-slate-500"
                                        >
                                            No items were returned.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((item, index) => (
                                        <tr key={item.id}>
                                            <td className="px-3 py-2.5 text-xs text-slate-400">
                                                {index + 1}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <span className="font-medium text-slate-900">
                                                    {item.product?.name ?? '—'}
                                                </span>
                                                {item.product?.code && (
                                                    <code className="block text-[11px] text-slate-400">
                                                        {item.product.code}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">
                                                {item.batch?.batch_no ?? '—'}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                {formatters.qty(item.quantity)}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                {formatters.moneyExact(
                                                    item.unit_cost,
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap">
                                                {formatters.moneyExact(
                                                    item.line_total,
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                            <tfoot className="border-t border-slate-200 bg-slate-50/70">
                                <tr>
                                    <td
                                        colSpan={3}
                                        className="px-3 py-2.5 text-right text-sm font-semibold text-slate-500"
                                    >
                                        Total quantity
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                        {formatters.qty(totalQuantity)}
                                    </td>
                                    <td
                                        colSpan={2}
                                        className="px-3 py-2.5 text-right text-[11px] text-slate-400"
                                    >
                                        {items.length} line
                                        {items.length === 1 ? '' : 's'}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </section>

                <section className="flex flex-wrap items-start justify-between gap-6 px-8 pb-5">
                    <div className="max-w-sm min-w-0">
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                            Reason
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                            {purchaseReturn.reason || '—'}
                        </p>
                    </div>
                    <dl className="w-full max-w-xs space-y-1.5 text-sm">
                        <div className="flex items-center justify-between gap-4">
                            <dt className="text-slate-500">Subtotal</dt>
                            <dd className="font-mono text-slate-800">
                                {formatters.moneyExact(purchaseReturn.subtotal)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                            <dt className="text-slate-500">Tax</dt>
                            <dd className="font-mono text-slate-800">
                                {formatters.moneyExact(purchaseReturn.tax)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-1.5 font-semibold">
                            <dt className="text-slate-900">
                                Total ({currency})
                            </dt>
                            <dd className="font-mono text-slate-900">
                                {formatters.moneyExact(purchaseReturn.total)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                            <dt className="text-slate-500">Cash Refund</dt>
                            <dd className="font-mono text-slate-800">
                                {formatters.moneyExact(
                                    purchaseReturn.refund_amount,
                                )}
                            </dd>
                        </div>
                    </dl>
                </section>

                <section className="grid grid-cols-3 gap-8 px-8 pt-4 pb-8">
                    <SignatureBlock
                        title="Prepared By"
                        name={purchaseReturn.creator?.name}
                    />
                    <SignatureBlock title="Returned By" />
                    <SignatureBlock title="Received By Supplier" />
                </section>

                <footer className="border-t border-slate-100 px-8 py-3 text-center text-[10px] text-slate-400">
                    {[
                        company?.name,
                        purchaseReturn.return_no,
                        purchaseReturn.purchase?.purchase_no,
                    ]
                        .filter(Boolean)
                        .join(' · ')}{' '}
                    · This document confirms the return of the items listed
                    above.
                </footer>
            </article>
        </main>
    );
}

// The print page is a standalone document: no app sidebar or header should be
// rendered here, and none of it can leak into the printed sheet.
PrintDetail.layout = () => null;
