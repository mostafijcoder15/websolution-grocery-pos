import { Link, router } from '@inertiajs/react';
import { AlertTriangle, ArrowLeft, Undo2 } from 'lucide-react';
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
import type { SaleDetail } from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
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

type ReturnLine = {
    sale_item_id: number;
    quantity: string;
    reason: string;
    condition: string;
};

export default function Create({
    sale,
    alreadyRefunded,
    approvalThreshold,
    canApprove,
    reasons,
}: {
    sale: SaleDetail;
    alreadyRefunded: string;
    approvalThreshold: string;
    canApprove: boolean;
    reasons: { id: number; name: string; category?: string | null }[];
}) {
    const [lines, setLines] = useState<ReturnLine[]>(
        (sale.items ?? []).map((item) => ({
            sale_item_id: item.id,
            quantity: '',
            reason: '',
            condition: 'resalable',
        })),
    );
    const [refundMethod, setRefundMethod] = useState('original');
    const [refundNow, setRefundNow] = useState('');
    const [returnReasonId, setReturnReasonId] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const items = sale.items ?? [];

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

    const estimatedTotal = useMemo(() => {
        let total = 0;
        lines.forEach((line, i) => {
            const item = items[i];
            if (!item || Number(line.quantity) <= 0) return;
            const share =
                Number(item.quantity) > 0
                    ? Number(line.quantity) / Number(item.quantity)
                    : 0;
            const gross = Number(line.quantity) * Number(item.unit_price);
            total +=
                gross -
                Number(item.discount ?? 0) * share +
                Number(item.tax_amount ?? 0) * share;
        });
        return Math.max(0, Math.round(total * 100) / 100);
    }, [lines, items]);

    const needsApproval =
        !canApprove && estimatedTotal >= Number(approvalThreshold);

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
        router.post(
            `/sales/${sale.id}/returns`,
            {
                items: selected,
                refund_method: refundMethod,
                refund_now: refundNow || undefined,
                return_reason_id: returnReasonId
                    ? Number(returnReasonId)
                    : undefined,
                reason: note || undefined,
            },
            {
                preserveScroll: true,
                onSuccess: () => setShowConfirm(false),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Return could not be recorded.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Undo2 className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Sales · Return Items
                        </p>
                        <h1 className="mt-0.5 font-mono text-xl font-bold tracking-tight text-slate-900">
                            {sale.sale_no}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Total {money(sale.total)} · Paid{' '}
                            {money(sale.paid_amount)} · Due{' '}
                            {money(sale.due_amount)} · Already refunded{' '}
                            {money(alreadyRefunded)}
                        </p>
                    </div>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/sales/${sale.id}`}>
                        <ArrowLeft className="size-4" />
                        Back to Sale
                    </Link>
                </Button>
            </header>

            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <CardTitle>Select return quantities</CardTitle>
                            <CardDescription>
                                Return quantity can never exceed the
                                still-returnable quantity. Totals are
                                recalculated on the server.
                            </CardDescription>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            onClick={returnAll}
                        >
                            Return All Eligible Items
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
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
                                    <th className="w-28 py-2 pr-3 text-right font-medium">
                                        Return Qty
                                    </th>
                                    <th className="w-40 py-2 pr-3 font-medium">
                                        Condition
                                    </th>
                                    <th className="w-44 py-2 font-medium">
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
                                        Number(item.quantity) - returned;
                                    const expired = isExpired(
                                        item.batch?.expiry_date,
                                    );
                                    return (
                                        <tr
                                            key={item.id}
                                            className="border-b border-slate-50 align-top last:border-0"
                                        >
                                            <td className="py-2 pr-3">
                                                <span className="font-medium text-slate-900">
                                                    {item.product?.name ??
                                                        `#${item.product_id}`}
                                                </span>
                                                <code className="block text-xs text-slate-400">
                                                    {item.product?.sku ??
                                                        item.product?.code ??
                                                        ''}
                                                    {item.batch?.batch_no
                                                        ? ` · ${item.batch.batch_no}`
                                                        : ''}
                                                    {item.batch?.expiry_date
                                                        ? ` · exp ${String(item.batch.expiry_date).slice(0, 10)}`
                                                        : ''}
                                                </code>
                                                {expired && (
                                                    <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-red-600">
                                                        <AlertTriangle className="size-3" />
                                                        Expired — cannot return
                                                        to sellable stock
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(item.quantity)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(returned)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono font-semibold">
                                                {money(returnable)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(item.unit_price)}
                                            </td>
                                            <td className="py-2 pr-3">
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    step="0.001"
                                                    max={returnable}
                                                    disabled={returnable <= 0}
                                                    value={
                                                        lines[index]
                                                            ?.quantity ?? ''
                                                    }
                                                    onChange={(event) =>
                                                        patchLine(index, {
                                                            quantity:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9 text-right font-mono"
                                                />
                                            </td>
                                            <td className="py-2 pr-3">
                                                <select
                                                    value={
                                                        lines[index]
                                                            ?.condition ??
                                                        'resalable'
                                                    }
                                                    onChange={(event) =>
                                                        patchLine(index, {
                                                            condition:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
                                                >
                                                    {CONDITIONS.map(
                                                        ([value, label]) => (
                                                            <option
                                                                key={value}
                                                                value={value}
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
                                                        lines[index]?.reason ??
                                                        ''
                                                    }
                                                    onChange={(event) =>
                                                        patchLine(index, {
                                                            reason: event.target
                                                                .value,
                                                        })
                                                    }
                                                    placeholder="Optional"
                                                    className="h-9"
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Return reason</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">
                                Reason <span className="text-red-500">*</span>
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
                                    <option key={reason.id} value={reason.id}>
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

                <Card>
                    <CardHeader>
                        <CardTitle>Refund</CardTitle>
                        <CardDescription>
                            The paid share is paid out; the unpaid share reduces
                            the invoice due automatically.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Refund method</span>
                            <select
                                value={refundMethod}
                                onChange={(event) =>
                                    setRefundMethod(event.target.value)
                                }
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="original">
                                    Original payment method
                                </option>
                                <option value="cash">Cash</option>
                                <option value="card">Card</option>
                                <option value="bank">Bank</option>
                                <option value="mobile">
                                    Mobile (bKash / Nagad)
                                </option>
                                <option value="store_credit">
                                    Customer credit
                                </option>
                                <option value="gift_card">Gift card</option>
                                <option value="none">No refund</option>
                            </select>
                        </label>
                        {refundMethod !== 'none' && (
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
                                    placeholder="Full payable share by default"
                                />
                            </label>
                        )}
                        {needsApproval && (
                            <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                Estimated {money(estimatedTotal)} is above the
                                approval threshold ({money(approvalThreshold)}).
                                This return will be held as a draft for manager
                                approval.
                            </p>
                        )}
                        <Button
                            disabled={busy || selected.length === 0}
                            onClick={openConfirm}
                        >
                            {`Review Return (${selected.length} line${selected.length === 1 ? '' : 's'})`}
                        </Button>
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Confirm return</DialogTitle>
                        <DialogDescription>
                            Original invoice {sale.sale_no}. The backend
                            re-validates every quantity before completing.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2 text-sm">
                        <div className="flex justify-between">
                            <span className="text-slate-500">
                                Items returning
                            </span>
                            <span className="font-mono font-semibold">
                                {selected.length} lines
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">
                                Estimated return total
                            </span>
                            <span className="font-mono font-semibold">
                                {money(estimatedTotal)}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">
                                Refund method
                            </span>
                            <span className="font-medium">{refundMethod}</span>
                        </div>
                        {refundMethod !== 'none' && (
                            <div className="flex justify-between">
                                <span className="text-slate-500">
                                    Refund now
                                </span>
                                <span className="font-mono">
                                    {refundNow || 'Full payable share'}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <span className="text-slate-500">Stock action</span>
                            <span className="font-medium">
                                {selected.length - quarantineCount} resalable
                                {quarantineCount > 0 &&
                                    ` · ${quarantineCount} quarantined`}
                            </span>
                        </div>
                        {needsApproval && (
                            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                Will be held as a draft for manager approval.
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowConfirm(false)}
                        >
                            Cancel
                        </Button>
                        <Button disabled={busy} onClick={submit}>
                            {busy ? 'Recording...' : 'Confirm Return'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
        { title: 'Return Items', href: '#' },
    ] satisfies BreadcrumbItem[],
};
