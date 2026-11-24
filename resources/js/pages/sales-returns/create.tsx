import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Calculator,
    ChevronDown,
    ClipboardList,
    Info,
    Lock,
    Receipt,
    Save,
    Undo2,
    Wallet,
    Warehouse,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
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
import { Input } from '@/components/ui/input';
import type { BreadcrumbItem } from '@/types/navigation';
import type { EditingReturn, SaleDetail } from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

function isExpired(expiry: string | null | undefined): boolean {
    if (!expiry) return false;
    return new Date(expiry).getTime() < Date.now();
}

const CONDITIONS = [
    ['resalable', 'Good / Resalable'],
    ['damaged', 'Damaged'],
    ['expired', 'Expired'],
    ['opened', 'Opened'],
    ['defective', 'Defective'],
    ['other', 'Other'],
] as const;

const METHOD_LABELS: Record<string, string> = {
    original: 'Original payment method',
    cash: 'Cash',
    card: 'Card',
    bank: 'Bank',
    mobile: 'Mobile (bKash / Nagad)',
    store_credit: 'Customer credit',
    gift_card: 'Gift card',
    none: 'No refund',
};

type ReturnLine = {
    sale_item_id: number;
    quantity: string;
    reason: string;
    condition: string;
};

type LineShare = {
    gross: number;
    discount: number;
    tax: number;
    lineTotal: number;
    inclusive: boolean;
    active: boolean;
};

