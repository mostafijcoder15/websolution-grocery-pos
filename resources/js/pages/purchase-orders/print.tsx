import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, MapPin, Printer, ReceiptText, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { CompanyLogo } from '@/components/company-logo';
import { Button } from '@/components/ui/button';
import { useFormatters } from '@/lib/format';
import type { PurchaseOrderStatus } from '@/types/purchase-order';

type PrintAddress = {
    address_line_1?: string | null;
    address_line_2?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
};

type PrintPurchaseOrder = {
    id: number;
    po_no: string;
    order_date: string;
    expected_date: string | null;
    status: PurchaseOrderStatus;
    subtotal: string | number | null;
    discount: string | number | null;
    tax: string | number | null;
    total: string | number | null;
    note: string | null;
    created_at: string;
    company?: {
        id: number;
        name: string;
        legal_name?: string | null;
        phone?: string | null;
        email?: string | null;
        website?: string | null;
        vat_number?: string | null;
        tax_id?: string | null;
        logo?: string | null;
        currency?: string | null;
        address?: PrintAddress | null;
    } | null;
    branch?: {
        id: number;
        name: string;
        code?: string | null;
        address?: string | null;
        phone?: string | null;
    } | null;
    supplier?: {
        id: number;
        name: string;
        contact_name?: string | null;
        phone?: string | null;
        email?: string | null;
        tax_id?: string | null;
        address?: PrintAddress | null;
    } | null;
    creator?: { id: number; name: string } | null;
    approver?: { id: number; name: string } | null;
    items?: {
        id: number;
        product_id?: number;
        quantity: string | number;
        received_quantity: string | number | null;
        unit_cost: string | number | null;
        line_total: string | number | null;
        product?: {
            id: number;
            name: string;
            code: string;
            sku: string | null;
        } | null;
    }[];
};

const STATUS_STYLES: Record<
    PurchaseOrderStatus,
    { label: string; badge: string; dot: string }
