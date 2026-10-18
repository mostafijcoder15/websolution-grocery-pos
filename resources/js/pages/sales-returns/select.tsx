import { Link, router } from '@inertiajs/react';
import {
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    Receipt,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import type { BreadcrumbItem } from '@/types/navigation';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

type SelectableSale = {
    id: number;
    sale_no: string;
    sale_date: string;
    customer?: { id: number; name: string; phone?: string | null } | null;
    branch?: { id: number; name: string } | null;
    total: string | number;
    sold_qty?: string | number | null;
    returned_qty?: string | number | null;
};

export default function Select({
    sales,
    search: initialSearch,
}: {
    sales: {
        data: SelectableSale[];
        total: number;
        current_page: number;
        last_page: number;
    };
    search: string;
}) {
    const [search, setSearch] = useState(initialSearch ?? '');

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (initialSearch ?? '')) {
                router.get(
                    '/sales-returns/create',
                    { search: search || undefined },
                    {
                        preserveState: true,
                        preserveScroll: true,
                        replace: true,
                    },
                );
            }
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search, initialSearch]);

    const pageHref = (page: number) =>
        `/sales-returns/create?${new URLSearchParams({ ...(search ? { search } : {}), page: String(page) }).toString()}`;

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Receipt className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Sales · Sales Returns
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Create Return
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Search the original invoice by invoice number, sale
                            ID, customer name/phone, or product barcode.
                        </p>
                    </div>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/sales-returns">All Returns</Link>
                </Button>
            </header>

            <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="INV-2026-000125, customer phone, or barcode..."
                        className="h-9 pl-9"
                        autoFocus
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                            aria-label="Clear search"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Invoice</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell className="text-right">Sold</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Returned
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Returnable
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {sales.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        {search
                                            ? 'No matching invoices'
                                            : 'Search for an invoice to start'}
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Only completed sales can be returned.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            sales.data.map((sale) => {
                                const sold = Number(sale.sold_qty ?? 0);
                                const returned = Number(sale.returned_qty ?? 0);
                                const returnable = Math.max(0, sold - returned);
                                return (
                                    <ListRow key={sale.id}>
                                        <ListCell primary>
                                            <span className="font-mono font-semibold text-slate-900">
                                                {sale.sale_no}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {String(sale.sale_date).slice(
                                                0,
                                                10,
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {sale.customer?.name ?? 'Walk-in'}
                                            {sale.customer?.phone && (
                                                <span className="block font-mono text-xs text-slate-400">
                                                    {sale.customer.phone}
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {sale.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(sold)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(returned)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono font-semibold">
                                            {money(returnable)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(sale.total)}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            {returnable > 0 ? (
                                                <Button
                                                    size="sm"
                                                    className="h-8"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/sales/${sale.id}/returns/create`}
                                                    >
                                                        Start Return
                                                        <ArrowRight className="size-4" />
                                                    </Link>
                                                </Button>
                                            ) : (
                                                <span className="text-xs text-slate-400">
                                                    Fully returned
                                                </span>
                                            )}
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {sales.data.length} of{' '}
                        {sales.total.toLocaleString()} invoices
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                sales.current_page > 1
                                    ? pageHref(sales.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {sales.current_page} of {sales.last_page}
                        </span>
                        <Page
                            href={
                                sales.current_page < sales.last_page
                                    ? pageHref(sales.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
        </main>
    );
}

function Page({
    href,
    children,
}: {
    href: string | null;
    children: React.ReactNode;
}) {
    return href ? (
        <Button variant="outline" size="icon" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="icon" disabled>
            {children}
        </Button>
    );
}

Select.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
        { title: 'Create Return', href: '#' },
    ] satisfies BreadcrumbItem[],
};
