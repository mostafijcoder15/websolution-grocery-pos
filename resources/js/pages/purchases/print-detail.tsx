import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { CompanyLogo } from '@/components/company-logo';
import { Button } from '@/components/ui/button';
import { useFormatters } from '@/lib/format';
import { PAYMENT_METHOD_LABELS, type PurchasePayment } from '@/types/purchase';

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

type PrintPurchaseItem = {
    id: number;
    quantity: string | number;
    received_quantity: string | number | null;
    unit_cost: string | number | null;
    discount: string | number | null;
    tax_amount: string | number | null;
    line_total: string | number | null;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    unit?: { id: number; name: string; short_code: string | null } | null;
};

type PrintPurchase = {
    id: number;
    purchase_no: string;
    reference_no: string | null;
    purchase_date: string;
    due_date: string | null;
    note: string | null;
    subtotal: string | number | null;
    discount: string | number | null;
    tax: string | number | null;
    shipping_cost: string | number | null;
    other_charges: string | number | null;
    total: string | number | null;
    paid_amount: string | number | null;
    due_amount: string | number | null;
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
        address?: PrintAddress | null;
    } | null;
    purchase_order?: { id: number; po_no: string } | null;
    creator?: { id: number; name: string } | null;
    items?: PrintPurchaseItem[];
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

