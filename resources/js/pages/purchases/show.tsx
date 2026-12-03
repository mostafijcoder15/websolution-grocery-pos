import { Link, router, usePage } from "@inertiajs/react";
import {
    AlertTriangle,
    ArrowLeft,
    Banknote,
    BookOpenText,
    MoreHorizontal,
    Package,
    Pencil,
    Trash2,
    Undo2,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { CompanyLogo } from "@/components/company-logo";
import { DownloadPdfButton } from "@/components/download-pdf-button";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/list-card";
import { useFormatters } from "@/lib/format";
import type { Auth } from "@/types/auth";
import type { BreadcrumbItem } from "@/types/navigation";
import {
    PAYMENT_METHOD_LABELS,
    type Purchase,
    type PurchaseItem,
    type PurchaseLedgerEntry,
    type PurchasePayment,
} from "@/types/purchase";

const DOCUMENT_TABLE_HEAD =
    "bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase";

function formatDateTime(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    }).format(date);
}

function paymentState(purchase: Purchase): {
    dot: string;
    text: string;
    label: string;
} {
    const paid = Number(purchase.paid_amount ?? 0);
    const due = Number(purchase.due_amount ?? 0);
    if (paid <= 0) {
        return { dot: "bg-red-500", text: "text-red-700", label: "Unpaid" };
    }
    if (due <= 0) {
        return {
            dot: "bg-emerald-500",
            text: "text-emerald-700",
            label: "Paid",
        };
    }
    return { dot: "bg-amber-500", text: "text-amber-700", label: "Partial" };
}

function receivingState(items: PurchaseItem[]): string {
    const ordered = items.reduce((sum, item) => sum + Number(item.quantity), 0);
    const received = items.reduce(
        (sum, item) => sum + Number(item.received_quantity ?? 0),
        0,
    );
    if (received <= 0) {
        return "Not Received";
    }
    return received >= ordered ? "Received" : "Partially Received";
}

function MetaItem({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                {label}
            </p>
            <div className="mt-1 text-sm text-slate-800">{children}</div>
        </div>
    );
}

function TotalRow({
    label,
    value,
    emphasis = false,
    tone = "default",
}: {
    label: string;
    value: string;
    emphasis?: boolean;
    tone?: "default" | "negative" | "positive";
}) {
    const valueTone =
        tone === "negative"
            ? "text-red-600"
            : tone === "positive"
              ? "text-emerald-600"
              : "text-slate-800";

    return (
        <div
            className={`flex items-center justify-between gap-4 ${
                emphasis ? "border-t border-slate-200 pt-1.5 font-semibold" : ""
            }`}
        >
            <dt className={emphasis ? "text-slate-900" : "text-slate-500"}>
                {label}
            </dt>
            <dd
                className={`font-mono ${
                    emphasis ? "text-slate-900" : valueTone
                }`}
            >
                {value}
            </dd>
        </div>
    );
}

