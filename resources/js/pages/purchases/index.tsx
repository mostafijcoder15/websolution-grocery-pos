import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    HandCoins,
    MoreHorizontal,
    Plus,
    Search,
    Trash2,
    TriangleAlert,
    Undo2,
    Wallet,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DownloadPdfButton } from '@/components/download-pdf-button';
import { PurchasePaymentsDialog } from '@/components/purchase-payments-dialog';
import { PurchasePayNowDialog } from '@/components/purchase-pay-now-dialog';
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
    BranchOption,
    Purchase,
    PurchaseFilters,
    PurchasePage,
    PurchaseSummary,
    SupplierOption,
} from '@/types/purchase';

function paymentState(purchase: Purchase): {
    dot: string;
    text: string;
    label: string;
} {
    const paid = Number(purchase.paid_amount ?? 0);
    const due = Number(purchase.due_amount ?? 0);
    if (paid <= 0) {
        return { dot: 'bg-red-500', text: 'text-red-700', label: 'Unpaid' };
    }
    if (due <= 0) {
        return {
            dot: 'bg-emerald-500',
            text: 'text-emerald-700',
            label: 'Paid',
        };
    }
    return { dot: 'bg-amber-500', text: 'text-amber-700', label: 'Partial' };
}

export default function Index({
    purchases,
    filters,
    summary,
    supplierOptions,
    branchOptions,
    canCreate,
    canUpdate,
    canDelete,
    canPay,
    canReturn,
    canExport,
}: {
    purchases: PurchasePage;
    filters: PurchaseFilters;
    summary: PurchaseSummary;
    supplierOptions: SupplierOption[];
    branchOptions: BranchOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canPay: boolean;
    canReturn: boolean;
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<Purchase | null>(null);
    const [paymentsPurchase, setPaymentsPurchase] = useState<Purchase | null>(
        null,
    );
    const [paymentsOpen, setPaymentsOpen] = useState(false);
    const [payNowPurchase, setPayNowPurchase] = useState<Purchase | null>(null);
    const [payNowOpen, setPayNowOpen] = useState(false);
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/purchases',
            {
                ...filters,
                search: search || undefined,
                ...patch,
                page: undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    const exportHref = useMemo(() => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (filters.payment) params.set('payment', String(filters.payment));
        if (filters.supplier) params.set('supplier', String(filters.supplier));
        if (filters.branch) params.set('branch', String(filters.branch));
        params.set('print', '1');
        return `/purchases/export?${params.toString()}`;
    }, [search, filters.payment, filters.supplier, filters.branch]);
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) apply({});
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search]);
    const pageHref = (page: number) =>
        `/purchases?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    const confirmDelete = () => {
        if (!deleting) return;
        router.delete(`/purchases/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.purchase as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Purchase could not be cancelled.',
                ),
        });
    };
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Purchases
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Purchase List
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Supplier invoices with paid, due and return tracking.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {canExport && (
                        <DownloadPdfButton
                            href={exportHref}
                            title="Download the filtered purchase list as PDF"
                            className="h-10"
                        />
                    )}
                    {canCreate && (
                        <Button
                            asChild
                            className="h-10 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href="/purchases/create">
                                <Plus className="size-4" /> New Purchase
                            </Link>
                        </Button>
                    )}
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-4">
                <Summary label="Total Purchases" value={summary.total} />
                <Summary
                    label="Purchase Value"
                    value={summary.totalValue}
                    money
                />
                <Summary label="Total Paid" value={summary.totalPaid} money />
                <Summary label="Total Due" value={summary.totalDue} money />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search purchase no, invoice ref or supplier..."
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
                    value={filters.payment ?? ''}
                    onChange={(value) => apply({ payment: value || undefined })}
                    options={[
                        ['', 'All payments'],
                        ['unpaid', 'Unpaid'],
                        ['partial', 'Partial'],
                        ['paid', 'Paid'],
                    ]}
                />
                <Select
                    value={filters.supplier ?? ''}
                    onChange={(value) =>
                        apply({ supplier: value || undefined })
                    }
                    options={[
                        ['', 'All suppliers'],
                        ...supplierOptions.map(
                            (option) =>
                                [String(option.id), option.name] as string[],
                        ),
                    ]}
                />
                <Select
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map(
                            (branch) =>
                                [String(branch.id), branch.name] as string[],
                        ),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Purchase Code</ListHeadCell>
                        <ListHeadCell>Supplier Name</ListHeadCell>
                        <ListHeadCell>Purchase Date</ListHeadCell>
                        <ListHeadCell>Items</ListHeadCell>
                        <ListHeadCell>Total</ListHeadCell>
                        <ListHeadCell>Paid Payment</ListHeadCell>
                        <ListHeadCell>Due</ListHeadCell>
                        <ListHeadCell>Payment Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Action
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {purchases.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No purchases found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a purchase or adjust your
                                        filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            purchases.data.map((purchase) => {
                                const state = paymentState(purchase);
                                return (
                                    <ListRow key={purchase.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/purchases/${purchase.id}`}
                                                className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {purchase.purchase_no}
                                            </Link>
                                        </ListCell>
                                        <ListCell>
                                            {purchase.supplier?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {String(
                                                purchase.purchase_date,
                                            ).slice(0, 10)}
                                        </ListCell>
                                        <ListCell>
                                            {purchase.items_count ?? 0}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {Number(
                                                    purchase.total ?? 0,
                                                ).toLocaleString('en-US', {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {Number(
                                                    purchase.paid_amount ?? 0,
                                                ).toLocaleString('en-US', {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {Number(
                                                    purchase.due_amount ?? 0,
                                                ).toLocaleString('en-US', {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </span>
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
                                                        Purchase actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/purchases/${purchase.id}`}
                                                        >
                                                            <ExternalLink className="size-4" />{' '}
                                                            View Purchase
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {canReturn && (
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/purchases/${purchase.id}/returns/create`}
                                                            >
                                                                <Undo2 className="size-4" />{' '}
                                                                Purchase return
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {canUpdate && (
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/purchases/${purchase.id}/edit`}
                                                            >
                                                                <Edit3 className="size-4" />{' '}
                                                                Edit purchase
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {canPay && (
                                                        <DropdownMenuItem
                                                            disabled={
                                                                Number(
                                                                    purchase.due_amount ??
                                                                        0,
                                                                ) <= 0
                                                            }
                                                            onSelect={() => {
                                                                setPayNowPurchase(
                                                                    purchase,
                                                                );
                                                                setPayNowOpen(
                                                                    true,
                                                                );
                                                            }}
                                                        >
                                                            <HandCoins className="size-4" />{' '}
                                                            Pay Now
                                                        </DropdownMenuItem>
                                                    )}
                                                    <DropdownMenuItem
                                                        onSelect={() => {
                                                            setPaymentsPurchase(
                                                                purchase,
                                                            );
                                                            setPaymentsOpen(
                                                                true,
                                                            );
                                                        }}
                                                    >
                                                        <Wallet className="size-4" />{' '}
                                                        View payments
                                                    </DropdownMenuItem>
                                                    {canDelete && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                variant="destructive"
                                                                onSelect={() =>
                                                                    setDeleting(
                                                                        purchase,
                                                                    )
                                                                }
                                                            >
                                                                <Trash2 className="size-4" />{' '}
                                                                Cancel purchase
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
                        Showing {purchases.data.length} of{' '}
                        {purchases.total.toLocaleString()} purchases
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                purchases.current_page > 1
                                    ? pageHref(purchases.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {purchases.current_page} of{' '}
                            {purchases.last_page}
                        </span>
                        <Page
                            href={
                                purchases.current_page < purchases.last_page
                                    ? pageHref(purchases.current_page + 1)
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
                onOpenChange={(open) => !open && setDeleting(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Cancel Purchase?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to cancel purchase “
                                    {deleting?.purchase_no}”? Only unpaid
                                    purchases without returns can be cancelled.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleting(null)}
                        >
                            Keep
                        </Button>
                        <Button variant="destructive" onClick={confirmDelete}>
                            Cancel Purchase
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <PurchasePaymentsDialog
                open={paymentsOpen}
                purchase={
                    purchases.data.find(
                        (row) => row.id === paymentsPurchase?.id,
                    ) ?? paymentsPurchase
                }
                canPay={canPay}
                onOpenChange={setPaymentsOpen}
            />
            <PurchasePayNowDialog
                open={payNowOpen}
                purchase={
                    purchases.data.find(
                        (row) => row.id === payNowPurchase?.id,
                    ) ?? payNowPurchase
                }
                onOpenChange={setPayNowOpen}
            />
        </main>
    );
}

function Summary({
    label,
    value,
    money,
}: {
    label: string;
    value: number | string;
    money?: boolean;
}) {
    const display = money
        ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
        : Number(value).toLocaleString();
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {display}
            </span>
        </div>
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
        { title: 'Purchase List', href: '/purchases' },
    ] satisfies BreadcrumbItem[],
};
