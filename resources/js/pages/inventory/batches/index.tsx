import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Power,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import type {
    Batch,
    BatchFilters,
    BatchPage,
    BatchSummary,
} from '@/types/batch';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

function statusState(status: string): { dot: string; text: string } {
    if (status === 'active')
        return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
    if (status === 'expired')
        return { dot: 'bg-amber-500', text: 'text-amber-700' };
    if (status === 'written_off')
        return { dot: 'bg-slate-400', text: 'text-slate-600' };
    return { dot: 'bg-sky-500', text: 'text-sky-700' };
}

function qcState(status: string): { dot: string; text: string } {
    if (status === 'passed')
        return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
    if (status === 'failed') return { dot: 'bg-red-500', text: 'text-red-700' };
    return { dot: 'bg-amber-500', text: 'text-amber-700' };
}

function expiryLabel(batch: Batch): string | null {
    if (!batch.expiry_date) return null;
    const expiry = new Date(batch.expiry_date);
    if (Number.isNaN(expiry.getTime())) return null;
    const days = Math.ceil(
        (expiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );
    if (days < 0) return `Expired`;
    if (days <= 30) return `${days}d left`;
    return null;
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

function Summary({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {Number(value).toLocaleString()}
            </span>
        </div>
    );
}

export default function Index({
    batches,
    filters,
    summary,
    productOptions,
    warehouseOptions,
    canUpdate,
    canQc,
    canStatus,
}: {
    batches: BatchPage;
    filters: BatchFilters;
    summary: BatchSummary;
    productOptions: { id: number; name: string; code: string }[];
    warehouseOptions: WarehouseOption[];
    canUpdate: boolean;
    canQc: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/inventory/batches',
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
    const pageHref = (page: number) =>
        `/inventory/batches?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Batches
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Traceable receiving batches with FEFO expiry, QC and
                        status. Quantities change only through receiving,
                        transfers and adjustments.
                    </p>
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-5">
                <Summary label="Total Batches" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Expiring (30d)" value={summary.expiring} />
                <Summary label="Expired" value={summary.expired} />
                <Summary label="Failed QC" value={summary.failed_qc} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search batch no, product, code or SKU..."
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
                        ['active', 'Active'],
                        ['exhausted', 'Exhausted'],
                        ['expired', 'Expired'],
                        ['written_off', 'Written off'],
                    ]}
                />
                <Select
                    ariaLabel="QC filter"
                    value={filters.qc ?? ''}
                    onChange={(value) => apply({ qc: value || undefined })}
                    options={[
                        ['', 'All QC'],
                        ['pending', 'Pending'],
                        ['passed', 'Passed'],
                        ['failed', 'Failed'],
                    ]}
                />
                <Select
                    ariaLabel="Expiry filter"
                    value={filters.expiry ?? ''}
                    onChange={(value) => apply({ expiry: value || undefined })}
                    options={[
                        ['', 'All expiry'],
                        ['expiring_30', 'Expiring 30d'],
                        ['expired', 'Expired'],
                        ['no_expiry', 'No expiry'],
                    ]}
                />
                <Select
                    ariaLabel="Product filter"
                    value={filters.product ?? ''}
                    onChange={(value) => apply({ product: value || undefined })}
                    options={[
                        ['', 'All products'],
                        ...productOptions.map(
                            (product): [string, string] => [
                                String(product.id),
                                `${product.name} (${product.code})`,
                            ],
                        ),
                    ]}
                />
                <Select
                    ariaLabel="Warehouse filter"
                    value={filters.warehouse ?? ''}
                    onChange={(value) =>
                        apply({ warehouse: value || undefined })
                    }
                    options={[
                        ['', 'All warehouses'],
                        ...warehouseOptions.map(
                            (warehouse): [string, string] => [
                                String(warehouse.id),
                                warehouse.name,
                            ],
                        ),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Batch</ListHeadCell>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Remaining
                        </ListHeadCell>
                        <ListHeadCell>Expiry</ListHeadCell>
                        <ListHeadCell>QC</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {batches.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No batches found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Batches are created when purchase goods
                                        are received.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            batches.data.map((batch: Batch) => {
                                const state = statusState(batch.status);
                                const qc = qcState(batch.qc_status);
                                const expiry = expiryLabel(batch);
                                return (
                                    <ListRow key={batch.id}>
                                        <ListCell primary>
                                            <span className="font-mono font-medium text-slate-900">
                                                {batch.batch_no}
                                            </span>
                                            <span className="block text-xs text-slate-400">
                                                recv {qty(batch.received_qty)}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-medium text-slate-900">
                                                {batch.product?.name ??
                                                    `#${batch.product_id}`}
                                            </span>
                                            {batch.product?.code && (
                                                <code className="block text-xs text-slate-400">
                                                    {batch.product.code}
                                                </code>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {batch.warehouse?.name ?? '—'}
                                            <span className="block text-xs text-slate-400">
                                                {batch.warehouse?.branch
                                                    ?.name ?? ''}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono font-medium">
                                                {qty(batch.remaining_qty)}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {formatDate(batch.expiry_date)}
                                            {expiry && (
                                                <span className="block text-xs font-medium text-amber-700">
                                                    {expiry}
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={qc.dot}
                                                textClassName={qc.text}
                                            >
                                                {batch.qc_status}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={state.dot}
                                                textClassName={state.text}
                                            >
                                                {batch.status.replace(
                                                    '_',
                                                    ' ',
                                                )}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <BatchRowActions
                                                batch={batch}
                                                canUpdate={canUpdate}
                                                canQc={canQc}
                                                canStatus={canStatus}
                                            />
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {batches.data.length} of{' '}
                        {batches.total.toLocaleString()} batches · FEFO ordered
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                batches.current_page > 1
                                    ? pageHref(batches.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {batches.current_page} of {batches.last_page}
                        </span>
                        <Page
                            href={
                                batches.current_page < batches.last_page
                                    ? pageHref(batches.current_page + 1)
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

function BatchRowActions({
    batch,
    canUpdate,
    canQc,
    canStatus,
}: {
    batch: Batch;
    canUpdate: boolean;
    canQc: boolean;
    canStatus: boolean;
}) {
    const patch = (
        url: string,
        payload: Record<string, string>,
        success: string,
    ): void => {
        router.patch(url, payload, {
            preserveScroll: true,
            onSuccess: () => toast.success(success),
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Batch could not be updated.',
                ),
        });
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Actions for batch ${batch.batch_no}`}
                >
                    <MoreHorizontal className="size-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>Batch actions</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                    <Link href={`/inventory/batches/${batch.id}`}>
                        <ExternalLink className="size-4" />
                        View details
                    </Link>
                </DropdownMenuItem>
                {canUpdate && (
                    <DropdownMenuItem asChild>
                        <Link href={`/inventory/batches/${batch.id}/edit`}>
                            <Edit3 className="size-4" />
                            Edit batch
                        </Link>
                    </DropdownMenuItem>
                )}
                {canQc && (
                    <>
                        <DropdownMenuSeparator />
                        {batch.qc_status !== 'passed' && (
                            <DropdownMenuItem
                                onClick={() =>
                                    patch(
                                        `/inventory/batches/${batch.id}/qc`,
                                        { qc_status: 'passed' },
                                        'Batch QC marked as passed.',
                                    )
                                }
                            >
                                <ClipboardCheck className="size-4" />
                                Mark QC passed
                            </DropdownMenuItem>
                        )}
                        {batch.qc_status !== 'failed' && (
                            <DropdownMenuItem
                                onClick={() =>
                                    patch(
                                        `/inventory/batches/${batch.id}/qc`,
                                        { qc_status: 'failed' },
                                        'Batch QC marked as failed.',
                                    )
                                }
                            >
                                <ClipboardCheck className="size-4" />
                                Mark QC failed
                            </DropdownMenuItem>
                        )}
                    </>
                )}
                {canStatus && batch.status !== 'written_off' && (
                    <>
                        <DropdownMenuSeparator />
                        {batch.status === 'active' && (
                            <DropdownMenuItem
                                onClick={() =>
                                    patch(
                                        `/inventory/batches/${batch.id}/status`,
                                        { status: 'expired' },
                                        'Batch marked as expired.',
                                    )
                                }
                            >
                                <Power className="size-4" />
                                Mark expired
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                            onClick={() =>
                                patch(
                                    `/inventory/batches/${batch.id}/status`,
                                    { status: 'written_off' },
                                    'Batch written off.',
                                )
                            }
                            className="text-red-600 focus:text-red-600"
                        >
                            <Power className="size-4" />
                            Write off
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Batches', href: '/inventory/batches' },
    ] satisfies BreadcrumbItem[],
};