function paymentState(purchase: PrintPurchase): {
    label: string;
    badge: string;
    dot: string;
} {
    const paid = Number(purchase.paid_amount ?? 0);
    const due = Number(purchase.due_amount ?? 0);

    if (paid <= 0) {
        return {
            label: 'Unpaid',
            badge: 'bg-red-50 text-red-700',
            dot: 'bg-red-500',
        };
    }

    if (due <= 0) {
        return {
            label: 'Paid',
            badge: 'bg-emerald-50 text-emerald-700',
            dot: 'bg-emerald-500',
        };
    }

    return {
        label: 'Partially Paid',
        badge: 'bg-amber-50 text-amber-700',
        dot: 'bg-amber-500',
    };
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

function TotalRow({
    label,
    value,
    emphasis = false,
    tone,
}: {
    label: string;
    value: string;
    emphasis?: boolean;
    tone?: 'default' | 'negative' | 'positive';
}) {
    const valueTone =
        tone === 'negative'
            ? 'text-red-600'
            : tone === 'positive'
              ? 'text-emerald-600'
              : 'text-slate-800';

    return (
        <div
            className={`flex items-center justify-between gap-4 ${
                emphasis ? 'border-t border-slate-200 pt-1.5 font-semibold' : ''
            }`}
        >
            <dt className={emphasis ? 'text-slate-900' : 'text-slate-500'}>
                {label}
            </dt>
            <dd
                className={`font-mono ${
                    emphasis ? 'text-slate-900' : valueTone
                }`}
            >
                {value}
            </dd>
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
    purchase,
    payments,
}: {
    purchase: PrintPurchase;
    payments: PurchasePayment[];
}) {
    const formatters = useFormatters();
    const items = purchase.items ?? [];
    const company = purchase.company;
    const currency = company?.currency ?? formatters.context.currency;
    const state = paymentState(purchase);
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
    const supplierLines = addressLines(purchase.supplier?.address);
    const totalQuantity = items.reduce(
        (sum, item) => sum + Number(item.quantity ?? 0),
        0,
    );
    const totalReceived = items.reduce(
        (sum, item) => sum + Number(item.received_quantity ?? 0),
        0,
    );

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6 print:max-w-none print:p-0">
            <Head title={`Purchase Invoice ${purchase.purchase_no} PDF`} />
            <style>{`
                @page {
                    size: A4 portrait;
                    margin: 10mm;
                }
            `}</style>

            <div className="app-print-hidden flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/purchases/${purchase.id}`}>
                        <ArrowLeft className="size-4" /> Back to Purchase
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
                download this invoice as a PDF file.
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
                            Purchase Invoice
                        </p>
                        <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                            {purchase.purchase_no}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                            Billed {formatters.date(purchase.purchase_date)}
                        </p>
                        <span
                            className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${state.badge}`}
                        >
                            <span
                                className={`size-1.5 rounded-full ${state.dot}`}
                            />
                            {state.label}
                        </span>
                    </div>
                </header>

                <section className="grid gap-4 border-y border-slate-200 bg-slate-50/70 px-8 py-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetaItem label="Supplier">
                        <p className="font-semibold text-slate-900">
                            {purchase.supplier?.name ?? '—'}
                        </p>
                        {purchase.supplier?.contact_name && (
                            <p className="text-xs text-slate-500">
                                Attn: {purchase.supplier.contact_name}
                            </p>
                        )}
                        {supplierLines.map((line) => (
                            <p key={line} className="text-xs text-slate-500">
                                {line}
                            </p>
                        ))}
                        {(purchase.supplier?.phone ||
                            purchase.supplier?.email) && (
                            <p className="text-xs text-slate-500">
                                {[
                                    purchase.supplier?.phone,
                                    purchase.supplier?.email,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                        )}
                    </MetaItem>
                    <MetaItem label="Invoice Details">
                        <p className="font-mono font-semibold text-slate-900">
                            {purchase.reference_no ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            PO: {purchase.purchase_order?.po_no ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            Due:{' '}
                            {purchase.due_date
                                ? formatters.date(purchase.due_date)
                                : '—'}
                        </p>
                    </MetaItem>
                    <MetaItem label="Branch / Warehouse">
                        <p className="font-semibold text-slate-900">
                            {purchase.branch?.name ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            {purchase.warehouse?.name ?? '—'}
                        </p>
                    </MetaItem>
                    <MetaItem label="Created By">
                        <p className="font-semibold text-slate-900">
                            {purchase.creator?.name ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            {formatters.date(purchase.purchase_date)}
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
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Qty
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Received
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Unit Cost
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Discount
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Tax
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
                                            colSpan={8}
                                            className="px-3 py-10 text-center text-sm text-slate-500"
                                        >
                                            No items on this purchase.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((item, index) => (
                                        <tr
                                            key={item.id}
                                            className="print:break-inside-avoid"
                                        >
                                            <td className="px-3 py-2.5 text-xs text-slate-400">
                                                {index + 1}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <span className="font-medium text-slate-900">
                                                    {item.product?.name ?? '—'}
                                                </span>
                                                {(item.product?.code ||
                                                    item.product?.sku) && (
                                                    <code className="block text-[11px] text-slate-400">
                                                        {[
                                                            item.product?.code,
                                                            item.product?.sku,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                {formatters.qty(item.quantity)}
                                                {item.unit?.short_code && (
                                                    <span className="ml-1 text-[10px] text-slate-400">
                                                        {item.unit.short_code}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-slate-600">
                                                {formatters.qty(
                                                    item.received_quantity ?? 0,
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                {formatters.moneyExact(
                                                    item.unit_cost,
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-slate-600">
                                                {formatters.moneyExact(
                                                    item.discount,
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-slate-600">
                                                {formatters.moneyExact(
                                                    item.tax_amount,
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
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
                                        colSpan={2}
                                        className="px-3 py-2.5 text-right text-sm font-semibold text-slate-500"
                                    >
                                        Total quantity
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                        {formatters.qty(totalQuantity)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                        {formatters.qty(totalReceived)}
                                    </td>
                                    <td
                                        colSpan={4}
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
                    <div className="max-w-sm min-w-0 space-y-4">
                        <div>
                            <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                                Note
                            </p>
                            <p className="mt-1 text-sm text-slate-700">
                                {purchase.note || '—'}
                            </p>
                        </div>

                        {payments.length > 0 && (
                            <div>
                                <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                                    Payments
                                </p>
                                <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                                    {payments.map((payment) => (
                                        <li
                                            key={payment.id}
                                            className="flex items-baseline justify-between gap-3"
                                        >
                                            <span>
                                                {formatters.date(
                                                    payment.paid_at,
                                                )}
                                                {payment.method
                                                    ? ` · ${
                                                          PAYMENT_METHOD_LABELS[
                                                              payment.method
                                                          ] ?? payment.method
                                                      }`
                                                    : ''}
                                            </span>
                                            <span className="font-mono font-medium text-slate-800">
                                                {formatters.moneyExact(
                                                    payment.amount,
                                                )}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>

                    <dl className="w-full max-w-xs space-y-1.5 text-sm">
                        <TotalRow
                            label="Subtotal"
                            value={formatters.moneyExact(purchase.subtotal)}
                        />
                        <TotalRow
                            label="Discount"
                            value={`−${formatters.moneyExact(purchase.discount)}`}
                            tone="negative"
                        />
                        <TotalRow
                            label="Tax"
                            value={formatters.moneyExact(purchase.tax)}
                        />
                        <TotalRow
                            label="Shipping"
                            value={formatters.moneyExact(
                                purchase.shipping_cost,
                            )}
                        />
                        <TotalRow
                            label="Other Charges"
                            value={formatters.moneyExact(
                                purchase.other_charges,
                            )}
                        />
                        <TotalRow
                            label={`Grand Total (${currency.toUpperCase()})`}
                            value={formatters.moneyExact(purchase.total)}
                            emphasis
                        />
                        <TotalRow
                            label="Paid"
                            value={formatters.moneyExact(purchase.paid_amount)}
                            tone="positive"
                        />
                        <TotalRow
                            label="Balance Due"
                            value={formatters.moneyExact(purchase.due_amount)}
                            tone={
                                Number(purchase.due_amount ?? 0) > 0
                                    ? 'negative'
                                    : 'positive'
                            }
                            emphasis
                        />
                    </dl>
                </section>

                <section className="grid grid-cols-3 gap-8 px-8 pt-4 pb-8">
                    <SignatureBlock
                        title="Prepared By"
                        name={purchase.creator?.name}
                    />
                    <SignatureBlock title="Received By" />
                    <SignatureBlock title="Authorized By" />
                </section>

                <footer className="border-t border-slate-100 px-8 py-3 text-center text-[10px] text-slate-400">
                    {[
                        company?.name,
                        purchase.purchase_no,
                        purchase.reference_no,
                    ]
                        .filter(Boolean)
                        .join(' · ')}{' '}
                    · This document confirms the purchase of the items listed
                    above.
                </footer>
            </article>
        </main>
    );
}

// The print page is a standalone document: no app sidebar or header should be
// rendered here, and none of it can leak into the printed sheet.
PrintDetail.layout = () => null;
