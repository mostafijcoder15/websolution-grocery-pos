import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Eye, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DownloadPdfButton } from '@/components/download-pdf-button';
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
    StatusDot,
} from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    PurchaseReturnFilters,
    PurchaseReturnPage,
} from '@/types/purchase';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

export default function Index({
    returns,
    filters,
    canExport,
}: {
    returns: PurchaseReturnPage;
    filters: PurchaseReturnFilters;
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/purchase-returns',
            {
                ...filters,
                search: search || undefined,
                ...patch,
                page: undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) apply({});
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search]);
    const exportHref = useMemo(() => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (filters.status) params.set('status', String(filters.status));
        params.set('print', '1');
        return `/purchase-returns/export?${params.toString()}`;
    }, [search, filters.status]);
    const pageHref = (page: number) =>
        `/purchase-returns?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Purchases
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Purchase Returns
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Returns to suppliers start from a purchase invoice.
                    </p>
                </div>
                {canExport && (
                    <DownloadPdfButton
                        href={exportHref}
                        title="Download the filtered purchase return list as PDF"
                        className="h-10"
                    />
                )}
            </header>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search return no or supplier..."
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <Select
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['draft', 'Draft'],
                        ['completed', 'Completed'],
                        ['cancelled', 'Cancelled'],
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Return No</ListHeadCell>
                        <ListHeadCell>Purchase</ListHeadCell>
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell>Return Date</ListHeadCell>
                        <ListHeadCell>Total</ListHeadCell>
                        <ListHeadCell>Refund</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {returns.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No purchase returns found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Open a purchase invoice to record a
                                        return.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            returns.data.map((entry) => (
                                <ListRow key={entry.id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/purchase-returns/${entry.id}`}
                                            className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {entry.return_no}
                                        </Link>
                                    </ListCell>
                                    <ListCell>
                                        <Link
                                            href={`/purchases/${entry.purchase_id}`}
                                            className="font-mono text-slate-600 hover:text-[#1e3a5f]"
                                        >
                                            {entry.purchase?.purchase_no ??
                                                `#${entry.purchase_id}`}
                                        </Link>
                                    </ListCell>
                                    <ListCell>
                                        {entry.supplier?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        {String(entry.return_date).slice(0, 10)}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {money(entry.total)}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {money(entry.refund_amount)}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                entry.status === 'completed'
                                                    ? 'bg-emerald-500'
                                                    : entry.status ===
                                                        'cancelled'
                                                      ? 'bg-red-500'
                                                      : 'bg-slate-400'
                                            }
                                            textClassName={
                                                entry.status === 'completed'
                                                    ? 'text-emerald-700'
                                                    : entry.status ===
                                                        'cancelled'
                                                      ? 'text-red-700'
                                                      : 'text-slate-500'
                                            }
                                        >
                                            {entry.status}
                                        </StatusDot>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            asChild
                                        >
                                            <Link
                                                href={`/purchase-returns/${entry.id}`}
                                                aria-label={`View ${entry.return_no}`}
                                                title="View return"
                                            >
                                                <Eye className="size-4" />
                                            </Link>
                                        </Button>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {returns.data.length} of{' '}
                        {returns.total.toLocaleString()} returns
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                returns.current_page > 1
                                    ? pageHref(returns.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {returns.current_page} of {returns.last_page}
                        </span>
                        <Page
                            href={
                                returns.current_page < returns.last_page
                                    ? pageHref(returns.current_page + 1)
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

function Select({
    value,
    onChange,
    options,
}: {
    value: string;
    onChange: (value: string) => void;
    options: string[][];
}) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            {options.map(([option, label]) => (
                <option key={option} value={option}>
                    {label}
                </option>
            ))}
        </select>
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
Index.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Purchase Returns', href: '/purchase-returns' },
    ] satisfies BreadcrumbItem[],
};
