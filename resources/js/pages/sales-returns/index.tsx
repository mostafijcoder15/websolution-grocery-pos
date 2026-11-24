import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Download,
    Edit3,
    Eye,
    MoreHorizontal,
    Plus,
    Printer,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    SalesReturnFilters,
    SalesReturnListItem,
    SalesReturnPage,
} from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function statusDot(status: string): { dot: string; text: string } {
    switch (status) {
        case 'completed':
            return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
        case 'cancelled':
            return { dot: 'bg-red-500', text: 'text-red-700' };
        default:
            return { dot: 'bg-amber-500', text: 'text-amber-700' };
    }
}

type Option = { id: number; name: string };

export default function Index({
    returns,
    filters,
    branches,
    warehouses,
    customers,
    reasons,
    users,
    canManageDrafts,
}: {
    returns: SalesReturnPage;
    filters: SalesReturnFilters;
    branches: Option[];
    warehouses: Option[];
    customers: Option[];
    reasons: Option[];
    users: Option[];
    canManageDrafts: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');
    const [productId, setProductId] = useState(
        filters.product_id ? String(filters.product_id) : '',
    );
    const [deleting, setDeleting] = useState<SalesReturnListItem | null>(null);
    const [busy, setBusy] = useState(false);

    const confirmDelete = (): void => {
        if (!deleting) {
            return;
        }

        setBusy(true);
        router.delete(`/sales-returns/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Return could not be deleted.',
                ),
            onFinish: () => setBusy(false),
        });
    };

    const base = {
        status: filters.status || undefined,
        customer_id: filters.customer_id ?? undefined,
        branch_id: filters.branch_id ?? undefined,
        warehouse_id: filters.warehouse_id ?? undefined,
        return_reason_id: filters.return_reason_id ?? undefined,
        created_by: filters.created_by ?? undefined,
        refund_status: filters.refund_status || undefined,
        from: from || undefined,
        to: to || undefined,
        product_id: productId ? Number(productId) : undefined,
    };

    const apply = (patch: Record<string, string | number | undefined>) =>
        router.get(
            '/sales-returns',
            { ...base, search: search || undefined, ...patch, page: undefined },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) apply({});
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search]);

    const reset = () => {
        setSearch('');
        setFrom('');
        setTo('');
        setProductId('');
        router.get('/sales-returns', {}, { replace: true });
    };

    const queryString = (extra: Record<string, string> = {}) => {
        const params = Object.fromEntries(
            Object.entries({ ...base, search, ...extra }).filter(
                ([, value]) =>
                    value !== '' && value !== null && value !== undefined,
            ),
        );
        return new URLSearchParams(params as Record<string, string>).toString();
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Sales Returns
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Returns start from a sale invoice — stock, refunds and
                        dues reverse together.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <a href={`/sales-returns/export?${queryString()}`}>
                            <Download className="size-4" />
                            Export CSV
                        </a>
                    </Button>
                    <Button size="sm" className="h-9" asChild>
                        <Link href="/sales-returns/create">
                            <Plus className="size-4" />
                            Create Return
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search return no, invoice no or customer..."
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    <FilterSelect
                        value={filters.status}
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        options={[
                            ['', 'All status'],
                            ['draft', 'Draft (pending approval)'],
                            ['completed', 'Completed'],
                            ['cancelled', 'Cancelled'],
                        ]}
                    />
                    <FilterSelect
                        value={filters.refund_status}
                        onChange={(value) =>
                            apply({ refund_status: value || undefined })
                        }
                        options={[
                            ['', 'All refund states'],
                            ['pending', 'Refund pending'],
                            ['partial', 'Partially refunded'],
                            ['refunded', 'Fully refunded'],
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.branch_id ?? '')}
                        onChange={(value) =>
                            apply({
                                branch_id: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All branches'],
                            ...branches.map((o) => [String(o.id), o.name]),
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.warehouse_id ?? '')}
                        onChange={(value) =>
                            apply({
                                warehouse_id: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All warehouses'],
                            ...warehouses.map((o) => [String(o.id), o.name]),
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.customer_id ?? '')}
                        onChange={(value) =>
                            apply({
                                customer_id: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All customers'],
                            ...customers.map((o) => [String(o.id), o.name]),
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.return_reason_id ?? '')}
                        onChange={(value) =>
                            apply({
                                return_reason_id: value
                                    ? Number(value)
                                    : undefined,
                            })
                        }
                        options={[
                            ['', 'All reasons'],
                            ...reasons.map((o) => [String(o.id), o.name]),
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.created_by ?? '')}
                        onChange={(value) =>
                            apply({
                                created_by: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All creators'],
                            ...users.map((o) => [String(o.id), o.name]),
                        ]}
                    />
                    <Input
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Product ID"
                        value={productId}
                        onChange={(event) => setProductId(event.target.value)}
                        onBlur={() => apply({})}
                        className="h-9"
                    />
                    <DatePicker
                        id="from"
                        value={from}
                        onChange={setFrom}
                        onBlur={() => apply({})}
                        placeholder="From date"
                    />
                    <DatePicker
                        id="to"
                        value={to}
                        onChange={setTo}
                        onBlur={() => apply({})}
                        placeholder="To date"
                    />
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-9"
                        onClick={reset}
                    >
                        <X className="size-4" />
                        Reset
                    </Button>
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Return No</ListHeadCell>
                        <ListHeadCell>Invoice</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Lines
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Qty</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Return Amt
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Refunded
                        </ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created By</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {returns.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={13}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No sales returns found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Open a sale invoice to record a return.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            returns.data.map((entry) => {
                                const status = statusDot(entry.status);
                                return (
                                    <ListRow key={entry.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/sales-returns/${entry.id}`}
                                                className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {entry.return_no}
                                            </Link>
                                            <span className="block text-xs text-slate-400">
                                                {entry.returnReason?.name ??
                                                    '—'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <Link
                                                href={`/sales/${entry.sale_id}`}
                                                className="font-mono text-slate-600 hover:text-[#1e3a5f]"
                                            >
                                                {entry.sale?.sale_no ??
                                                    `#${entry.sale_id}`}
                                            </Link>
                                        </ListCell>
                                        <ListCell>
                                            {String(entry.return_date).slice(
                                                0,
                                                10,
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {entry.customer?.name ?? 'Walk-in'}
                                        </ListCell>
                                        <ListCell>
                                            {entry.sale?.warehouse?.name ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {entry.lines_count ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(entry.qty_sum)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono font-semibold">
                                            {money(entry.total)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(entry.refunded_amount)}
                                        </ListCell>
                                        <ListCell>
                                            <span className="text-xs font-medium text-slate-600">
                                                {entry.is_full
                                                    ? 'Full'
                                                    : 'Partial'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={status.dot}
                                                textClassName={status.text}
                                            >
                                                {entry.status}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell>
                                            {entry.creator?.name ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                    >
                                                        <MoreHorizontal className="size-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>
                                                        Return actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/sales-returns/${entry.id}`}
                                                        >
                                                            <Eye className="size-4" />{' '}
                                                            View details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/sales-returns/${entry.id}/receipt`}
                                                        >
                                                            <Printer className="size-4" />{' '}
                                                            Receipt slip
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem asChild>
                                                        <a
                                                            href={`/sales-returns/${entry.id}/receipt?print=1`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                        >
                                                            <Download className="size-4" />{' '}
                                                            Download PDF
                                                        </a>
                                                    </DropdownMenuItem>
                                                    {entry.status === 'draft' &&
                                                        canManageDrafts && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    asChild
                                                                >
                                                                    <Link
                                                                        href={`/sales-returns/${entry.id}/edit`}
                                                                    >
                                                                        <Edit3 className="size-4" />{' '}
                                                                        Edit
                                                                        draft
                                                                    </Link>
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    variant="destructive"
                                                                    onSelect={() =>
                                                                        setDeleting(
                                                                            entry,
                                                                        )
                                                                    }
                                                                >
                                                                    <Trash2 className="size-4" />{' '}
                                                                    Delete draft
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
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
                                    ? `/sales-returns?${queryString({ page: String(returns.current_page - 1) })}`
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
                                    ? `/sales-returns?${queryString({ page: String(returns.current_page + 1) })}`
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
            <Dialog
                open={deleting !== null}
                onOpenChange={(open) => !open && !busy && setDeleting(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete draft return?</DialogTitle>
                                <DialogDescription>
                                    Draft return “{deleting?.return_no}” has no
                                    stock, refund or ledger effects yet.
                                    Deleting it removes the draft from the list
                                    permanently. Completed returns cannot be
                                    deleted.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setDeleting(null)}
                        >
                            Keep
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmDelete}
                        >
                            {busy ? 'Deleting…' : 'Delete Draft'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function FilterSelect({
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
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
    ] satisfies BreadcrumbItem[],
};
