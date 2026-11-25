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

type PrintReceiving = {
    id: number;
    received_date: string;
    status: 'in_progress' | 'completed';
    items_count?: number;
    purchase?: {
        id: number;
        purchase_no: string;
        supplier?: { id: number; name: string } | null;
    } | null;
    branch?: { id: number; name: string } | null;
    warehouse?: { id: number; name: string } | null;
    receivedBy?: { id: number; name: string } | null;
};

type PrintFilters = {
    search: string | null;
    status: string | null;
    branch: string | null;
};

type PrintSummary = {
    total: number;
    completed: number;
    inProgress: number;
    truncated: boolean;
};

const STATUS_LABELS: Record<string, string> = {
    in_progress: 'In Progress',
    completed: 'Completed',
};

function statusState(status: string): { dot: string; text: string } {
    return status === 'completed'
        ? { dot: 'bg-emerald-500', text: 'text-emerald-700' }
        : { dot: 'bg-amber-500', text: 'text-amber-700' };
}

function documentNo(receiving: PrintReceiving): string {
    return `GRN-${String(receiving.id).padStart(4, '0')}`;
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

export default function Export({
    receivings,
    filters,
    summary,
    company,
    generatedAt,
}: {
    receivings: PrintReceiving[];
    filters: PrintFilters;
    summary: PrintSummary;
    company: PrintCompany | null;
    generatedAt: string;
}) {
    const formatters = useFormatters();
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
    const filterParts = [
        filters.search ? `Search “${filters.search}”` : null,
        filters.status
            ? `Status: ${STATUS_LABELS[filters.status] ?? filters.status}`
            : null,
        filters.branch ? `Branch: ${filters.branch}` : null,
    ].filter(Boolean);

    return (
        <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-1 flex-col gap-4 bg-slate-100 p-4 sm:p-6 print:min-h-0 print:max-w-none print:gap-0 print:bg-white print:p-0">
            <Head title="Purchase Receivings PDF" />
            <style>{`
                @page {
                    size: A4 landscape;
                    margin: 10mm;
                }
            `}</style>

            <div className="app-print-hidden flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/purchase-receivings">
                        <ArrowLeft className="size-4" /> Back to Purchase
                        Receiving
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
                download this list as a PDF file.
            </p>

            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:mx-0 print:w-full print:rounded-none print:border-0 print:shadow-none">
                <div className="h-1.5 bg-[#1b5bb5]" />

                <header className="flex flex-wrap items-start justify-between gap-6 px-5 py-6 sm:px-8 print:px-8 print:py-4">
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
                            Purchase Receiving
                        </p>
                        <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                            Goods Received Register
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                            Generated {formatters.dateTime(generatedAt)}
                        </p>
                        <p className="text-xs text-slate-500">
                            {formatters.number(summary.total)}{' '}
                            {summary.total === 1 ? 'receiving' : 'receivings'}
                            {' · '}
                            {formatters.number(summary.completed)} completed
                        </p>
                    </div>
                </header>

                {filterParts.length > 0 && (
                    <div className="border-y border-slate-200 bg-slate-50/70 px-5 py-2 text-[11px] text-slate-600 sm:px-8 print:px-8">
                        <span className="font-semibold">Filters:</span>{' '}
                        {filterParts.join(' · ')}
                    </div>
                )}

                <table className="w-full text-left text-[12px]">
                    <thead className="bg-slate-50 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                        <tr>
                            <th className="px-3 py-2 text-right print:px-2">
                                #
                            </th>
                            <th className="px-3 py-2 print:px-2">GRN</th>
                            <th className="px-3 py-2 print:px-2">
                                Received Date
                            </th>
                            <th className="px-3 py-2 print:px-2">Purchase</th>
                            <th className="px-3 py-2 print:px-2">Supplier</th>
                            <th className="px-3 py-2 print:px-2">Branch</th>
                            <th className="px-3 py-2 print:px-2">Warehouse</th>
                            <th className="px-3 py-2 text-right print:px-2">
                                Lines
                            </th>
                            <th className="px-3 py-2 print:px-2">
                                Received By
                            </th>
                            <th className="px-3 py-2 print:px-2">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {receivings.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={10}
                                    className="px-5 py-14 text-center text-sm text-slate-500"
                                >
                                    No purchase receivings match the selected
                                    filters.
                                </td>
                            </tr>
                        ) : (
                            receivings.map((receiving, index) => {
                                const state = statusState(receiving.status);

                                return (
                                    <tr
                                        key={receiving.id}
                                        className="break-inside-avoid"
                                    >
                                        <td className="px-3 py-2 text-right font-mono text-slate-400 print:px-2">
                                            {index + 1}
                                        </td>
                                        <td className="px-3 py-2 font-mono font-semibold text-slate-900 print:px-2">
                                            {documentNo(receiving)}
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap text-slate-600 print:px-2">
                                            {formatters.date(
                                                receiving.received_date,
                                            )}
                                        </td>
                                        <td className="px-3 py-2 font-mono text-slate-700 print:px-2">
                                            {receiving.purchase?.purchase_no ??
                                                `#${receiving.purchase?.id ?? ''}`}
                                        </td>
                                        <td className="px-3 py-2 text-slate-700 print:px-2">
                                            {receiving.purchase?.supplier
                                                ?.name ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 text-slate-700 print:px-2">
                                            {receiving.branch?.name ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 text-slate-700 print:px-2">
                                            {receiving.warehouse?.name ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono text-slate-600 print:px-2">
                                            {formatters.number(
                                                receiving.items_count ?? 0,
                                            )}
                                        </td>
                                        <td className="px-3 py-2 text-slate-700 print:px-2">
                                            {receiving.receivedBy?.name ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 print:px-2">
                                            <span
                                                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${state.text}`}
                                            >
                                                <span
                                                    className={`size-1.5 rounded-full ${state.dot}`}
                                                />
                                                {STATUS_LABELS[
                                                    receiving.status
                                                ] ?? receiving.status}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                    <tfoot>
                        <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                            <td
                                colSpan={7}
                                className="px-3 py-2.5 text-right text-[10px] tracking-wider text-slate-500 uppercase print:px-2"
                            >
                                Totals ({formatters.number(summary.total)}{' '}
                                {summary.total === 1
                                    ? 'receiving'
                                    : 'receivings'}
                                )
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-900 print:px-2">
                                {formatters.number(
                                    receivings.reduce(
                                        (carry, receiving) =>
                                            carry +
                                            Number(receiving.items_count ?? 0),
                                        0,
                                    ),
                                )}
                            </td>
                            <td
                                colSpan={2}
                                className="px-3 py-2.5 text-[11px] font-semibold text-slate-700 print:px-2"
                            >
                                {formatters.number(summary.completed)} completed
                                {' · '}
                                {formatters.number(summary.inProgress)} in
                                progress
                            </td>
                        </tr>
                    </tfoot>
                </table>

                {summary.truncated && (
                    <p className="border-t border-amber-200 bg-amber-50 px-5 py-2 text-[11px] text-amber-700 sm:px-8 print:px-8">
                        Showing the first 5,000 matching purchase receivings.
                        Narrow the filters to print a smaller register.
                    </p>
                )}

                <footer className="border-t border-slate-100 px-5 py-3 text-center text-[10px] text-slate-400 sm:px-8 print:px-8 print:py-2">
                    {[
                        company?.name,
                        'Purchase Receiving',
                        `Generated ${formatters.dateTime(generatedAt)}`,
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                </footer>
            </article>
        </main>
    );
}

// The print page is a standalone document: no app sidebar or header should be
// rendered here, and none of it can leak into the printed sheet.
Export.layout = () => null;
