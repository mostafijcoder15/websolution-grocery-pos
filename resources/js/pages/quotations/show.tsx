import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRightLeft,
    Copy,
    FileText,
    Pencil,
    Printer,
    RefreshCw,
    ShoppingCart,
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
import { DatePicker } from '@/components/date-picker';
import { Input } from '@/components/ui/input';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

type QuotationDetail = {
    id: number;
    quote_no: string;
    quote_date: string;
    valid_until?: string | null;
    status: string;
    subtotal: string | number;
    discount: string | number;
    tax: string | number;
    total: string | number;
    note?: string | null;
    converted_sale_id?: number | null;
    customer?: {
        id: number;
        name: string;
        phone?: string | null;
        email?: string | null;
        address?: string | null;
    } | null;
    branch?: { id: number; name: string } | null;
    warehouse?: { id: number; name: string } | null;
    company?: { id: number; name: string } | null;
    creator?: { id: number; name: string } | null;
    reference?: string | null;
    terms?: string | null;
    other_charges?: string | number | null;
    convertedSale?: { id: number; sale_no: string } | null;
    items: {
        id: number;
        product_id: number;
        product?: {
            id: number;
            name: string;
            code?: string | null;
            sku?: string | null;
        } | null;
        quantity: string | number;
        unit_price: string | number;
        discount: string | number | null;
        tax_rate: string | number | null;
        tax_amount: string | number | null;
        line_total: string | number;
    }[];
};

const NEXT: Record<string, string[]> = {
    draft: ['sent', 'cancelled'],
    sent: ['accepted', 'rejected', 'expired', 'cancelled'],
    accepted: ['expired', 'cancelled'],
};

