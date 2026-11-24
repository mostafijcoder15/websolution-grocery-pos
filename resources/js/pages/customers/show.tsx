import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    FileText,
    MapPin,
    MoreHorizontal,
    Pencil,
    Power,
    ReceiptText,
    ShoppingCart,
    Trash2,
    UserRound,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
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
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Customer,
    CustomerLedgerEntry,
    CustomerSale,
} from '@/types/customer';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function formatDateTime(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

function formatDate(value: string | null | undefined): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

export default function Show({
    customer,
    ledger,
    sales,
    quotations,
    wallet,
    walletTransactions,
    canUpdate,
    canDelete,
    canStatus,
    canPay,
    canViewWallet,
}: {
    customer: Customer;
    ledger: CustomerLedgerEntry[];
    sales: CustomerSale[];
    quotations: {
        id: number;
        quote_no: string;
        quote_date: string;
        valid_until?: string | null;
        total: string | number;
        status: string;
        converted_sale_id?: number | null;
    }[];
    wallet: { balance: string; total_credited: string; total_used: string };
    walletTransactions: {
        id: number;
        type: string;
        amount: string;
        created_at: string;
    }[];
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    canPay: boolean;
    canViewWallet: boolean;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const addresses = customer.addresses ?? [];

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/customers/${customer.id}/status`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Status updated.'),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Status could not be updated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/customers/${customer.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.customer as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This customer could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <UserRound className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Customers · All Customers
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {customer.name}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    customer.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    customer.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-600'
                                }
                            >
                                {customer.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {customer.phone ?? customer.email ?? 'No contact'} ·{' '}
                            {customer.group?.name ?? 'No group'} · Due{' '}
                            {money(customer.current_balance)}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/customers">
                            <ArrowLeft className="size-4" />
                            Back to Customers
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link href={`/customers/${customer.id}/edit`}>
                                <Pencil className="size-4" /> Edit
                            </Link>
                        </Button>
                    )}
                    {canPay && (
                        <Button
                            size="sm"
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                            asChild
                        >
                            <Link
                                href={`/customers/${customer.id}/payments/create`}
                            >
                                <Wallet className="size-4" /> Collect Payment
                            </Link>
                        </Button>
                    )}
                    <Button size="sm" variant="outline" className="h-9" asChild>
                        <Link href={`/customers/${customer.id}/statement`}>
                            <ReceiptText className="size-4" /> Statement
                        </Link>
                    </Button>
                    {(canStatus || canDelete) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${customer.name}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canStatus && (
                                    <DropdownMenuItem
                                        onClick={toggleStatus}
                                        disabled={busy}
                                    >
                                        <Power className="size-4" />
                                        {customer.is_active
                                            ? 'Deactivate'
                                            : 'Activate'}
                                    </DropdownMenuItem>
                                )}
                                {canStatus && canDelete && (
                                    <DropdownMenuSeparator />
                                )}
                                {canDelete && (
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setDeleteError(null);
                                            setShowDeleteDialog(true);
                                        }}
                                        className="text-red-600 focus:text-red-600"
                                    >
                                        <Trash2 className="size-4" />
                                        Delete customer
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <UserRound className="size-4 text-[#1e3a5f]" />
                                Customer Information
                            </CardTitle>
                            <CardDescription>
                                Profile, group and terms.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem label="Name" value={customer.name} />
                            <InfoItem label="Phone" value={customer.phone} />
                            <InfoItem label="Email" value={customer.email} />
                            <InfoItem
                                label="Group"
                                value={
                                    customer.group
                                        ? `${customer.group.name} (${Number(customer.group.discount_percent ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}% off)`
                                        : null
                                }
                            />
                            <InfoItem
                                label="Branch"
                                value={customer.branch?.name}
                            />
                            <InfoItem
                                label="Preferred Branch"
                                value={customer.preferred_branch?.name}
                            />
                            <InfoItem
                                label="Preferred Payment"
                                value={
                                    customer.preferred_payment_method
                                        ? customer.preferred_payment_method
                                              .charAt(0)
                                              .toUpperCase() +
                                          customer.preferred_payment_method.slice(
                                              1,
                                          )
                                        : null
                                }
                            />
                            <InfoItem
                                label="Credit Terms"
                                value={
                                    customer.credit_terms_days !== null
                                        ? `${customer.credit_terms_days} days`
                                        : null
                                }
                            />
                            <InfoItem
                                label="Date of Birth"
                                value={formatDate(customer.date_of_birth)}
                            />
                            <InfoItem label="Gender" value={customer.gender} />
                            <InfoItem
                                label="Tax Number"
                                value={customer.tax_number}
                            />
                            <InfoItem label="Notes" value={customer.notes} />
                        </CardContent>
                    </Card>

                    {canViewWallet && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Wallet className="size-4 text-[#1e3a5f]" />
                                    Store Credit
                                </CardTitle>
                                <CardDescription>
                                    Wallet balance {money(wallet.balance)} ·
                                    credited {money(wallet.total_credited)} ·
                                    used {money(wallet.total_used)}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-2">
                                {walletTransactions.length === 0 ? (
                                    <p className="text-sm text-slate-500">
                                        No store credit activity yet.
                                    </p>
                                ) : (
                                    walletTransactions.map((entry) => (
                                        <div
                                            key={entry.id}
                                            className="flex items-center justify-between gap-2 text-sm"
                                        >
                                            <span className="text-slate-600">
                                                {entry.type}
                                            </span>
                                            <span className="font-semibold">
                                                {money(entry.amount)}
                                            </span>
                                        </div>
                                    ))
                                )}
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-9 w-fit"
                                    asChild
                                >
                                    <Link
                                        href={`/store-credits/wallet/${customer.id}`}
                                    >
                                        <Wallet className="size-4" /> Open
                                        Wallet
                                    </Link>
                                </Button>
                            </CardContent>
                        </Card>
                    )}

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <MapPin className="size-4 text-[#1e3a5f]" />
                                Addresses
                            </CardTitle>
                            <CardDescription>
                                {addresses.length} address
                                {addresses.length === 1 ? '' : 'es'} on file.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {addresses.length === 0 ? (
                                <EmptyState
                                    icon={MapPin}
                                    title="No addresses"
                                    description="Add delivery addresses from the edit page."
                                    className="py-6"
                                />
                            ) : (
                                <ul className="grid gap-2 sm:grid-cols-2">
                                    {addresses.map((address) => (
                                        <li
                                            key={address.id}
                                            className="rounded-lg border border-slate-100 px-3 py-2 text-sm"
                                        >
                                            <p className="flex items-center justify-between font-medium text-slate-900 capitalize">
                                                {address.label}
                                                {address.is_default && (
                                                    <span className="rounded-full bg-[#1e3a5f]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1e3a5f]">
                                                        Default
                                                    </span>
                                                )}
                                            </p>
                                            <p className="mt-1 text-slate-600">
                                                {address.address_line1}
                                                {address.address_line2 &&
                                                    `, ${address.address_line2}`}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {[
                                                    address.city,
                                                    address.postal_code,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ') || '—'}
                                            </p>
                                            {(address.contact_name ||
                                                address.phone) && (
                                                <p className="mt-1 text-xs text-slate-500">
                                                    {address.contact_name}
                                                    {address.contact_name &&
                                                        address.phone &&
                                                        ' · '}
                                                    {address.phone}
                                                </p>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <ShoppingCart className="size-4 text-[#1e3a5f]" />
                                Purchase History
                            </CardTitle>
                            <CardDescription>
                                Latest sales for this customer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {sales.length === 0 ? (
                                <EmptyState
                                    icon={ShoppingCart}
                                    title="No purchases yet"
                                    description="Sales will appear here once POS is live."
                                    className="py-6"
                                />
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                                <th className="py-2 pr-3 font-medium">
                                                    Invoice
                                                </th>
                                                <th className="py-2 pr-3 font-medium">
                                                    Date
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Total
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Paid
                                                </th>
                                                <th className="py-2 text-right font-medium">
                                                    Due
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {sales.map((sale) => (
                                                <tr
                                                    key={sale.id}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2 pr-3 font-mono font-medium">
                                                        {sale.sale_no}
                                                    </td>
                                                    <td className="py-2 pr-3 whitespace-nowrap text-slate-500">
                                                        {formatDateTime(
                                                            sale.created_at,
                                                        ) ?? '—'}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(sale.total)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(
                                                            sale.paid_amount,
                                                        )}
                                                    </td>
                                                    <td className="py-2 text-right font-mono">
                                                        {money(sale.due_amount)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <FileText className="size-4 text-[#1e3a5f]" />
                                Quotation History
                            </CardTitle>
                            <CardDescription>
                                Latest quotations for this customer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {quotations.length === 0 ? (
                                <EmptyState
                                    icon={FileText}
                                    title="No quotations yet"
                                    description="Quotations will appear here once created."
                                    className="py-6"
                                />
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                                <th className="py-2 pr-3 font-medium">
                                                    Quote No
                                                </th>
                                                <th className="py-2 pr-3 font-medium">
                                                    Date
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Amount
                                                </th>
                                                <th className="py-2 pr-3 font-medium">
                                                    Status
                                                </th>
                                                <th className="py-2 font-medium">
                                                    Invoice
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {quotations.map((quote) => (
                                                <tr
                                                    key={quote.id}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2 pr-3 font-mono font-medium">
                                                        <a
                                                            href={`/quotations/${quote.id}`}
                                                            className="hover:text-[#1e3a5f]"
                                                        >
                                                            {quote.quote_no}
                                                        </a>
                                                    </td>
                                                    <td className="py-2 pr-3 whitespace-nowrap text-slate-500">
                                                        {String(
                                                            quote.quote_date,
                                                        ).slice(0, 10)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(quote.total)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-xs">
                                                        {quote.status}
                                                    </td>
                                                    <td className="py-2 font-mono text-xs">
                                                        {quote.converted_sale_id ? (
                                                            <a
                                                                href={`/sales/${quote.converted_sale_id}`}
                                                                className="hover:text-[#1e3a5f]"
                                                            >
                                                                #
                                                                {
                                                                    quote.converted_sale_id
                                                                }
                                                            </a>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Wallet className="size-4 text-[#1e3a5f]" />
                                Balance
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Current Due"
                                value={money(customer.current_balance)}
                            />
                            <InfoItem
                                label="Credit Limit"
                                value={
                                    customer.credit_limit !== null
                                        ? money(customer.credit_limit)
                                        : 'No limit'
                                }
                            />
                            <InfoItem
                                label="Opening Balance"
                                value={money(customer.opening_balance)}
                            />
                            <InfoItem
                                label="Total Spent"
                                value={money(customer.total_spent)}
                            />
                            <InfoItem
                                label="Total Visits"
                                value={
                                    customer.total_visits !== null
                                        ? String(customer.total_visits)
                                        : null
                                }
                            />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Ledger</CardTitle>
                            <CardDescription>
                                Latest 20 entries.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {ledger.length === 0 ? (
                                <p className="text-sm text-slate-500">
                                    No ledger entries yet.
                                </p>
                            ) : (
                                <ul className="grid gap-2">
                                    {ledger.map((entry) => (
                                        <li
                                            key={entry.id}
                                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm"
                                        >
                                            <div className="min-w-0">
                                                <p className="font-medium text-slate-900 capitalize">
                                                    {entry.type}
                                                </p>
                                                <p className="truncate text-xs text-slate-500">
                                                    {entry.note ?? '—'}
                                                </p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p className="font-mono">
                                                    {money(entry.amount)}
                                                </p>
                                                <p className="font-mono text-xs text-slate-500">
                                                    bal{' '}
                                                    {money(entry.balance_after)}
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog
                open={showDeleteDialog}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setShowDeleteDialog(false);
                        setDeleteError(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Customer?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {customer.name}”? Customers with sales
                                    history or remaining dues cannot be deleted.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    {deleteError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {deleteError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                                setShowDeleteDialog(false);
                                setDeleteError(null);
                            }}
                        >
                            Keep
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmDelete}
                        >
                            {busy ? 'Deleting...' : 'Delete Customer'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers' },
        { title: 'All Customers', href: '/customers' },
        { title: 'Customer Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
