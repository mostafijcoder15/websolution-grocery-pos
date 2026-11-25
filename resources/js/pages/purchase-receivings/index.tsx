import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Plus,
    Search,
    X,
} from 'lucide-react';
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
    PurchaseReceiving,
    PurchaseReceivingFilters,
    PurchaseReceivingPage,
} from '@/types/purchase-receiving';
import type { BranchOption } from '@/types/purchase';

function statusState(status: string): {
    dot: string;
    text: string;
    label: string;
} {
    return status === 'completed'
        ? {
              dot: 'bg-emerald-500',
              text: 'text-emerald-700',
              label: 'Completed',
          }
        : { dot: 'bg-amber-500', text: 'text-amber-700', label: 'In Progress' };
}

function Select({
    value,
    onChange,
    options,
    ariaLabel,
}: {
    value: string;
    onChange: (value: string) => void;
    options: [string, string][];
    ariaLabel: string;
}) {
    return (
        <select
            aria-label={ariaLabel}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="border-input h-9 rounded-md border bg-white px-3 text-sm outline-none"
        >
            {options.map(([optionValue, label]) => (
                <option key={optionValue} value={optionValue}>
                    {label}
                </option>
            ))}
        </select>
    );
}

export default function Index({
    receivings,
    filters,
    branchOptions,
    canCreate,
}: {
    receivings: PurchaseReceivingPage;
    filters: PurchaseReceivingFilters;
    branchOptions: BranchOption[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/purchase-receivings',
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
        if (filters.branch) params.set('branch', String(filters.branch));
        params.set('print', '1');
        return `/purchase-receivings/export?${params.toString()}`;
    }, [search, filters.status, filters.branch]);
    const pageHref = (page: number) =>
        `/purchase-receivings?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Purchases
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Purchase Receiving
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Receive purchase lines into warehouse stock with batch
                        tracking.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DownloadPdfButton
                        href={exportHref}
                        title="Download the filtered purchase receiving list as PDF"
                        className="h-9"
                    />
                    {canCreate && (
                        <Button size="sm" className="h-9" asChild>
                            <Link href="/purchase-receivings/create">
                                <Plus className="size-4" /> New Receiving
                            </Link>
                        </Button>
                    )}
                </div>
            </header>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search purchase no or warehouse..."
                        className="h-9 pl-9"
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
                <Select
                    ariaLabel="Status filter"
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['in_progress', 'In Progress'],
                        ['completed', 'Completed'],
                    ]}
                />
                <Select
                    ariaLabel="Branch filter"
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map((branch): [string, string] => [
                            String(branch.id),
                            branch.name,
                        ]),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Purchase</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Received</ListHeadCell>
                        <ListHeadCell>Lines</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {receivings.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="py-8 text-center text-sm text-slate-500">
                                        No purchase receivings found.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            receivings.data.map(
                                (receiving: PurchaseReceiving) => {
                                    const state = statusState(receiving.status);
                                    return (
                                        <ListRow key={receiving.id}>
                                            <ListCell>
                                                <span className="font-mono font-medium text-slate-900">
                                                    {receiving.purchase
                                                        ?.purchase_no ??
                                                        `#${receiving.purchase_id}`}
                                                </span>
                                                <span className="block text-xs text-slate-400">
                                                    {receiving.branch?.name ??
                                                        ''}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                {receiving.warehouse?.name ??
                                                    '—'}
                                            </ListCell>
                                            <ListCell>
                                                {String(
                                                    receiving.received_date,
                                                ).slice(0, 10)}
                                            </ListCell>
                                            <ListCell>
                                                {receiving.items_count ?? 0}
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={state.dot}
                                                    textClassName={state.text}
                                                >
                                                    {state.label}
                                                </StatusDot>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/purchase-receivings/${receiving.id}`}
                                                    >
                                                        <ExternalLink className="size-3.5" />{' '}
                                                        View
                                                    </Link>
                                                </Button>
                                            </ListCell>
                                        </ListRow>
                                    );
                                },
                            )
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {receivings.data.length} of{' '}
                        {receivings.total.toLocaleString()} receivings
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                receivings.current_page > 1
                                    ? pageHref(receivings.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {receivings.current_page} of{' '}
                            {receivings.last_page}
                        </span>
                        <Page
                            href={
                                receivings.current_page < receivings.last_page
                                    ? pageHref(receivings.current_page + 1)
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

Index.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Purchase Receiving', href: '/purchase-receivings' },
    ] satisfies BreadcrumbItem[],
};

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