export default function Show({
    quotation,
    can,
}: {
    quotation: QuotationDetail;
    can: {
        update: boolean;
        transition: boolean;
        convert: boolean;
        duplicate: boolean;
        renew: boolean;
    };
}) {
    const [showConvert, setShowConvert] = useState(false);
    const [showRenew, setShowRenew] = useState(false);
    const [busy, setBusy] = useState(false);
    const [payMethod, setPayMethod] = useState('cash');
    const [tendered, setTendered] = useState('');
    const [renewDate, setRenewDate] = useState('');

    const transition = (status: string): void => {
        setBusy(true);
        router.patch(
            `/quotations/${quotation.id}/status`,
            { status },
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Status could not be changed.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const convert = (): void => {
        setBusy(true);
        router.post(
            `/quotations/${quotation.id}/convert`,
            {
                payments: [
                    { method: payMethod, amount: String(quotation.total) },
                ],
                tendered: tendered || undefined,
                idempotency_key: `quote-${quotation.id}`,
            },
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Quotation could not be converted.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const next = NEXT[quotation.status] ?? [];

    const duplicate = (): void => {
        setBusy(true);
        router.post(
            `/quotations/${quotation.id}/duplicate`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Quotation could not be duplicated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const renew = (): void => {
        if (!renewDate) {
            toast.error('Pick a new valid-until date.');
            return;
        }
        setBusy(true);
        router.post(
            `/quotations/${quotation.id}/renew`,
            { valid_until: renewDate },
            {
                preserveScroll: true,
                onSuccess: () => setShowRenew(false),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Quotation could not be renewed.',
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
                        <FileText className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Sales · Quotation
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {quotation.quote_no}
                            </h1>
                            <StatusDot
                                dotClassName="bg-sky-500"
                                textClassName="text-sky-700"
                            >
                                {quotation.status}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {String(quotation.quote_date).slice(0, 10)}
                            {quotation.valid_until
                                ? ` · valid until ${String(quotation.valid_until).slice(0, 10)}`
                                : ''}{' '}
                            · {quotation.customer?.name ?? 'Walk-in'}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/quotations">
                            <ArrowLeft className="size-4" />
                            Back
                        </Link>
                    </Button>
                    {can.transition &&
                        next.map((status) => (
                            <Button
                                key={status}
                                variant="outline"
                                size="sm"
                                className="h-9"
                                disabled={busy}
                                onClick={() => transition(status)}
                            >
                                Mark {status}
                            </Button>
                        ))}
                    {can.update && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href={`/quotations/${quotation.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit
                            </Link>
                        </Button>
                    )}
                    {can.duplicate && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            disabled={busy}
                            onClick={duplicate}
                        >
                            <Copy className="size-4" />
                            Duplicate
                        </Button>
                    )}
                    {can.renew && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            onClick={() => setShowRenew(true)}
                        >
                            <RefreshCw className="size-4" />
                            Renew
                        </Button>
                    )}
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href={`/quotations/${quotation.id}/print`}>
                            <Printer className="size-4" />
                            Print
                        </Link>
                    </Button>
                    {can.convert && (
                        <>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9"
                                asChild
                            >
                                <Link href={`/pos?quote_id=${quotation.id}`}>
                                    <ShoppingCart className="size-4" />
                                    Open in POS
                                </Link>
                            </Button>
                            <Button
                                size="sm"
                                className="h-9"
                                onClick={() => setShowConvert(true)}
                            >
                                <ArrowRightLeft className="size-4" />
                                Convert to Sale
                            </Button>
                        </>
                    )}
                </div>
            </header>

            {quotation.convertedSale && (
                <Card>
                    <CardContent className="flex items-center justify-between gap-3 py-3 text-sm">
                        <span className="text-slate-500">
                            Converted to sale{' '}
                            <Link
                                href={`/sales/${quotation.converted_sale_id}`}
                                className="font-mono font-semibold text-[#1e3a5f]"
                            >
                                {quotation.convertedSale.sale_no}
                            </Link>
                        </span>
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={`/sales/${quotation.converted_sale_id}`}
                            >
                                View Sale
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            )}

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>Lines</CardTitle>
                        <CardDescription>
                            {quotation.items.length} line
                            {quotation.items.length === 1 ? '' : 's'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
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
                                            Unit Price
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Discount
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Tax
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Line Total
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {quotation.items.map((item) => (
                                        <tr
                                            key={item.id}
                                            className="border-b border-slate-50 last:border-0"
                                        >
                                            <td className="py-2 pr-3">
                                                <span className="font-medium text-slate-900">
                                                    {(
                                                        item as {
                                                            product_name?: string;
                                                        }
                                                    ).product_name ??
                                                        item.product?.name ??
                                                        `#${item.product_id}`}
                                                </span>
                                                <code className="block text-xs text-slate-400">
                                                    {(item as { sku?: string })
                                                        .sku ??
                                                        item.product?.sku ??
                                                        item.product?.code ??
                                                        ''}
                                                </code>
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(item.quantity)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(item.unit_price)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(item.discount)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(item.tax_amount)}
                                            </td>
                                            <td className="py-2 text-right font-mono font-semibold">
                                                {money(item.line_total)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Quote</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Customer"
                                value={quotation.customer?.name}
                            />
                            <InfoItem
                                label="Branch"
                                value={quotation.branch?.name}
                            />
                            <InfoItem
                                label="Warehouse"
                                value={quotation.warehouse?.name}
                            />
                            <InfoItem
                                label="Reference"
                                value={quotation.reference}
                            />
                            <InfoItem
                                label="Created By"
                                value={quotation.creator?.name}
                            />
                            <InfoItem label="Note" value={quotation.note} />
                            <InfoItem label="Terms" value={quotation.terms} />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Totals</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-2 text-sm">
                            <SummaryRow
                                label="Subtotal"
                                value={money(quotation.subtotal)}
                            />
                            <SummaryRow
                                label="Discount"
                                value={money(quotation.discount)}
                            />
                            <SummaryRow
                                label="Tax"
                                value={money(quotation.tax)}
                            />
                            <SummaryRow
                                label="Other Charges"
                                value={money(quotation.other_charges)}
                            />
                            <SummaryRow
                                label="Grand Total"
                                value={money(quotation.total)}
                                bold
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showConvert} onOpenChange={setShowConvert}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Convert to sale?</DialogTitle>
                        <DialogDescription>
                            Prices, taxes, discounts, credit limits and stock
                            are re-validated by the POS engine at conversion.
                            Total: {money(quotation.total)}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Payment method</span>
                            <select
                                value={payMethod}
                                onChange={(event) =>
                                    setPayMethod(event.target.value)
                                }
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="cash">Cash</option>
                                <option value="card">Card</option>
                                <option value="mobile">
                                    Mobile (bKash / Nagad)
                                </option>
                                <option value="bank">Bank</option>
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">
                                Tendered (optional)
                            </span>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={tendered}
                                onChange={(event) =>
                                    setTendered(event.target.value)
                                }
                                placeholder={String(quotation.total)}
                            />
                        </label>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowConvert(false)}
                        >
                            Cancel
                        </Button>
                        <Button disabled={busy} onClick={convert}>
                            {busy ? 'Converting...' : 'Convert to Sale'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showRenew} onOpenChange={setShowRenew}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Renew quotation?</DialogTitle>
                        <DialogDescription>
                            The quotation keeps its number and history, gets a
                            new validity date, and returns to sent status.
                        </DialogDescription>
                    </DialogHeader>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">
                            New valid-until date
                        </span>
                        <DatePicker
                            id="renew-valid-until"
                            value={renewDate}
                            onChange={setRenewDate}
                            min={new Date().toISOString().slice(0, 10)}
                        />
                    </label>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowRenew(false)}
                        >
                            Cancel
                        </Button>
                        <Button disabled={busy || !renewDate} onClick={renew}>
                            {busy ? 'Renewing...' : 'Renew Quotation'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function SummaryRow({
    label,
    value,
    bold,
}: {
    label: string;
    value: string;
    bold?: boolean;
}) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-slate-500">{label}</span>
            <span
                className={`font-mono ${bold ? 'font-bold text-slate-900' : ''}`}
            >
                {value}
            </span>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Quotations', href: '/quotations' },
        { title: 'Quotation Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
