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

type PrintSupplier = {
    id: number;
    name: string;
    contact_name: string | null;
    phone: string | null;
    email: string | null;
    current_balance: string | number | null;
    products_count?: number;
    is_active: boolean;
    branch?: { id: number; name: string } | null;
};

type PrintFilters = {
    search: string | null;
    status: string | null;
    branch: string | null;
};

type PrintSummary = {
    total: number;
    payable: string | number;
    truncated: boolean;
};

const STATUS_LABELS: Record<string, string> = {
    active: 'Active',
    inactive: 'Inactive',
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

export default function Export({
    suppliers,
    filters,
    summary,
    company,
    generatedAt,
}: {
    suppliers: PrintSupplier[];
    filters: PrintFilters;
    summary: PrintSummary;
    company: PrintCompany | null;
    generatedAt: string;
}) {
    const formatters = useFormatters();
    const currency = company?.currency ?? formatters.context.currency;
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
            <Head title="Suppliers PDF" />
            <style>{`
                @page {
                    size: A4 landscape;
                    margin: 10mm;
                }
            `}</style>

            <div className="app-print-hidden flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/suppliers">
                        <ArrowLeft className="size-4" /> Back to Suppliers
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
                <div className="h-1.5 bg-[#1e3a5f]" />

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
                        <p className="text-[11px] font-bold tracking-[0.22em] text-[#1e3a5f] uppercase">
                            Suppliers
                        </p>
                        <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                            Supplier Register
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                            Generated {formatters.dateTime(generatedAt)}
                        </p>
                        <p className="text-xs text-slate-500">
                            {formatters.number(summary.total)}{' '}
                            {summary.total === 1 ? 'supplier' : 'suppliers'}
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
                            <th className="px-3 py-2 print:px-2">Supplier</th>
                            <th className="px-3 py-2 print:px-2">Contact</th>
                            <th className="px-3 py-2 print:px-2">Phone</th>
                            <th className="px-3 py-2 print:px-2">Email</th>
                            <th className="px-3 py-2 print:px-2">Branch</th>
                            <th className="px-3 py-2 text-right print:px-2">
                                Products
                            </th>
                            <th className="px-3 py-2 text-right print:px-2">
                                Balance ({currency})
                            </th>
                            <th className="px-3 py-2 print:px-2">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {suppliers.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center text-sm text-slate-500"
                                >
                                    No suppliers match the selected filters.
                                </td>
                            </tr>
                        ) : (
                            suppliers.map((supplier, index) => {
                                const active = supplier.is_active;

                                return (
                                    <tr
                                        key={supplier.id}
                                        className="break-inside-avoid"
                                    >
                                        <td className="px-3 py-2 text-right font-mono text-slate-400 print:px-2">
                                            {index + 1}
                                        </td>
                                        <td className="px-3 py-2 font-semibold text-slate-900 print:px-2">
                                            {supplier.name}
                                        </td>
                                        <td className="px-3 py-2 text-slate-700 print:px-2">
                                            {supplier.contact_name ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap text-slate-600 print:px-2">
                                            {supplier.phone ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 text-slate-600 print:px-2">
                                            {supplier.email ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 text-slate-700 print:px-2">
                                            {supplier.branch?.name ?? '—'}
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono text-slate-600 print:px-2">
                                            {formatters.number(
                                                supplier.products_count ?? 0,
                                            )}
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono text-slate-900 print:px-2">
                                            {formatters.moneyExact(
                                                supplier.current_balance,
                                            )}
                                        </td>
                                        <td className="px-3 py-2 print:px-2">
                                            <span
                                                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${active ? 'text-emerald-700' : 'text-slate-500'}`}
                                            >
                                                <span
                                                    className={`size-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-400'}`}
                                                />
                                                {active ? 'Active' : 'Inactive'}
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
                                {summary.total === 1 ? 'supplier' : 'suppliers'}
                                )
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-900 print:px-2">
                                {formatters.moneyExact(summary.payable)}
                            </td>
                            <td />
                        </tr>
                    </tfoot>
                </table>

                {summary.truncated && (
                    <p className="border-t border-amber-200 bg-amber-50 px-5 py-2 text-[11px] text-amber-700 sm:px-8 print:px-8">
                        Showing the first 5,000 matching suppliers. Narrow the
                        filters to print a smaller register.
                    </p>
                )}

                <footer className="border-t border-slate-100 px-5 py-3 text-center text-[10px] text-slate-400 sm:px-8 print:px-8 print:py-2">
                    {[
                        company?.name,
                        'Suppliers',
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
