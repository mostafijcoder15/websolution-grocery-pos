import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Banknote,
    BookOpenText,
    Building2,
    MoreHorizontal,
    Package,
    Pencil,
    ShoppingCart,
    Trash2,
    Truck,
    Undo2,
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
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { Purchase, PurchaseLedgerEntry } from '@/types/purchase';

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

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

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

export default function Show({
    purchase,
    ledger,
    canUpdate,
    canDelete,
    canPay,
    canReturn,
    canReceive,
}: {
    purchase: Purchase;
    ledger: PurchaseLedgerEntry[];
    canUpdate: boolean;
    canDelete: boolean;
    canPay: boolean;
    canReturn: boolean;
    canReceive: boolean;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showPayDialog, setShowPayDialog] = useState(false);
    const [payAmount, setPayAmount] = useState('');
    const [payMethod, setPayMethod] = useState('');
    const [payNote, setPayNote] = useState('');
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const state = paymentState(purchase);
    const items = purchase.items ?? [];
    const returns = purchase.returns ?? [];
    const receivings = purchase.receivings ?? [];

    const confirmPay = (): void => {
        if (payAmount.trim() === '' || Number(payAmount) <= 0) {
            toast.error('Enter a payment amount greater than zero.');
            return;
        }
        setBusy(true);
        router.post(
            `/purchases/${purchase.id}/payments`,
            {
                amount: payAmount,
                payment_method: payMethod === '' ? undefined : payMethod,
                note: payNote === '' ? undefined : payNote,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowPayDialog(false);
                    setPayAmount('');
                    setPayMethod('');
                    setPayNote('');
                    toast.success('Payment recorded.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Payment could not be recorded.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/purchases/${purchase.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.purchase as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This purchase could not be cancelled.';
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
                        <ShoppingCart className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Purchases · All Purchases
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {purchase.purchase_no}
                            </h1>
                            <StatusDot
                                dotClassName={state.dot}
                                textClassName={state.text}
                            >
                                {state.label}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {purchase.supplier?.name} · {purchase.branch?.name}{' '}
                            · Total {money(purchase.total)} · Due{' '}
                            {money(purchase.due_amount)}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/purchases">
                            <ArrowLeft className="size-4" />
                            Back to Purchases
                        </Link>
                    </Button>
                    {canPay && (
                        <Button
                            size="sm"
                            onClick={() => setShowPayDialog(true)}
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <Banknote className="size-4" /> Record Payment
                        </Button>
                    )}
                    {canReceive && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link
                                href={`/purchase-receivings/create?purchase_id=${purchase.id}`}
                            >
                                <Package className="size-4" /> Receive Goods
                            </Link>
                        </Button>
                    )}
                    {canReturn && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link
                                href={`/purchases/${purchase.id}/returns/create`}
                            >
                                <Undo2 className="size-4" /> New Return
                            </Link>
                        </Button>
                    )}
                    {canUpdate && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link href={`/purchases/${purchase.id}/edit`}>
                                <Pencil className="size-4" /> Edit
                            </Link>
                        </Button>
                    )}
                    {canDelete && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${purchase.purchase_no}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onClick={() => {
                                        setDeleteError(null);
                                        setShowDeleteDialog(true);
                                    }}
                                    className="text-red-600 focus:text-red-600"
                                >
                                    <Trash2 className="size-4" />
                                    Cancel purchase
                                </DropdownMenuItem>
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
                                <ShoppingCart className="size-4 text-[#1e3a5f]" />
                                Purchase Information
                            </CardTitle>
                            <CardDescription>
                                Supplier, destination and schedule.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Purchase No"
                                value={purchase.purchase_no}
                            />
                            <InfoItem
                                label="Supplier Invoice"
                                value={purchase.reference_no}
                            />
                            <InfoItem
                                label="Supplier"
                                value={purchase.supplier?.name}
                            />
                            <InfoItem
                                label="Purchase Order"
                                value={purchase.purchase_order?.po_no}
                            />
                            <InfoItem
                                label="Branch"
                                value={purchase.branch?.name}
                            />
                            <InfoItem
                                label="Warehouse"
                                value={purchase.warehouse?.name}
                            />
                            <InfoItem
                                label="Purchase Date"
                                value={String(purchase.purchase_date).slice(
                                    0,
                                    10,
                                )}
                            />
                            <InfoItem
                                label="Due Date"
                                value={
                                    purchase.due_date
                                        ? String(purchase.due_date).slice(0, 10)
                                        : null
                                }
                            />
                            <InfoItem
                                label="Company"
                                value={purchase.company?.name}
                            />
                            <InfoItem label="Payment" value={state.label} />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Package className="size-4 text-[#1e3a5f]" />
                                Purchase Items
                            </CardTitle>
                            <CardDescription>
                                {items.length} line
                                {items.length === 1 ? '' : 's'} with received
                                quantities.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {items.length === 0 ? (
                                <EmptyState
                                    icon={Package}
                                    title="No items"
                                    description="This purchase has no line items."
                                    className="py-6"
                                />
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                                <th className="py-2 pr-3 font-medium">
                                                    Product
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Qty
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Received
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Unit Cost
                                                </th>
                                                <th className="py-2 text-right font-medium">
                                                    Line Total
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((item) => (
                                                <tr
                                                    key={item.id}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2 pr-3">
                                                        <span className="font-medium text-slate-900">
                                                            {item.product
                                                                ?.name ??
                                                                `#${item.product_id}`}
                                                        </span>
                                                        {item.product?.code && (
                                                            <code className="block text-xs text-slate-400">
                                                                {
                                                                    item.product
                                                                        .code
                                                                }
                                                            </code>
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(item.quantity)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(
                                                            item.received_quantity,
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(item.unit_cost)}
                                                    </td>
                                                    <td className="py-2 text-right font-mono">
                                                        {money(item.line_total)}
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
                                <BookOpenText className="size-4 text-[#1e3a5f]" />
                                Totals, Returns & Ledger
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Subtotal"
                                value={money(purchase.subtotal)}
                            />
                            <InfoItem
                                label="Discount"
                                value={money(purchase.discount)}
                            />
                            <InfoItem label="Tax" value={money(purchase.tax)} />
                            <InfoItem
                                label="Shipping"
                                value={money(purchase.shipping_cost)}
                            />
                            <InfoItem
                                label="Other Charges"
                                value={money(purchase.other_charges)}
                            />
                            <InfoItem
                                label="Total"
                                value={money(purchase.total)}
                            />
                            <InfoItem
                                label="Paid"
                                value={money(purchase.paid_amount)}
                            />
                            <InfoItem
                                label="Due"
                                value={money(purchase.due_amount)}
                            />
                        </CardContent>
                        <CardContent className="border-t border-slate-100 pt-5">
                            <h3 className="mb-2 text-sm font-semibold text-slate-800">
                                Returns
                            </h3>
                            {returns.length === 0 ? (
                                <p className="text-sm text-slate-500">
                                    No returns recorded for this purchase.
                                </p>
                            ) : (
                                <ul className="grid gap-2">
                                    {returns.map((entry) => (
                                        <li
                                            key={entry.id}
                                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm"
                                        >
                                            <Link
                                                href={`/purchase-returns/${entry.id}`}
                                                className="font-mono font-medium text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {entry.return_no}
                                            </Link>
                                            <span className="text-xs text-slate-500">
                                                {entry.status} ·{' '}
                                                {money(entry.total)}
                                                {Number(
                                                    entry.refund_amount ?? 0,
                                                ) > 0 &&
                                                    ` (refund ${money(entry.refund_amount)})`}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                        <CardContent className="border-t border-slate-100 pt-5">
                            <h3 className="mb-2 text-sm font-semibold text-slate-800">
                                Goods Receivings
                            </h3>
                            {receivings.length === 0 ? (
                                <p className="text-sm text-slate-500">
                                    No goods received for this purchase yet.
                                </p>
                            ) : (
                                <ul className="grid gap-2">
                                    {receivings.map((entry) => (
                                        <li
                                            key={entry.id}
                                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm"
                                        >
                                            <Link
                                                href={`/purchase-receivings/${entry.id}`}
                                                className="font-medium text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {String(
                                                    entry.received_date,
                                                ).slice(0, 10)}{' '}
                                                ·{' '}
                                                {entry.warehouse?.name ?? '—'}
                                            </Link>
                                            <span className="text-xs text-slate-500">
                                                {entry.status === 'completed'
                                                    ? 'Completed'
                                                    : 'In Progress'}{' '}
                                                · {entry.items_count ?? 0}{' '}
                                                lines
                                                {(entry.receivedBy?.name ??
                                                    entry.received_by?.name) &&
                                                    ` · ${entry.receivedBy?.name ?? entry.received_by?.name}`}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                        <CardContent className="border-t border-slate-100 pt-5">
                            <h3 className="mb-2 text-sm font-semibold text-slate-800">
                                Supplier Ledger Entries
                            </h3>
                            {ledger.length === 0 ? (
                                <p className="text-sm text-slate-500">
                                    No ledger entries for this purchase.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                                <th className="py-2 pr-3 font-medium">
                                                    Date
                                                </th>
                                                <th className="py-2 pr-3 font-medium">
                                                    Type
                                                </th>
                                                <th className="py-2 pr-3 font-medium">
                                                    Note
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Amount
                                                </th>
                                                <th className="py-2 text-right font-medium">
                                                    Balance
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {ledger.map((entry) => (
                                                <tr
                                                    key={entry.id}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2 pr-3 whitespace-nowrap text-slate-500">
                                                        {formatDateTime(
                                                            entry.created_at,
                                                        ) ?? '—'}
                                                    </td>
                                                    <td className="py-2 pr-3 capitalize">
                                                        {entry.type}
                                                    </td>
                                                    <td className="py-2 pr-3 text-slate-600">
                                                        {entry.note ?? '—'}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(entry.amount)}
                                                    </td>
                                                    <td className="py-2 text-right font-mono">
                                                        {money(
                                                            entry.balance_after,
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
                            <CardTitle>Payment Status</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem label="Status" value={state.label} />
                            <InfoItem
                                label="Total"
                                value={money(purchase.total)}
                            />
                            <InfoItem
                                label="Paid"
                                value={money(purchase.paid_amount)}
                            />
                            <InfoItem
                                label="Due"
                                value={money(purchase.due_amount)}
                            />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Truck className="size-4 text-[#1e3a5f]" />
                                Parties
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Supplier"
                                value={purchase.supplier?.name}
                            />
                            <InfoItem
                                label="Phone"
                                value={purchase.supplier?.phone}
                            />
                            <InfoItem
                                label="Branch"
                                value={purchase.branch?.name}
                            />
                            <InfoItem
                                label="Warehouse"
                                value={purchase.warehouse?.name}
                            />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Building2 className="size-4 text-[#1e3a5f]" />
                                Record
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Created By"
                                value={purchase.creator?.name}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(purchase.created_at)}
                            />
                            <InfoItem label="Notes" value={purchase.note} />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showPayDialog} onOpenChange={setShowPayDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Record Payment</DialogTitle>
                        <DialogDescription>
                            Due {money(purchase.due_amount)} for{' '}
                            {purchase.purchase_no}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div>
                            <label
                                htmlFor="pay-amount"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Amount
                            </label>
                            <Input
                                id="pay-amount"
                                type="number"
                                min="0"
                                step="0.01"
                                value={payAmount}
                                inputMode="decimal"
                                placeholder="0.00"
                                onChange={(event) =>
                                    setPayAmount(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="pay-method"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Method
                            </label>
                            <select
                                id="pay-method"
                                value={payMethod}
                                onChange={(event) =>
                                    setPayMethod(event.target.value)
                                }
                                className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                            >
                                <option value="">Not set</option>
                                <option value="cash">Cash</option>
                                <option value="bank">Bank Transfer</option>
                                <option value="mobile">Mobile Banking</option>
                                <option value="card">Card</option>
                                <option value="credit">Credit</option>
                            </select>
                        </div>
                        <div>
                            <label
                                htmlFor="pay-note"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Note
                            </label>
                            <Input
                                id="pay-note"
                                value={payNote}
                                maxLength={500}
                                placeholder="Optional note"
                                onChange={(event) =>
                                    setPayNote(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowPayDialog(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            disabled={busy}
                            onClick={confirmPay}
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            Record Payment
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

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
                                <DialogTitle>Cancel Purchase?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to cancel purchase “
                                    {purchase.purchase_no}”? A reversing ledger
                                    entry is posted. This cannot be undone.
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
                            {busy ? 'Cancelling...' : 'Cancel Purchase'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'All Purchases', href: '/purchases' },
        { title: 'Purchase Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
