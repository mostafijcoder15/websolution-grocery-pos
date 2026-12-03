import type { ReactNode } from 'react';
import { CompanyLogo } from '@/components/company-logo';
import { StatusDot } from '@/components/ui/list-card';
import { useFormatters } from '@/lib/format';
import type { CompanyAddress } from '@/types/company';
import type { PurchaseReturn } from '@/types/purchase';

type StatusDisplay = {
    label: string;
    dotClassName: string;
    textClassName: string;
};

function addressLines(address: CompanyAddress | null | undefined): string[] {
    if (!address) {
        return [];
    }

    const cityLine = [address.city, address.state, address.postal_code]
        .filter(Boolean)
        .join(', ');

    return [
        address.address_line_1,
        address.address_line_2,
        cityLine,
        address.country,
    ].filter((part): part is string => Boolean(part && part.trim() !== ''));
}

function statusDisplay(status: string): StatusDisplay {
    if (status === 'completed') {
        return {
            label: 'Completed',
            dotClassName: 'bg-emerald-500',
            textClassName: 'text-emerald-700',
        };
    }

    if (status === 'cancelled') {
        return {
            label: 'Cancelled',
            dotClassName: 'bg-red-500',
            textClassName: 'text-red-700',
        };
    }

    return {
        label: status,
        dotClassName: 'bg-slate-400',
        textClassName: 'text-slate-600',
    };
}

function MetaItem({ label, children }: { label: string; children: ReactNode }) {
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
}: {
    label: string;
    value: string;
    emphasis?: boolean;
}) {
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
                    emphasis ? 'text-slate-900' : 'text-slate-800'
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
            <div className="border-t border-slate-300 pt-2 text-center">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-700 uppercase">
                    {title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                    {name ?? 'Name & Signature'}
                </p>
                <p className="mt-2 text-[11px] text-slate-400">
                    Date: ______________
                </p>
            </div>
        </div>
    );
}

/**
 * Printable purchase return document. The screen page and the PDF/print page
 * both render this, so the two outputs cannot drift apart.
 */