> = {
    draft: {
        label: 'Draft',
        badge: 'bg-slate-100 text-slate-600',
        dot: 'bg-slate-400',
    },
    sent: {
        label: 'Sent',
        badge: 'bg-blue-50 text-blue-700',
        dot: 'bg-blue-500',
    },
    confirmed: {
        label: 'Confirmed',
        badge: 'bg-emerald-50 text-emerald-700',
        dot: 'bg-emerald-500',
    },
    partially_received: {
        label: 'Partially Received',
        badge: 'bg-amber-50 text-amber-700',
        dot: 'bg-amber-500',
    },
    received: {
        label: 'Received',
        badge: 'bg-teal-50 text-teal-700',
        dot: 'bg-teal-500',
    },
    cancelled: {
        label: 'Cancelled',
        badge: 'bg-red-50 text-red-700',
        dot: 'bg-red-500',
    },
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

function InfoBlock({
    icon,
    label,
    children,
}: {
    icon: ReactNode;
    label: string;
    children: ReactNode;
}) {
    return (
        <div className="min-w-0">
            <div className="flex items-center gap-1.5">
                <span className="text-[#1b5bb5]">{icon}</span>
                <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                    {label}
                </p>
            </div>
            <div className="mt-1.5 space-y-0.5 text-xs leading-5 text-slate-600">
                {children}
            </div>
        </div>
    );
}

function SignatureBlock({
    title,
    name,
    date,
}: {
    title: string;
    name?: string | null;
    date?: string;
}) {
    return (
        <div className="flex flex-col">
            <div className="h-14 print:h-10" />
            <div className="border-t border-slate-400 pt-2">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
                    {title}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-800">
                    {name ?? 'Name & Signature'}
                </p>
                <p className="mt-1.5 text-[10px] text-slate-400">
                    Date: {date ?? '________________'}
                </p>
            </div>
        </div>
    );
}

export default function Print({ order }: { order: PrintPurchaseOrder }) {
    const formatters = useFormatters();
    const items = order.items ?? [];
    const status = STATUS_STYLES[order.status];
    const company = order.company;
    const branch = order.branch;
    const supplier = order.supplier;
    const currency = company?.currency ?? formatters.context.currency;

    const totalQuantity = items.reduce(
        (sum, item) => sum + Number(item.quantity ?? 0),
        0,
    );

    const companyLines = addressLines(company?.address);
    const supplierLines = addressLines(supplier?.address);

    const footerParts = [
        company?.name,
        order.po_no,
        formatters.dateTime(order.created_at)
            ? `Generated ${formatters.dateTime(order.created_at)}`
            : null,
        'Thank you for your supply partnership.',
    ].filter(Boolean);

    return (
        <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-1 flex-col gap-4 bg-slate-100 p-4 sm:p-6 print:min-h-0 print:max-w-none print:gap-0 print:bg-white print:p-0">
            <Head title={`Print ${order.po_no}`} />
            <style>{`
                @page {
                    size: A4 portrait;
                    margin: 0;
                }
            `}</style>
            <div className="app-print-hidden flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/purchase-orders/${order.id}`}>
                        <ArrowLeft className="size-4" /> Back to Order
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

            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:mx-0 print:w-full print:rounded-none print:border-0 print:shadow-none">
                <div className="h-1.5 bg-[#1b5bb5]" />

                <header className="flex flex-wrap items-start justify-between gap-6 px-5 pt-7 pb-5 sm:px-8 print:px-8 print:pt-9 print:pb-4">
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
                                {company?.phone && <p>{company.phone}</p>}
                                {company?.email && <p>{company.email}</p>}
                                {company?.website && <p>{company.website}</p>}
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
                            Purchase Order
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-900">
                            {order.po_no}
                        </p>
                        <span
                            className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${status.badge}`}
                        >
                            <span
                                className={`size-1.5 rounded-full ${status.dot}`}
                            />
                            {status.label}
                        </span>
                        <p className="mt-2 text-xs text-slate-500">
                            Issued {formatters.date(order.order_date)}
                        </p>
                        <p className="text-xs text-slate-500">
                            Expected{' '}
                            {order.expected_date
                                ? formatters.date(order.expected_date)
                                : '—'}
                        </p>
                    </div>
                </header>

                <section className="grid gap-5 border-y border-slate-200 bg-slate-50/70 px-5 py-4 sm:grid-cols-2 sm:px-8 print:gap-4 print:px-8 print:py-3">
                    <InfoBlock
                        icon={<Truck className="size-3.5" />}
                        label="Supplier"
                    >
                        <p className="text-sm font-semibold text-slate-900">
                            {supplier?.name ?? '—'}
                        </p>
                        {supplier?.contact_name && (
                            <p>Attn: {supplier.contact_name}</p>
                        )}
                        {supplierLines.map((line) => (
                            <p key={line}>{line}</p>
                        ))}
                        {supplier?.phone && <p>{supplier.phone}</p>}
                        {supplier?.email && <p>{supplier.email}</p>}
                        {supplier?.tax_id && <p>Tax ID: {supplier.tax_id}</p>}
                    </InfoBlock>

                    <InfoBlock
                        icon={<MapPin className="size-3.5" />}
                        label="Deliver To"
                    >
                        <p className="text-sm font-semibold text-slate-900">
                            {branch?.name ?? '—'}
                        </p>
                        {branch?.code && (
                            <p className="font-mono text-[11px] text-slate-400">
                                {branch.code}
                            </p>
                        )}
                        {branch?.address && <p>{branch.address}</p>}
                        {branch?.phone && <p>{branch.phone}</p>}
                    </InfoBlock>
                </section>

                <section className="px-5 py-5 sm:px-8 print:px-8 print:py-3">
                    <div className="overflow-hidden rounded-xl border border-slate-200 print:rounded-none">
                        <table className="w-full text-sm print:text-[12px]">
                            <thead>
                                <tr className="bg-[#1b5bb5] text-left text-[10px] font-semibold tracking-[0.08em] text-white/90 uppercase">
                                    <th className="w-8 px-3 py-2.5 font-semibold">
                                        #
                                    </th>
                                    <th className="px-3 py-2.5 font-semibold">
                                        Item
                                    </th>
                                    <th className="w-20 px-3 py-2.5 text-right font-semibold">
                                        Qty
                                    </th>
                                    <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                        Unit Price
                                    </th>
                                    <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                        Amount
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                                {items.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-3 py-8 text-center text-sm text-slate-400"
                                        >
                                            No line items on this order.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((item, index) => {
                                        const quantity = Number(
                                            item.quantity ?? 0,
                                        );
                                        const received = Number(
                                            item.received_quantity ?? 0,
                                        );
                                        const lineTotal =
                                            item.line_total != null
                                                ? Number(item.line_total)
                                                : quantity *
                                                  Number(item.unit_cost ?? 0);

                                        return (
                                            <tr
                                                key={item.id}
                                                className="print:break-inside-avoid"
                                            >
                                                <td className="px-3 py-2.5 text-xs text-slate-400">
                                                    {index + 1}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <span className="font-medium text-slate-900">
                                                        {item.product?.name ??
                                                            `#${item.product_id ?? ''}`}
                                                    </span>
                                                    {(item.product?.code ||
                                                        item.product?.sku) && (
                                                        <span className="block text-[11px] text-slate-400">
                                                            {[
                                                                item.product
                                                                    ?.code,
                                                                item.product
                                                                    ?.sku,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(' · ')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                    {formatters.qty(
                                                        item.quantity,
                                                    )}
                                                    {received > 0 && (
                                                        <span className="block text-[10px] text-emerald-600">
                                                            {formatters.qty(
                                                                received,
                                                            )}{' '}
                                                            received
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                    {formatters.moneyExact(
                                                        item.unit_cost,
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                                    {formatters.moneyExact(
                                                        lineTotal,
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-400">
                        {items.length} line{items.length === 1 ? '' : 's'} ·{' '}
                        {formatters.qty(totalQuantity)} unit
                        {totalQuantity === 1 ? '' : 's'} ordered
                    </p>
                </section>

                <section className="grid gap-5 px-5 pb-6 sm:grid-cols-[minmax(0,1fr)_260px] sm:px-8 print:break-inside-avoid print:grid-cols-[minmax(0,1fr)_250px] print:gap-4 print:px-8 print:pb-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                        <div className="flex items-center gap-1.5">
                            <ReceiptText className="size-3.5 text-[#1b5bb5]" />
                            <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                                Notes & Terms
                            </p>
                        </div>
                        {order.note && (
                            <p className="mt-1.5 text-xs leading-5 whitespace-pre-line text-slate-700">
                                {order.note}
                            </p>
                        )}
                        <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] leading-5 text-slate-500">
                            <li>
                                Please supply the items listed above in the
                                quantities and at the prices stated.
                            </li>
                            <li>
                                Quote PO number{' '}
                                <span className="font-mono font-semibold text-slate-700">
                                    {order.po_no}
                                </span>{' '}
                                on all delivery documents and invoices.
                            </li>
                            <li>
                                Deliver to{' '}
                                <span className="font-semibold text-slate-700">
                                    {branch?.name ?? 'the branch above'}
                                </span>{' '}
                                unless arranged otherwise.
                            </li>
                        </ul>
                    </div>

                    <div>
                        <div className="overflow-hidden rounded-xl border border-slate-200">
                            <dl className="space-y-1.5 px-4 py-3 text-xs">
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-slate-500">Subtotal</dt>
                                    <dd className="font-mono font-medium text-slate-700">
                                        {formatters.moneyExact(order.subtotal)}
                                    </dd>
                                </div>
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-slate-500">Discount</dt>
                                    <dd className="font-mono font-medium text-emerald-600">
                                        −{formatters.moneyExact(order.discount)}
                                    </dd>
                                </div>
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-slate-500">Tax</dt>
                                    <dd className="font-mono font-medium text-slate-700">
                                        +{formatters.moneyExact(order.tax)}
                                    </dd>
                                </div>
                            </dl>
                            <div className="flex items-baseline justify-between gap-3 bg-[#1b5bb5] px-4 py-3 text-white">
                                <span className="text-sm font-semibold">
                                    Total
                                </span>
                                <span className="font-mono text-lg font-bold">
                                    {formatters.moneyExact(order.total)}
                                </span>
                            </div>
                        </div>
                        <p className="mt-1 text-right text-[10px] text-slate-400">
                            All amounts in {currency.toUpperCase()}
                        </p>
                    </div>
                </section>

                <section className="border-t border-slate-200 px-5 py-6 sm:px-8 print:break-inside-avoid print:px-8 print:py-4">
                    <div className="grid gap-8 sm:grid-cols-3 print:gap-6">
                        <SignatureBlock
                            title="Prepared By"
                            name={order.creator?.name}
                            date={formatters.date(order.order_date)}
                        />
                        <SignatureBlock
                            title="Approved By"
                            name={order.approver?.name}
                        />
                        <SignatureBlock title="Supplier Acknowledgement" />
                    </div>
                </section>

                <footer className="border-t border-slate-100 px-5 py-3 text-center text-[10px] text-slate-400 sm:px-8 print:px-8 print:pt-2 print:pb-5">
                    {footerParts.join(' · ')}
                </footer>
            </article>
        </main>
    );
}

// The print page is a standalone document: no app sidebar or header should be
// rendered here, and none of it can leak into the printed sheet.
Print.layout = () => null;