function SignatureBlock({
    title,
    name,
}: {
    title: string;
    name?: string | null;
}) {
    return (
        <div className="flex flex-col justify-end">
            <div className="h-12" />
            <div className="border-t border-slate-300 pt-2 text-center">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-700 uppercase">
                    {title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                    {name ?? "Name & Signature"}
                </p>
            </div>
        </div>
    );
}

export default function Show({
    purchase,
    payments,
    ledger,
    canUpdate,
    canDelete,
    canPay,
    canReturn,
}: {
    purchase: Purchase;
    payments: PurchasePayment[];
    ledger: PurchaseLedgerEntry[];
    canUpdate: boolean;
    canDelete: boolean;
    canPay: boolean;
    canReturn: boolean;
}) {
    const formatters = useFormatters();
    const company = (usePage().props.auth as Auth | undefined)?.company;
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showPayDialog, setShowPayDialog] = useState(false);
    const [payAmount, setPayAmount] = useState("");
    const [payMethod, setPayMethod] = useState("");
    const [payNote, setPayNote] = useState("");
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const state = paymentState(purchase);
    const items = purchase.items ?? [];
    const returns = purchase.returns ?? [];
    const receivings = purchase.receivings ?? [];
    const money = formatters.moneyExact;
    const totalQuantity = items.reduce(
        (sum, item) => sum + Number(item.quantity ?? 0),
        0,
    );
    const totalReceived = items.reduce(
        (sum, item) => sum + Number(item.received_quantity ?? 0),
        0,
    );

    const confirmPay = (): void => {
        if (payAmount.trim() === "" || Number(payAmount) <= 0) {
            toast.error("Enter a payment amount greater than zero.");
            return;
        }
        setBusy(true);
        router.post(
            `/purchases/${purchase.id}/payments`,
            {
                amount: payAmount,
                payment_method: payMethod === "" ? undefined : payMethod,
                note: payNote === "" ? undefined : payNote,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowPayDialog(false);
                    setPayAmount("");
                    setPayMethod("");
                    setPayNote("");
                    toast.success("Payment recorded.");
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            "Payment could not be recorded.",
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
                    "This purchase could not be cancelled.";
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const invoiceDate = formatters.date(purchase.purchase_date);
    const dueDate = purchase.due_date
        ? formatters.date(purchase.due_date)
        : null;

    return (
        <main className="flex w-full flex-1 flex-col gap-5 p-4 sm:p-6 print:gap-0 print:p-0">
            <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/purchases">
                        <ArrowLeft className="size-4" />
                        Back to Purchases
                    </Link>
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                    {canUpdate && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href={`/purchases/${purchase.id}/edit`}>
                                <Pencil className="size-4" /> Edit
                            </Link>
                        </Button>
                    )}
                    {canReturn && (
                        <Button
                            variant="outline"
                            size="sm"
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
                    {canPay && (
                        <Button
                            size="sm"
                            onClick={() => setShowPayDialog(true)}
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <Banknote className="size-4" /> Record Payment
                        </Button>
                    )}
                    <DownloadPdfButton
                        href={`/purchases/${purchase.id}/print?print=1`}
                        title="Download this purchase invoice as PDF"
                        className="h-9"
                    />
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

            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm [-webkit-print-color-adjust:exact] [print-color-adjust:exact]">
                <div className="h-1.5 bg-[#1b5bb5]" />

                <header className="flex flex-wrap items-start justify-between gap-6 px-6 pt-7 pb-5 sm:px-10">
                    <div className="flex min-w-0 items-start gap-3">
                        <CompanyLogo
                            name={company?.name}
                            logo={company?.logo}
                            size="lg"
                            className="rounded-lg"
                        />
                        <div className="min-w-0">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {company?.name ?? "Company"}
                            </h1>
                            {purchase.branch?.name && (
                                <p className="text-xs text-slate-500">
                                    {purchase.branch.name}
                                </p>
                            )}
                            {purchase.warehouse?.name && (
                                <p className="text-xs text-slate-500">
                                    Warehouse: {purchase.warehouse.name}
                                </p>
                            )}
                        </div>
                    </div>
                    <div className="text-right">
                        <p className="text-[11px] font-bold tracking-[0.22em] text-[#1b5bb5] uppercase">
                            Purchase Invoice
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-900">
                            {purchase.purchase_no}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                            Billed {invoiceDate}
                        </p>
                        <div className="mt-2 flex justify-end">
                            <StatusDot
                                dotClassName={state.dot}
                                textClassName={state.text}
                            >
                                {state.label}
                            </StatusDot>
                        </div>
                    </div>
                </header>

                <section className="grid gap-4 border-y border-slate-200 bg-slate-50/70 px-6 py-4 sm:grid-cols-2 sm:px-10 lg:grid-cols-4">
                    <MetaItem label="Supplier">
                        <p className="font-semibold text-slate-900">
                            {purchase.supplier?.name ?? "—"}
                        </p>
                        {purchase.supplier?.phone && (
                            <p className="text-xs text-slate-500">
                                Mobile: {purchase.supplier.phone}
                            </p>
                        )}
                        {purchase.supplier?.email && (
                            <p className="text-xs text-slate-500">
                                Email: {purchase.supplier.email}
                            </p>
                        )}
                    </MetaItem>
                    <MetaItem label="Invoice Details">
                        <p className="font-mono font-semibold text-slate-900">
                            {purchase.reference_no ?? "—"}
                        </p>
                        <p className="text-xs text-slate-500">
                            PO: {purchase.purchase_order?.po_no ?? "—"}
                        </p>
                        <p className="text-xs text-slate-500">
                            Due: {dueDate ?? "—"}
                        </p>
                    </MetaItem>
                    <MetaItem label="Branch / Warehouse">
                        <p className="font-semibold text-slate-900">
                            {purchase.branch?.name ?? "—"}
                        </p>
                        <p className="text-xs text-slate-500">
                            {purchase.warehouse?.name ?? "—"}
                        </p>
                        <p className="text-xs text-slate-500">
                            {receivingState(items)}
                        </p>
                    </MetaItem>
                    <MetaItem label="Created By">
                        <p className="font-semibold text-slate-900">
                            {purchase.creator?.name ?? "—"}
                        </p>
                        <p className="text-xs text-slate-500">
                            {formatDateTime(purchase.created_at) ?? "—"}
                        </p>
                        {purchase.updater && (
                            <p className="text-xs text-slate-500">
                                Modified by {purchase.updater.name} ·{" "}
                                {formatDateTime(purchase.updated_at) ?? "—"}
                            </p>
                        )}
                    </MetaItem>
                </section>

                <section className="px-6 py-5 sm:px-10">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] border-collapse text-sm">
                            <thead>
                                <tr className="bg-[#1b5bb5] text-left text-[10px] font-semibold tracking-[0.08em] text-white/90 uppercase">
                                    <th className="w-8 px-3 py-2.5 font-semibold">
                                        #
                                    </th>
                                    <th className="px-3 py-2.5 font-semibold">
                                        Item
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Qty
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Received
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Unit Cost
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Discount
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Tax
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-semibold">
                                        Amount
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="py-8">
                                            <EmptyState
                                                icon={Package}
                                                title="No items"
                                                description="This purchase has no line items."
                                                className="py-4"
                                            />
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((item, index) => (
                                        <tr key={item.id} className="align-top">
                                            <td className="px-3 py-3 font-mono text-slate-400">
                                                {index + 1}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span className="font-medium text-slate-900">
                                                    {item.product?.name ??
                                                        `#${item.product_id}`}
                                                </span>
                                                {item.product?.code && (
                                                    <span className="block font-mono text-xs text-slate-400">
                                                        {item.product.code}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                                                {formatters.qty(item.quantity)}
                                                {item.unit?.short_code && (
                                                    <span className="ml-1 text-xs text-slate-400">
                                                        {item.unit.short_code}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono whitespace-nowrap text-slate-600">
                                                {formatters.qty(
                                                    item.received_quantity ?? 0,
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                                                {money(item.unit_cost)}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono whitespace-nowrap text-slate-600">
                                                {money(item.discount)}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono whitespace-nowrap text-slate-600">
                                                {money(item.tax_amount)}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                                {money(item.line_total)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                            <tfoot className="border-t border-slate-200 bg-slate-50/70">
                                <tr>
                                    <td
                                        colSpan={2}
                                        className="px-3 py-2.5 text-right text-sm font-semibold text-slate-500"
                                    >
                                        Total quantity
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                        {formatters.qty(totalQuantity)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                        {formatters.qty(totalReceived)}
                                    </td>
                                    <td
                                        colSpan={4}
                                        className="px-3 py-2.5 text-right text-[11px] text-slate-400"
                                    >
                                        {items.length} line
                                        {items.length === 1 ? "" : "s"}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </section>

                <section className="flex flex-wrap items-start justify-between gap-6 px-6 pb-5 sm:px-10">
                    <div className="max-w-sm min-w-0">
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                            Note
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                            {purchase.note || "—"}
                        </p>
                    </div>

                    <dl className="w-full max-w-xs space-y-1.5 text-sm">
                        <TotalRow
                            label="Subtotal"
                            value={money(purchase.subtotal)}
                        />
                        <TotalRow
                            label="Discount"
                            value={`−${money(purchase.discount)}`}
                            tone="negative"
                        />
                        <TotalRow label="Tax" value={money(purchase.tax)} />
                        <TotalRow
                            label="Shipping"
                            value={money(purchase.shipping_cost)}
                        />
                        <TotalRow
                            label="Other Charges"
                            value={money(purchase.other_charges)}
                        />
                        <TotalRow
                            label="Grand Total"
                            value={money(purchase.total)}
                            emphasis
                        />
                        <TotalRow
                            label="Paid"
                            value={money(purchase.paid_amount)}
                            tone="positive"
                        />
                        <TotalRow
                            label="Balance Due"
                            value={money(purchase.due_amount)}
                            tone={
                                Number(purchase.due_amount ?? 0) > 0
                                    ? "negative"
                                    : "positive"
                            }
                            emphasis
                        />
                    </dl>
                </section>

                <section className="grid grid-cols-3 gap-8 px-6 pt-4 pb-8 sm:px-10 hidden print:block">
                    <SignatureBlock
                        title="Prepared By"
                        name={purchase.creator?.name}
                    />
                    <SignatureBlock title="Received By" />
                    <SignatureBlock title="Authorized By" />
                </section>

                <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-6 py-3 text-xs text-slate-400 sm:px-10">
                    <span>
                        Recorded by {purchase.creator?.name ?? "—"}
                        {formatDateTime(purchase.created_at) &&
                            ` · ${formatDateTime(purchase.created_at)}`}
                    </span>
                    <span>Thank you for your business.</span>
                </footer>
            </article>

            <div className="grid items-start gap-4 lg:grid-cols-2 print:hidden">
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Banknote className="size-4 text-[#1e3a5f]" />
                            Payments
                        </CardTitle>
                        <CardDescription>
                            {payments.length} payment
                            {payments.length === 1 ? "" : "s"} recorded against
                            this invoice.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {payments.length === 0 ? (
                            <p className="text-sm text-slate-500">
                                No payments recorded for this purchase yet.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr
                                            className={`${DOCUMENT_TABLE_HEAD} text-left`}
                                        >
                                            <th className="px-3 py-2">Date</th>
                                            <th className="px-3 py-2">
                                                Method
                                            </th>
                                            <th className="px-3 py-2">Note</th>
                                            <th className="px-3 py-2 text-right">
                                                Amount
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {payments.map((payment) => (
                                            <tr key={payment.id}>
                                                <td className="px-3 py-2 whitespace-nowrap">
                                                    {formatters.date(
                                                        payment.paid_at,
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {payment.method
                                                        ? (PAYMENT_METHOD_LABELS[
                                                              payment.method
                                                          ] ?? payment.method)
                                                        : "—"}
                                                </td>
                                                <td className="px-3 py-2 text-slate-500">
                                                    {payment.note ?? "—"}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono">
                                                    {money(payment.amount)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="hidden">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Undo2 className="size-4 text-[#1e3a5f]" />
                            Returns
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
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
                                            {entry.status} ·{" "}
                                            {money(entry.total)}
                                            {Number(entry.refund_amount ?? 0) >
                                                0 &&
                                                ` (refund ${money(entry.refund_amount)})`}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>

                <Card className="hidden">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Package className="size-4 text-[#1e3a5f]" />
                            Receivings
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {receivings.length === 0 ? (
                            <p className="text-sm text-slate-500">
                                No receivings recorded for this purchase yet.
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
                                            {formatters.date(
                                                entry.received_date,
                                            )}{" "}
                                            · {entry.warehouse?.name ?? "—"}
                                        </Link>
                                        <span className="text-xs text-slate-500">
                                            {entry.status === "completed"
                                                ? "Completed"
                                                : "In Progress"}{" "}
                                            · {entry.items_count ?? 0} lines
                                            {(entry.receivedBy?.name ??
                                                entry.received_by?.name) &&
                                                ` · ${entry.receivedBy?.name ?? entry.received_by?.name}`}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>

                <Card className="hidden lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <BookOpenText className="size-4 text-[#1e3a5f]" />
                            Supplier Ledger Entries
                        </CardTitle>
                        <CardDescription>
                            Ledger postings made by this purchase.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {ledger.length === 0 ? (
                            <p className="text-sm text-slate-500">
                                No ledger entries for this purchase.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr
                                            className={`${DOCUMENT_TABLE_HEAD} text-left`}
                                        >
                                            <th className="px-3 py-2">Date</th>
                                            <th className="px-3 py-2">Type</th>
                                            <th className="px-3 py-2">Note</th>
                                            <th className="px-3 py-2 text-right">
                                                Amount
                                            </th>
                                            <th className="px-3 py-2 text-right">
                                                Balance
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {ledger.map((entry) => (
                                            <tr key={entry.id}>
                                                <td className="px-3 py-2 whitespace-nowrap text-slate-500">
                                                    {formatDateTime(
                                                        entry.created_at,
                                                    ) ?? "—"}
                                                </td>
                                                <td className="px-3 py-2 capitalize">
                                                    {entry.type}
                                                </td>
                                                <td className="px-3 py-2 text-slate-600">
                                                    {entry.note ?? "—"}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono">
                                                    {money(entry.amount)}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono">
                                                    {money(entry.balance_after)}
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

            <Dialog open={showPayDialog} onOpenChange={setShowPayDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Record Payment</DialogTitle>
                        <DialogDescription>
                            Due {money(purchase.due_amount)} for{" "}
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
                            {busy ? "Cancelling..." : "Cancel Purchase"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: "Purchases", href: "/purchases" },
        { title: "Purchase List", href: "/purchases" },
        { title: "Purchase Details", href: "#" },
    ] satisfies BreadcrumbItem[],
};