export function PurchaseReturnDocument({
    purchaseReturn,
}: {
    purchaseReturn: PurchaseReturn;
}) {
    const formatters = useFormatters();
    const items = purchaseReturn.items ?? [];
    const company = purchaseReturn.company;
    const supplier = purchaseReturn.supplier;
    const cancelled = purchaseReturn.status === 'cancelled';
    const status = statusDisplay(purchaseReturn.status);

    const subtotal = Number(purchaseReturn.subtotal ?? 0);
    const tax = Number(purchaseReturn.tax ?? 0);
    const total = Number(purchaseReturn.total ?? 0);
    const refund = Number(purchaseReturn.refund_amount ?? 0);
    const netDueReduction = Math.round((total - refund) * 100) / 100;

    const totalQuantity = items.reduce(
        (sum, item) => sum + Number(item.quantity ?? 0),
        0,
    );

    const companyLines = addressLines(company?.address);
    const supplierLines = addressLines(supplier?.address);
    const companyContact = [company?.phone, company?.email]
        .filter(Boolean)
        .join(' · ');

    return (
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:rounded-none print:border-0 print:shadow-none">
            <div className="h-1.5 bg-[#1b5bb5]" />

            <header className="flex flex-wrap items-start justify-between gap-6 px-8 pt-8 pb-6">
                <div className="flex min-w-0 items-start gap-4">
                    <CompanyLogo
                        name={company?.name}
                        logo={company?.logo}
                        size="lg"
                    />
                    <div className="min-w-0">
                        <h1 className="text-xl font-bold text-slate-900">
                            {company?.legal_name || company?.name || 'Company'}
                        </h1>
                        {companyLines.length > 0 && (
                            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                                {companyLines.join(', ')}
                            </p>
                        )}
                        {companyContact && (
                            <p className="mt-0.5 text-xs text-slate-500">
                                {companyContact}
                            </p>
                        )}
                        {(company?.vat_number || company?.tax_id) && (
                            <p className="mt-0.5 text-xs text-slate-500">
                                {company?.vat_number
                                    ? `VAT: ${company.vat_number}`
                                    : `Tax ID: ${company?.tax_id}`}
                            </p>
                        )}
                    </div>
                </div>

                <div className="text-right">
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-[#1b5bb5] uppercase">
                        Purchase Return
                    </p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                        {purchaseReturn.return_no}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                        Returned {formatters.date(purchaseReturn.return_date)}
                    </p>
                    <div className="mt-2 flex justify-end">
                        <StatusDot
                            dotClassName={status.dotClassName}
                            textClassName={status.textClassName}
                        >
                            {status.label}
                        </StatusDot>
                    </div>
                </div>
            </header>

            {cancelled && (
                <div className="border-y border-red-100 bg-red-50 px-8 py-2.5 text-xs font-medium text-red-700">
                    This return was cancelled. Its stock, totals and supplier
                    dues were reversed.
                </div>
            )}

            <section className="grid grid-cols-1 gap-x-8 gap-y-5 border-y border-slate-200 bg-slate-50/70 px-8 py-5 sm:grid-cols-2 lg:grid-cols-3">
                <MetaItem label="Supplier">
                    <p className="font-semibold text-slate-900">
                        {supplier?.name ?? '—'}
                    </p>
                    {supplier?.contact_name && (
                        <p className="text-xs text-slate-500">
                            Attn: {supplier.contact_name}
                        </p>
                    )}
                    {supplierLines.length > 0 && (
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                            {supplierLines.join(', ')}
                        </p>
                    )}
                    {supplier?.phone && (
                        <p className="text-xs text-slate-500">
                            {supplier.phone}
                        </p>
                    )}
                </MetaItem>

                <MetaItem label="Return Details">
                    <p>
                        Return Date:{' '}
                        <span className="font-medium">
                            {formatters.date(purchaseReturn.return_date)}
                        </span>
                    </p>
                    <p className="text-xs text-slate-500">
                        Against Purchase{' '}
                        <span className="font-mono font-medium text-slate-700">
                            {purchaseReturn.purchase?.purchase_no ?? '—'}
                        </span>
                        {purchaseReturn.purchase?.purchase_date && (
                            <>
                                {' '}
                                ·{' '}
                                {formatters.date(
                                    purchaseReturn.purchase.purchase_date,
                                )}
                            </>
                        )}
                    </p>
                </MetaItem>

                <MetaItem label="Branch / Warehouse">
                    <p className="font-medium text-slate-900">
                        {purchaseReturn.branch?.name ?? '—'}
                    </p>
                    {purchaseReturn.branch?.address && (
                        <p className="text-xs text-slate-500">
                            {purchaseReturn.branch.address}
                        </p>
                    )}
                    <p className="text-xs text-slate-500">
                        Warehouse: {purchaseReturn.warehouse?.name ?? '—'}
                    </p>
                </MetaItem>
            </section>

            <section className="px-8 py-5">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse text-sm">
                        <thead>
                            <tr className="bg-[#1b5bb5] text-left text-[10px] font-semibold tracking-[0.08em] text-white/90 uppercase">
                                <th className="w-8 px-3 py-2.5 font-semibold">
                                    #
                                </th>
                                <th className="px-3 py-2.5 font-semibold">
                                    Item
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
                                    Tax %
                                </th>
                                <th className="px-3 py-2.5 text-right font-semibold">
                                    Amount
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {items.map((item, index) => (
                                <tr key={item.id} className="align-top">
                                    <td className="px-3 py-2.5 text-slate-400">
                                        {index + 1}
                                    </td>
                                    <td className="px-3 py-2.5">
                                        <p className="font-medium text-slate-900">
                                            {item.product?.name ?? '—'}
                                        </p>
                                        <p className="font-mono text-[11px] text-slate-400">
                                            {item.product?.code ?? ''}
                                            {item.product?.sku
                                                ? ` · ${item.product.sku}`
                                                : ''}
                                        </p>
                                        {item.reason && (
                                            <p className="mt-0.5 text-[11px] text-slate-500">
                                                Reason: {item.reason}
                                            </p>
                                        )}
                                    </td>
                                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                                        {item.batch?.batch_no ?? '—'}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                        {formatters.qty(item.quantity)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                        {formatters.moneyExact(item.unit_cost)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-slate-600">
                                        {formatters.percent(item.tax_rate, 2)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                        {formatters.moneyExact(item.line_total)}
                                    </td>
                                </tr>
                            ))}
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
                                <td colSpan={3} />
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </section>

            <section className="grid grid-cols-1 gap-8 px-8 pb-6 sm:grid-cols-2">
                <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                        Reason
                    </p>
                    <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-slate-700">
                        {purchaseReturn.reason || 'No reason recorded.'}
                    </p>
                </div>

                <dl className="ml-auto w-full max-w-xs space-y-2 text-sm">
                    <TotalRow
                        label="Subtotal"
                        value={formatters.moneyExact(subtotal)}
                    />
                    <TotalRow label="Tax" value={formatters.moneyExact(tax)} />
                    <TotalRow
                        label={`Return Total (${formatters.context.currency})`}
                        value={formatters.moneyExact(total)}
                        emphasis
                    />
                    <TotalRow
                        label="Cash Refund"
                        value={formatters.moneyExact(refund)}
                    />
                    <TotalRow
                        label="Supplier Due Reduction"
                        value={formatters.moneyExact(netDueReduction)}
                        emphasis
                    />
                </dl>
            </section>

            <section className="hidden grid-cols-1 gap-8 px-8 pt-4 pb-8 sm:grid-cols-3 print:grid">
                <SignatureBlock
                    title="Prepared By"
                    name={purchaseReturn.creator?.name}
                />
                <SignatureBlock title="Returned By" />
                <SignatureBlock title="Received By (Supplier)" />
            </section>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-8 py-3 text-[11px] text-slate-400">
                <span>
                    Goods returned against purchase{' '}
                    {purchaseReturn.purchase?.purchase_no ?? '—'}.
                </span>
            </footer>
        </article>
    );
}