export default function Create({
    sale,
    alreadyRefunded,
    approvalThreshold,
    canApprove,
    reasons,
    editingReturn = null,
}: {
    sale: SaleDetail;
    alreadyRefunded: string;
    approvalThreshold: string;
    canApprove: boolean;
    reasons: { id: number; name: string; category?: string | null }[];
    editingReturn?: EditingReturn | null;
}) {
    const editing = editingReturn ?? null;
    const [lines, setLines] = useState<ReturnLine[]>(() =>
        (sale.items ?? []).map((item) => {
            const existing = editing?.items.find(
                (line) => line.sale_item_id === item.id,
            );
            return {
                sale_item_id: item.id,
                quantity: existing ? String(Number(existing.quantity)) : '',
                reason: existing?.reason ?? '',
                condition: existing?.condition ?? 'resalable',
            };
        }),
    );
    const [refundMethod, setRefundMethod] = useState(
        editing?.refund_method ?? 'original',
    );
    const [refundNow, setRefundNow] = useState('');
    const [restockingFeeRate, setRestockingFeeRate] = useState(
        editing?.restocking_fee_rate != null
            ? String(Number(editing.restocking_fee_rate))
            : '',
    );
    const [returnReasonId, setReturnReasonId] = useState(
        editing?.return_reason_id != null
            ? String(editing.return_reason_id)
            : '',
    );
    const [note, setNote] = useState(editing?.reason ?? '');
    const [busy, setBusy] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const items = sale.items ?? [];

    const allFullyReturned = useMemo(
        () =>
            items.length > 0 &&
            items.every(
                (item) =>
                    Number(item.quantity) -
                        Number(item.returned_quantity ?? 0) <=
                    0,
            ),
        [items],
    );

    const patchLine = (index: number, patch: Partial<ReturnLine>): void =>
        setLines((prev) =>
            prev.map((line, i) => (i === index ? { ...line, ...patch } : line)),
        );

    const returnAll = (): void =>
        setLines((prev) =>
            prev.map((line, i) => {
                const item = items[i];
                const returnable =
                    Number(item?.quantity ?? 0) -
                    Number(item?.returned_quantity ?? 0);
                return returnable > 0
                    ? { ...line, quantity: String(returnable) }
                    : line;
            }),
        );

    const selected = useMemo(
        () =>
            lines
                .map((line, i) => ({ line, item: items[i] }))
                .filter(({ line }) => Number(line.quantity) > 0)
                .map(({ line }) => ({
                    sale_item_id: line.sale_item_id,
                    quantity: line.quantity,
                    reason: line.reason || undefined,
                    condition: line.condition,
                })),
        [lines, items],
    );

    const quarantineCount = useMemo(
        () =>
            lines.filter(
                (line) =>
                    Number(line.quantity) > 0 && line.condition !== 'resalable',
            ).length,
        [lines],
    );

    /**
     * Mirrors SalesReturnService::priceReturn so the client sees exactly how
     * the server will price the return. Server remains the authority.
     */
    const lineShares = useMemo<LineShare[]>(
        () =>
            items.map((item, index) => {
                const returnQty = Number(lines[index]?.quantity ?? 0);
                const soldQty = Number(item.quantity);
                const active = returnQty > 0 && soldQty > 0;
                const share = active ? returnQty / soldQty : 0;
                const gross = round2(returnQty * Number(item.unit_price));
                const discount = round2(Number(item.discount ?? 0) * share);
                const tax = round2(Number(item.tax_amount ?? 0) * share);
                const inclusive = Boolean(item.product?.tax_inclusive);
                const net = round2(gross - discount);
                const lineTotal = inclusive ? net : round2(net + tax);

                return { gross, discount, tax, lineTotal, inclusive, active };
            }),
        [items, lines],
    );

    const calc = useMemo(() => {
        const totals = lineShares.reduce(
            (acc, share) => ({
                subtotal: round2(acc.subtotal + share.gross),
                discount: round2(acc.discount + share.discount),
                exclusiveTax: round2(
                    acc.exclusiveTax + (share.inclusive ? 0 : share.tax),
                ),
                returnTotal: round2(acc.returnTotal + share.lineTotal),
            }),
            {
                subtotal: 0,
                discount: 0,
                exclusiveTax: 0,
                returnTotal: 0,
            },
        );

        const returnedQty = lines.reduce(
            (sum, line) => sum + Math.max(0, Number(line.quantity) || 0),
            0,
        );

        const feeRate = Math.min(
            100,
            Math.max(0, Number(restockingFeeRate) || 0),
        );
        const fee =
            feeRate > 0 ? round2(totals.returnTotal * (feeRate / 100)) : 0;
        const refund = Math.max(0, round2(totals.returnTotal - fee));

        const saleTotal = Number(sale.total ?? 0);
        const paid = Number(sale.paid_amount ?? 0);
        const paidRatio =
            saleTotal > 0 ? Math.min(1, Math.max(0, paid / saleTotal)) : 0;
        const cashOut = round2(refund * paidRatio);
        const dueReduction = round2(refund - cashOut);

        return {
            lines: selected.length,
            returnedQty,
            subtotal: totals.subtotal,
            discount: totals.discount,
            exclusiveTax: totals.exclusiveTax,
            returnTotal: totals.returnTotal,
            fee,
            feeRate,
            refund,
            cashOut,
            dueReduction,
        };
    }, [lineShares, lines, restockingFeeRate, selected.length, sale]);

    const needsApproval =
        !canApprove && calc.refund >= Number(approvalThreshold);

    const openConfirm = (): void => {
        if (selected.length === 0) {
            toast.error('Enter a return quantity for at least one line.');
            return;
        }
        if (!returnReasonId && !note.trim()) {
            toast.error('A return reason is required.');
            return;
        }
        setShowConfirm(true);
    };

    const submit = (): void => {
        setBusy(true);
        const payload = {
            items: selected,
            refund_method: refundMethod,
            restocking_fee_rate: restockingFeeRate || undefined,
            return_reason_id: returnReasonId
                ? Number(returnReasonId)
                : undefined,
            reason: note || undefined,
            ...(editing ? {} : { refund_now: refundNow || undefined }),
        };
        const url = editing
            ? `/sales-returns/${editing.id}`
            : `/sales/${sale.id}/returns`;
        const onSuccess = (): void => {
            setShowConfirm(false);
        };
        const onError = (errors: Record<string, string>): void => {
            toast.error(
                (Object.values(errors)[0] as string | undefined) ??
                    'Return could not be saved.',
            );
        };
        const onFinish = (): void => {
            setBusy(false);
        };
        const visitOptions = {
            preserveScroll: true,
            onSuccess,
            onError,
            onFinish,
        };

        if (editing) {
            router.patch(url, payload, visitOptions);
            return;
        }

        router.post(url, payload, visitOptions);
    };

    return (
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Undo2 className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            {editing
                                ? 'Sales · Edit Draft Return'
                                : 'Sales · Return Items'}
                        </p>
                        <h1 className="mt-0.5 font-mono text-xl font-bold tracking-tight text-slate-900">
                            {editing ? editing.return_no : sale.sale_no}
                        </h1>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                                Invoice total{' '}
                                <strong className="font-mono text-slate-900">
                                    {money(sale.total)}
                                </strong>
                            </span>
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                                Paid{' '}
                                <strong className="font-mono">
                                    {money(sale.paid_amount)}
                                </strong>
                            </span>
                            <span
                                className={`rounded-full border px-2 py-0.5 ${
                                    Number(sale.due_amount) > 0
                                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                                        : 'border-slate-200 bg-slate-50 text-slate-600'
                                }`}
                            >
                                Due{' '}
                                <strong className="font-mono">
                                    {money(sale.due_amount)}
                                </strong>
                            </span>
                            <span className="flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                                Already refunded{' '}
                                <strong className="font-mono text-slate-900">
                                    {money(alreadyRefunded)}
                                </strong>
                            </span>
                            <span className="flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-800">
                                <Warehouse className="size-3" />
                                Warehouse{' '}
                                <strong>{sale.warehouse?.name ?? '—'}</strong>
                            </span>
                        </div>
                    </div>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link
                        href={
                            editing
                                ? `/sales-returns/${editing.id}`
                                : `/sales/${sale.id}`
                        }
                    >
                        <ArrowLeft className="size-4" />
                        {editing ? 'Back to Return' : 'Back to Sale'}
                    </Link>
                </Button>
            </header>

            <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_370px]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <CardTitle>
                                        Select return quantities
                                    </CardTitle>
                                    <CardDescription>
                                        Return quantity can never exceed the
                                        still-returnable quantity. Per-line
                                        discount and tax shares are credited
                                        pro-rata.
                                    </CardDescription>
                                </div>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-9"
                                    onClick={returnAll}
                                    disabled={allFullyReturned}
                                >
                                    Return All Eligible Items
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {sale.warehouse?.name && (
                                <p className="mb-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                                    <Warehouse className="size-3.5 shrink-0 text-slate-400" />
                                    Returned stock goes back to{' '}
                                    <strong className="font-medium text-slate-700">
                                        {sale.warehouse.name}
                                    </strong>
                                    {sale.branch?.name
                                        ? ` (${sale.branch.name})`
                                        : ''}
                                </p>
                            )}
                            {allFullyReturned && (
                                <p className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                    Every line on this invoice has already been
                                    fully returned. No further return is
                                    possible.
                                </p>
                            )}
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[880px] text-sm">
                                    <thead>
                                        <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                            <th className="py-2 pr-3 font-medium">
                                                Product
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Sold
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Returned
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Returnable
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Unit Price
                                            </th>
                                            <th className="w-32 py-2 pr-3 text-right font-medium">
                                                Return Qty
                                            </th>
                                            <th className="py-2 pr-3 text-right font-medium">
                                                Line Total
                                            </th>
                                            <th className="w-40 py-2 pr-3 font-medium">
                                                Condition
                                            </th>
                                            <th className="w-40 py-2 font-medium">
                                                Line Reason
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((item, index) => {
                                            const returned = Number(
                                                item.returned_quantity ?? 0,
                                            );
                                            const returnable =
                                                Number(item.quantity) -
                                                returned;
                                            const share = lineShares[index];
                                            const expired = isExpired(
                                                item.batch?.expiry_date,
                                            );
                                            const taxRate = Number(
                                                item.tax_rate ?? 0,
                                            );
                                            return (
                                                <tr
                                                    key={item.id}
                                                    className="border-b border-slate-50 align-top last:border-0"
                                                >
                                                    <td className="py-2 pr-3">
                                                        <span className="font-medium text-slate-900">
                                                            {item.product
                                                                ?.name ??
                                                                `#${item.product_id}`}
                                                        </span>
                                                        <code className="block text-xs text-slate-400">
                                                            {item.product
                                                                ?.sku ??
                                                                item.product
                                                                    ?.code ??
                                                                ''}
                                                            {item.batch
                                                                ?.batch_no
                                                                ? ` · ${item.batch.batch_no}`
                                                                : ''}
                                                            {item.batch
                                                                ?.expiry_date
                                                                ? ` · exp ${String(item.batch.expiry_date).slice(0, 10)}`
                                                                : ''}
                                                        </code>
                                                        {expired && (
                                                            <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-red-600">
                                                                <AlertTriangle className="size-3" />
                                                                Expired — cannot
                                                                return to
                                                                sellable stock
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {qty(item.quantity)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {qty(returned)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono font-semibold">
                                                        {qty(returnable)}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono">
                                                        {money(item.unit_price)}
                                                        <span className="block font-sans text-[10px] font-normal text-slate-400">
                                                            {taxRate > 0
                                                                ? `tax ${taxRate}% ${share?.inclusive ? 'incl.' : 'excl.'}`
                                                                : 'no tax'}
                                                        </span>
                                                    </td>
                                                    <td className="py-2 pr-3">
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            step="0.001"
                                                            max={returnable}
                                                            disabled={
                                                                returnable <= 0
                                                            }
                                                            value={
                                                                lines[index]
                                                                    ?.quantity ??
                                                                ''
                                                            }
                                                            onChange={(event) =>
                                                                patchLine(
                                                                    index,
                                                                    {
                                                                        quantity:
                                                                            event
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                            className="h-9 text-right font-mono"
                                                        />
                                                        {share?.active && (
                                                            <span className="mt-1 block text-right text-[10px] text-slate-400">
                                                                disc −
                                                                {money(
                                                                    share.discount,
                                                                )}
                                                                {' · '}tax +
                                                                {money(
                                                                    share.tax,
                                                                )}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="py-2 pr-3 text-right font-mono font-semibold text-slate-900">
                                                        {share?.active
                                                            ? money(
                                                                  share.lineTotal,
                                                              )
                                                            : '—'}
                                                    </td>
                                                    <td className="py-2 pr-3">
                                                        <select
                                                            value={
                                                                lines[index]
                                                                    ?.condition ??
                                                                'resalable'
                                                            }
                                                            onChange={(event) =>
                                                                patchLine(
                                                                    index,
                                                                    {
                                                                        condition:
                                                                            event
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                            className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
                                                        >
                                                            {CONDITIONS.map(
                                                                ([
                                                                    value,
                                                                    label,
                                                                ]) => (
                                                                    <option
                                                                        key={
                                                                            value
                                                                        }
                                                                        value={
                                                                            value
                                                                        }
                                                                    >
                                                                        {label}
                                                                    </option>
                                                                ),
                                                            )}
                                                        </select>
                                                    </td>
                                                    <td className="py-2">
                                                        <Input
                                                            value={
                                                                lines[index]
                                                                    ?.reason ??
                                                                ''
                                                            }
                                                            onChange={(event) =>
                                                                patchLine(
                                                                    index,
                                                                    {
                                                                        reason: event
                                                                            .target
                                                                            .value,
                                                                    },
                                                                )
                                                            }
                                                            placeholder="Optional"
                                                            className="h-9"
                                                        />
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    {selected.length > 0 && (
                                        <tfoot>
                                            <tr className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                                                <td
                                                    colSpan={5}
                                                    className="py-2 pr-3 text-right uppercase"
                                                >
                                                    Total selected
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {qty(calc.returnedQty)}
                                                </td>
                                                <td className="py-2 pr-3 text-right font-mono">
                                                    {money(calc.returnTotal)}
                                                </td>
                                                <td
                                                    colSpan={2}
                                                    className="py-2"
                                                >
                                                    <span className="text-[10px] font-normal text-slate-400">
                                                        before restocking fee
                                                    </span>
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Return reason</CardTitle>
                            <CardDescription>
                                Where applicable, pick the closest reason — it
                                feeds return reports and supplier claims.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3 sm:grid-cols-2">
                            <label className="grid gap-1 text-sm">
                                <span className="font-medium">
                                    Reason{' '}
                                    <span className="text-red-500">*</span>
                                </span>
                                <select
                                    value={returnReasonId}
                                    onChange={(event) =>
                                        setReturnReasonId(event.target.value)
                                    }
                                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                                >
                                    <option value="">Select a reason…</option>
                                    {reasons.map((reason) => (
                                        <option
                                            key={reason.id}
                                            value={reason.id}
                                        >
                                            {reason.name}
                                            {reason.category
                                                ? ` (${reason.category})`
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="grid gap-1 text-sm">
                                <span className="font-medium">
                                    Note / Other description
                                </span>
                                <Input
                                    value={note}
                                    onChange={(event) =>
                                        setNote(event.target.value)
                                    }
                                    placeholder="Required when reason is Other"
                                />
                            </label>
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 items-start gap-4 md:grid-cols-2 2xl:sticky 2xl:top-4 2xl:grid-cols-1">
                    <Card className="gap-0 overflow-hidden border-slate-200/80 p-0 shadow-sm">
                        <div className="bg-gradient-to-r from-[#16294a] via-[#1e3a5f] to-[#164e96] px-4 py-3 text-white">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20">
                                        <Calculator className="size-4" />
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-[13px] leading-tight font-semibold whitespace-nowrap">
                                            Return Calculation
                                        </p>
                                        <p className="text-[8px] font-medium tracking-[0.18em] whitespace-nowrap text-white/55 uppercase">
                                            Pro-rata settlement
                                        </p>
                                    </div>
                                </div>
                                <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-1 text-[8px] font-bold tracking-[0.14em] text-emerald-300 uppercase ring-1 ring-emerald-400/30">
                                    <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                                    Live
                                </span>
                            </div>
                        </div>

                        <div className="grid gap-3 px-5 pt-4 pb-5">
                            <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-100">
                                <span className="flex shrink-0 items-center gap-1.5 text-[9px] font-semibold tracking-[0.14em] whitespace-nowrap text-slate-400 uppercase">
                                    <ClipboardList className="size-3.5" />
                                    Returning
                                </span>
                                <span className="font-mono text-[11px] font-semibold whitespace-nowrap text-slate-800 tabular-nums">
                                    {calc.lines} line
                                    {calc.lines === 1 ? '' : 's'} ·{' '}
                                    {qty(calc.returnedQty)} qty
                                </span>
                            </div>

                            <dl className="grid text-[13px]">
                                <CalcRow
                                    label="Subtotal · qty × unit price"
                                    value={money(calc.subtotal)}
                                />
                                <CalcRow
                                    label="Discount · pro-rata"
                                    value={`−${money(calc.discount)}`}
                                    title="Line discount × return qty ÷ sold qty"
                                />
                                <CalcRow
                                    label="Tax · exclusive, pro-rata"
                                    value={`+${money(calc.exclusiveTax)}`}
                                    title="Exclusive tax lines only; tax-inclusive lines embed tax inside the price"
                                />
                                {calc.fee > 0 && (
                                    <CalcRow
                                        label={`Restocking fee · ${calc.feeRate}%`}
                                        value={`−${money(calc.fee)}`}
                                    />
                                )}
                                <CalcRow
                                    label="Return total"
                                    value={money(calc.returnTotal)}
                                    strong
                                    last
                                    title="Subtotal − discount + exclusive tax"
                                />
                            </dl>

                            <div className="rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#1b5bb5] px-4 py-3 text-white shadow-sm ring-1 ring-[#16294a]/40">
                                <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="text-[9px] font-bold tracking-[0.2em] whitespace-nowrap text-white/60 uppercase">
                                            Refund amount
                                        </p>
                                        <p className="mt-0.5 text-[10px] whitespace-nowrap text-white/45">
                                            payable + due
                                        </p>
                                    </div>
                                    <p className="font-mono text-2xl leading-none font-bold whitespace-nowrap tabular-nums">
                                        {money(calc.refund)}
                                    </p>
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <p className="text-[9px] font-semibold tracking-[0.16em] whitespace-nowrap text-slate-400 uppercase">
                                        How it's settled
                                    </p>
                                    {calc.refund > 0 && (
                                        <p className="font-mono text-[9px] whitespace-nowrap text-slate-400 tabular-nums">
                                            {Math.round(
                                                (calc.cashOut / calc.refund) *
                                                    100,
                                            )}
                                            % cash ·{' '}
                                            {Math.round(
                                                (calc.dueReduction /
                                                    calc.refund) *
                                                    100,
                                            )}
                                            % due
                                        </p>
                                    )}
                                </div>
                                <div
                                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 ring-inset"
                                    role="img"
                                    aria-label={`Payable share ${money(calc.cashOut)}, due reduction ${money(calc.dueReduction)}`}
                                >
                                    <div
                                        className="h-full bg-emerald-500 transition-all duration-500"
                                        style={{
                                            width: `${calc.refund > 0 ? (calc.cashOut / calc.refund) * 100 : 0}%`,
                                        }}
                                    />
                                    <div
                                        className="h-full bg-amber-400 transition-all duration-500"
                                        style={{
                                            width: `${calc.refund > 0 ? (calc.dueReduction / calc.refund) * 100 : 0}%`,
                                        }}
                                    />
                                </div>
                                <dl className="mt-2 grid gap-1.5 text-[13px]">
                                    <div
                                        className="flex items-center justify-between gap-3"
                                        title="Refund × paid ÷ sale total (capped by what the invoice was actually paid)"
                                    >
                                        <dt className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-slate-500">
                                            <span className="size-2 rounded-full bg-emerald-500" />
                                            Payable share · cash out
                                        </dt>
                                        <dd className="font-mono font-medium text-slate-800 tabular-nums">
                                            {money(calc.cashOut)}
                                        </dd>
                                    </div>
                                    <div
                                        className="flex items-center justify-between gap-3"
                                        title="Taken off the invoice due and the customer ledger — not paid in cash"
                                    >
                                        <dt className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-slate-500">
                                            <span className="size-2 rounded-full bg-amber-400" />
                                            Unpaid share · due reduction
                                        </dt>
                                        <dd className="font-mono font-medium text-slate-800 tabular-nums">
                                            {money(calc.dueReduction)}
                                        </dd>
                                    </div>
                                </dl>
                            </div>

                            <details className="group rounded-lg border border-slate-200 bg-slate-50 open:bg-white">
                                <summary className="flex cursor-pointer items-center gap-1.5 px-3 py-2 text-[11px] font-medium text-slate-500 select-none [&::-webkit-details-marker]:hidden">
                                    <Info className="size-3.5 shrink-0" />
                                    How we calculate this
                                    <ChevronDown className="ml-auto size-3.5 transition-transform duration-200 group-open:rotate-180" />
                                </summary>
                                <div className="border-t border-slate-200 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
                                    Per line:{' '}
                                    <span className="font-mono text-slate-600">
                                        gross = qty × unit price
                                    </span>
                                    ; discount share ={' '}
                                    <span className="font-mono text-slate-600">
                                        line discount × qty ÷ sold qty
                                    </span>
                                    ; tax share ={' '}
                                    <span className="font-mono text-slate-600">
                                        line tax × qty ÷ sold qty
                                    </span>{' '}
                                    (tax-inclusive lines embed tax inside the
                                    price). Payable share ={' '}
                                    <span className="font-mono text-slate-600">
                                        refund × paid ÷ sale total
                                    </span>
                                    ; the unpaid share reduces the invoice due.
                                    Caps, rounding and the final split are
                                    enforced server-side — figures here are a
                                    live estimate.
                                </div>
                            </details>
                        </div>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Wallet className="size-4 text-[#1b5bb5]" />
                                Refund
                            </CardTitle>
                            <CardDescription>
                                The paid share is paid out; the unpaid share
                                reduces the invoice due automatically.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3">
                            <label className="grid gap-1 text-sm">
                                <span className="font-medium">
                                    Refund method
                                </span>
                                <select
                                    value={refundMethod}
                                    onChange={(event) =>
                                        setRefundMethod(event.target.value)
                                    }
                                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                                >
                                    {Object.entries(METHOD_LABELS).map(
                                        ([value, label]) => (
                                            <option key={value} value={value}>
                                                {label}
                                            </option>
                                        ),
                                    )}
                                </select>
                            </label>
                            {editing ? (
                                <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
                                    This draft has no refund paid yet. Saving
                                    only changes the quantities, reason and
                                    method — the payout happens when a manager
                                    approves the return.
                                </p>
                            ) : (
                                refundMethod !== 'none' && (
                                    <label className="grid gap-1 text-sm">
                                        <span className="font-medium">
                                            Refund now (partial allowed)
                                        </span>
                                        <Input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={refundNow}
                                            onChange={(event) =>
                                                setRefundNow(event.target.value)
                                            }
                                            placeholder={`Up to ${money(calc.cashOut)} payable share`}
                                        />
                                    </label>
                                )
                            )}
                            <label className="grid gap-1 text-sm">
                                <span className="font-medium">
                                    Restocking fee % (optional)
                                </span>
                                <Input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.01"
                                    value={restockingFeeRate}
                                    onChange={(event) =>
                                        setRestockingFeeRate(event.target.value)
                                    }
                                    placeholder="0 = no fee"
                                />
                            </label>
                            {!editing && needsApproval && (
                                <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                    Estimated {money(calc.refund)} is above the
                                    approval threshold (
                                    {money(approvalThreshold)}). This return
                                    will be held as a draft for manager
                                    approval.
                                </p>
                            )}
                            <Button
                                className="h-11 w-full text-sm font-semibold"
                                disabled={busy || selected.length === 0}
                                onClick={openConfirm}
                            >
                                {editing
                                    ? `Save Draft (${selected.length} line${selected.length === 1 ? '' : 's'})`
                                    : `Review Return (${selected.length} line${selected.length === 1 ? '' : 's'})`}
                            </Button>
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
                <DialogContent className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 p-0 sm:max-w-md">
                    {/* Header */}
                    <div className="flex flex-col gap-2 border-b border-slate-100 bg-white px-5 pt-5 pb-4 text-left">
                        <DialogHeader className="gap-0">
                            <div className="flex items-start gap-3">
                                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#1b5bb5] text-white shadow-sm ring-1 ring-[#16294a]/30">
                                    {editing ? (
                                        <Save className="size-5" />
                                    ) : (
                                        <Undo2 className="size-5" />
                                    )}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[9px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                                        {editing
                                            ? 'Sales · Draft Return'
                                            : 'Sales · Return Items'}
                                    </p>
                                    <DialogTitle className="mt-0.5 text-lg font-bold tracking-tight text-slate-900">
                                        {editing
                                            ? 'Save draft changes?'
                                            : 'Confirm return'}
                                    </DialogTitle>
                                </div>
                                <span className="mt-0.5 flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap text-slate-700">
                                    <Receipt className="size-3.5 text-slate-400" />
                                    {editing ? editing.return_no : sale.sale_no}
                                </span>
                            </div>
                            <DialogDescription className="mt-2 text-xs leading-snug text-slate-500">
                                {editing
                                    ? 'Review the updated lines below. The draft stays held for manager approval — no refund is paid out yet.'
                                    : 'Review the settlement below. Quantities and totals are re-checked against the original invoice before anything is recorded.'}
                            </DialogDescription>
                        </DialogHeader>
                    </div>

                    {/* Body */}
                    <div className="grid gap-4 bg-white px-5 py-4">
                        {/* Refund hero */}
                        <div className="rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#1b5bb5] px-4 py-3 text-white shadow-sm ring-1 ring-[#16294a]/40">
                            <div className="flex items-end justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-[9px] font-bold tracking-[0.2em] whitespace-nowrap text-white/60 uppercase">
                                        Refund amount
                                    </p>
                                    <p className="mt-1 text-[10px] leading-tight whitespace-nowrap text-white/50">
                                        Cash to pay out + due to reduce
                                    </p>
                                </div>
                                <p className="font-mono text-[26px] leading-none font-bold whitespace-nowrap tabular-nums">
                                    {money(calc.refund)}
                                </p>
                            </div>
                        </div>

                        {/* Settlement breakdown */}
                        <section>
                            <ConfirmSection
                                icon={<Receipt className="size-3.5" />}
                                label="Settlement summary"
                            />
                            <dl className="grid text-[13px]">
                                <ConfirmRow
                                    label="Items to return"
                                    value={`${calc.lines} line${calc.lines === 1 ? '' : 's'} · ${qty(calc.returnedQty)} qty`}
                                />
                                <ConfirmRow
                                    label="Subtotal · qty × unit price"
                                    value={money(calc.subtotal)}
                                />
                                <ConfirmRow
                                    label="Discount · pro-rata"
                                    value={`−${money(calc.discount)}`}
                                />
                                <ConfirmRow
                                    label="Tax · pro-rata, exclusive"
                                    value={`+${money(calc.exclusiveTax)}`}
                                />
                                {calc.fee > 0 && (
                                    <ConfirmRow
                                        label={`Restocking fee · ${calc.feeRate}%`}
                                        value={`−${money(calc.fee)}`}
                                    />
                                )}
                            </dl>
                        </section>

                        {/* How it's settled */}
                        <section>
                            <ConfirmSection
                                icon={<Wallet className="size-3.5" />}
                                label="How it's settled"
                            />
                            <dl className="grid text-[13px]">
                                <ConfirmRow
                                    label="Payable in cash · est."
                                    value={money(calc.cashOut)}
                                />
                                <ConfirmRow
                                    label="Due balance reduction · est."
                                    value={money(calc.dueReduction)}
                                />
                                <ConfirmRow
                                    label="Refund method"
                                    value={
                                        METHOD_LABELS[refundMethod] ??
                                        refundMethod
                                    }
                                />
                                {editing ? (
                                    <ConfirmRow
                                        label="Refund"
                                        value="Paid out on approval"
                                    />
                                ) : (
                                    refundMethod !== 'none' && (
                                        <ConfirmRow
                                            label="Refund now"
                                            value={
                                                refundNow
                                                    ? money(refundNow)
                                                    : 'Full payable share'
                                            }
                                        />
                                    )
                                )}
                            </dl>
                        </section>

                        {/* Stock */}
                        <section>
                            <ConfirmSection
                                icon={<Warehouse className="size-3.5" />}
                                label="Stock"
                            />
                            <dl className="grid text-[13px]">
                                <ConfirmRow
                                    label="Stock handling"
                                    value={`${selected.length - quarantineCount} resalable${quarantineCount > 0 ? ` · ${quarantineCount} quarantined` : ''}`}
                                    bold
                                    last
                                />
                            </dl>
                        </section>

                        {editing ? (
                            <p className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-snug text-sky-800">
                                <Info className="mt-0.5 size-4 shrink-0" />
                                This draft stays held for manager approval after
                                saving. No refund is paid out until it is
                                approved.
                            </p>
                        ) : (
                            needsApproval && (
                                <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-800">
                                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                    Above the approval threshold (
                                    {money(approvalThreshold)}) — this return
                                    will be held as a draft for manager approval
                                    instead of being recorded immediately.
                                </p>
                            )
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-center gap-1.5 text-[10px] leading-snug text-slate-400">
                            <Lock className="size-3 shrink-0" />
                            Re-checked against the invoice before saving
                        </p>
                        <DialogFooter className="gap-2 sm:flex-row">
                            <Button
                                variant="outline"
                                disabled={busy}
                                onClick={() => setShowConfirm(false)}
                                className="border-slate-200 bg-white"
                            >
                                Cancel
                            </Button>
                            <Button
                                disabled={busy}
                                onClick={submit}
                                className="bg-[#1b5bb5] text-white shadow-sm hover:bg-[#164e96]"
                            >
                                {editing ? (
                                    <Save className="size-4" />
                                ) : (
                                    <Undo2 className="size-4" />
                                )}
                                {editing
                                    ? busy
                                        ? 'Saving…'
                                        : 'Save Draft'
                                    : busy
                                      ? 'Recording…'
                                      : 'Confirm Return'}
                            </Button>
                        </DialogFooter>
                    </div>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function CalcRow({
    label,
    value,
    strong,
    last,
    title,
}: {
    label: string;
    value: string;
    strong?: boolean;
    last?: boolean;
    title?: string;
}) {
    return (
        <div
            className={`flex items-baseline justify-between gap-3 py-1.5 ${last ? '' : 'border-b border-dotted border-slate-200'}`}
            title={title}
        >
            <dt
                className={`${strong ? 'font-medium text-slate-700' : 'text-slate-500'}`}
            >
                {label}
            </dt>
            <dd
                className={`font-mono tabular-nums ${strong ? 'font-bold text-slate-900' : 'text-slate-800'}`}
            >
                {value}
            </dd>
        </div>
    );
}

function ConfirmSection({
    icon,
    label,
}: {
    icon: React.ReactNode;
    label: string;
}) {
    return (
        <div className="mb-1 flex items-center gap-1.5 text-[9px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
            {icon}
            {label}
        </div>
    );
}

function ConfirmRow({
    label,
    value,
    bold,
    last,
}: {
    label: string;
    value: string;
    bold?: boolean;
    last?: boolean;
}) {
    return (
        <div
            className={`flex items-baseline justify-between gap-4 py-1.5 ${last ? '' : 'border-b border-dotted border-slate-200'}`}
        >
            <dt
                className={`${bold ? 'font-medium text-slate-600' : 'text-slate-500'}`}
            >
                {label}
            </dt>
            <dd
                className={`text-right font-mono whitespace-nowrap tabular-nums ${bold ? 'font-bold text-slate-900' : 'text-slate-800'}`}
            >
                {value}
            </dd>
        </div>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
        { title: 'Return', href: '#' },
    ] satisfies BreadcrumbItem[],
};
