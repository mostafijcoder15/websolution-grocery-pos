import { Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';

type PrintAddress = {
    address_line_1?: string | null;
    address_line_2?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
};

type PrintReceiving = {
    id: number;
    received_date: string;
    status: 'in_progress' | 'completed';
    note: string | null;
    company?: {
        id: number;
        name: string;
        legal_name?: string | null;
        phone?: string | null;
        email?: string | null;
        vat_number?: string | null;
        tax_id?: string | null;
        address?: PrintAddress | null;
    } | null;
    branch?: {
        id: number;
        name: string;
        address?: string | null;
        phone?: string | null;
    } | null;
    warehouse?: { id: number; name: string } | null;
    purchase?: {
        id: number;
        purchase_no: string;
        purchase_date?: string | null;
        supplier?: {
            id: number;
            name: string;
            phone?: string | null;
            email?: string | null;
        } | null;
    } | null;
    received_by_user?: { id: number; name: string } | null;
    receivedBy?: { id: number; name: string } | null;
    items?: {
        id: number;
        received_quantity: string | number;
        unit_cost: string | number | null;
        product?: {
            id: number;
            name: string;
            code: string;
            sku: string | null;
        } | null;
        batch?: {
            id: number;
            batch_no: string;
            expiry_date: string | null;
        } | null;
        purchase_item?: {
            id: number;
            unit?: { id: number; name: string; short_code: string } | null;
        } | null;
    }[];
};

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
});

function formatDate(value: string | null | undefined): string {
    if (!value) {
        return '—';
    }

    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime()) ? '—' : dateFormatter.format(parsed);
}

function quantity(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
    });
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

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
            <div className="h-16" />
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

export default function Print({ receiving }: { receiving: PrintReceiving }) {
    const items = receiving.items ?? [];
    const supplier = receiving.purchase?.supplier;
    const receiver = receiving.receivedBy ?? receiving.received_by_user;
    const completed = receiving.status === 'completed';

    const totalQuantity = items.reduce(
        (sum, item) => sum + Number(item.received_quantity ?? 0),
        0,
    );
    const totalCost = items.reduce(
        (sum, item) =>
            sum +
            Number(item.received_quantity ?? 0) * Number(item.unit_cost ?? 0),
        0,
    );

    const companyLines = addressLines(receiving.company?.address);
    const documentNo = `GRN-${String(receiving.id).padStart(4, '0')}`;

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6 print:max-w-none print:p-0">
            <div className="flex items-center gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/purchase-receivings/${receiving.id}`}>
                        <ArrowLeft className="size-4" /> Back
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

            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
                <div className="h-1.5 bg-[#1b5bb5]" />

                <header className="flex flex-wrap items-start justify-between gap-6 px-8 pt-7 pb-5">
                    <div className="min-w-0">
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                            {receiving.company?.name ?? 'Company'}
                        </h1>
                        {receiving.company?.legal_name && (
                            <p className="text-xs text-slate-500">
                                {receiving.company.legal_name}
                            </p>
                        )}
                        <div className="mt-2 space-y-0.5 text-xs text-slate-500">
                            {companyLines.map((line) => (
                                <p key={line}>{line}</p>
                            ))}
                            {(receiving.company?.phone ||
                                receiving.company?.email) && (
                                <p>
                                    {[
                                        receiving.company?.phone,
                                        receiving.company?.email,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </p>
                            )}
                            {(receiving.company?.vat_number ||
                                receiving.company?.tax_id) && (
                                <p>
                                    VAT/Tax No:{' '}
                                    {receiving.company?.vat_number ??
                                        receiving.company?.tax_id}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="text-right">
                        <p className="text-[11px] font-bold tracking-[0.22em] text-[#1b5bb5] uppercase">
                            Purchase Receiving
                        </p>
                        <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                            {documentNo}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                            Received {formatDate(receiving.received_date)}
                        </p>
                        <span
                            className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                completed
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                            }`}
                        >
                            <span
                                className={`size-1.5 rounded-full ${completed ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            />
                            {completed ? 'Completed' : 'In Progress'}
                        </span>
                    </div>
                </header>

                <section className="grid gap-4 border-y border-slate-200 bg-slate-50/70 px-8 py-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetaItem label="Supplier">
                        <p className="font-semibold text-slate-900">
                            {supplier?.name ?? '—'}
                        </p>
                        {supplier?.phone && (
                            <p className="text-xs text-slate-500">
                                {supplier.phone}
                            </p>
                        )}
                    </MetaItem>
                    <MetaItem label="Purchase">
                        <p className="font-mono font-semibold text-slate-900">
                            {receiving.purchase?.purchase_no ?? '—'}
                        </p>
                        {receiving.purchase?.purchase_date && (
                            <p className="text-xs text-slate-500">
                                {formatDate(receiving.purchase.purchase_date)}
                            </p>
                        )}
                    </MetaItem>
                    <MetaItem label="Warehouse">
                        <p className="font-semibold text-slate-900">
                            {receiving.warehouse?.name ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            {receiving.branch?.name ?? '—'}
                        </p>
                    </MetaItem>
                    <MetaItem label="Received By">
                        <p className="font-semibold text-slate-900">
                            {receiver?.name ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                            {formatDate(receiving.received_date)}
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
                                {items.map((item, index) => {
                                    const lineTotal =
                                        Number(item.received_quantity ?? 0) *
                                        Number(item.unit_cost ?? 0);
                                    const unitCode =
                                        item.purchase_item?.unit?.short_code;

                                    return (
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
                                                {item.batch?.expiry_date && (
                                                    <span className="block text-slate-400">
                                                        exp{' '}
                                                        {formatDate(
                                                            item.batch
                                                                .expiry_date,
                                                        )}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                {quantity(
                                                    item.received_quantity,
                                                )}
                                                {unitCode && (
                                                    <span className="ml-1 text-[11px] text-slate-400">
                                                        {unitCode}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                                                {money(item.unit_cost)}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap">
                                                {money(lineTotal)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="border-t border-slate-200 bg-slate-50/70">
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="px-3 py-2.5 text-right text-sm font-semibold text-slate-500"
                                    >
                                        Total
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                        {quantity(totalQuantity)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-bold whitespace-nowrap text-slate-900">
                                        {money(totalCost)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-400">
                        {items.length} line{items.length === 1 ? '' : 's'}{' '}
                        received
                    </p>
                </section>

                {receiving.note && (
                    <section className="mx-8 mb-4 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                            Notes
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                            {receiving.note}
                        </p>
                    </section>
                )}

                <section className="grid grid-cols-3 gap-8 px-8 pt-4 pb-8">
                    <SignatureBlock title="Prepared By" name={receiver?.name} />
                    <SignatureBlock title="Checked By" />
                    <SignatureBlock title="Authorized Signature" />
                </section>

                <footer className="border-t border-slate-100 px-8 py-3 text-center text-[10px] text-slate-400">
                    {receiving.company?.name ?? 'Company'} · {documentNo} · This
                    document confirms the receipt of the items listed above.
                </footer>
            </article>
        </main>
    );
}

Print.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Purchase Receiving', href: '/purchase-receivings' },
        { title: 'Print Receiving', href: '#' },
    ] satisfies BreadcrumbItem[],
};
