import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';

type DeadStockDetail = {
    id: number;
    report_date: string;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        category?: { id: number; name: string } | null;
        brand?: { id: number; name: string } | null;
        unit?: { id: number; name: string; short_code: string | null } | null;
        primaryBarcode?: { product_id: number; code: string } | null;
    } | null;
    batch_id: number | null;
    batch?: {
        id: number;
        batch_no: string;
        expiry_date: string | null;
        manufacturing_date: string | null;
        remaining_qty: string | number | null;
        unit_cost: string | number | null;
        supplier?: { id: number; name: string } | null;
    } | null;
    warehouse?: { id: number; name: string } | null;
    branch?: { id: number; name: string } | null;
    company?: { id: number; name: string } | null;
    last_sold_date: string | null;
    days_since_sale: number | null;
    current_stock: string | number | null;
    stock_value: string | number | null;
    status: string;
    action_taken: string | null;
    resolved_by: number | null;
    resolvedBy?: { id: number; name: string } | null;
};

type LivePosition = {
    quantity: string | number;
    reserved_quantity: string | number;
    available: string | number;
    avg_cost: string | number;
    last_sold_at: string | null;
    last_received_at: string | null;
} | null;

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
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

function statusLabel(status: string): string {
    if (status === 'slow_moving') return 'Slow moving';
    if (status === 'obsolete') return 'Obsolete';
    if (status === 'never_sold') return 'Never sold';
    return 'Expired';
}

function statusState(status: string): { dot: string; text: string } {
    if (status === 'expired')
        return { dot: 'bg-red-500', text: 'text-red-700' };
    if (status === 'obsolete')
        return { dot: 'bg-amber-500', text: 'text-amber-700' };
    if (status === 'never_sold')
        return { dot: 'bg-purple-500', text: 'text-purple-700' };
    return { dot: 'bg-sky-500', text: 'text-sky-700' };
}

export default function Show({
    report,
    live,
    expiry,
    canResolve,
}: {
    report: DeadStockDetail;
    live: LivePosition;
    expiry: { key: string; label: string; text: string } | null;
    canResolve: boolean;
}) {
    const [showResolve, setShowResolve] = useState(false);
    const [actionTaken, setActionTaken] = useState('');
    const [busy, setBusy] = useState(false);
    const state = statusState(report.status);
    const stale =
        live !== null &&
        Math.abs(
            Number(live.quantity ?? 0) - Number(report.current_stock ?? 0),
        ) > 0.0005;

    const submitResolve = (): void => {
        setBusy(true);
        router.patch(
            `/inventory/dead-stock/${report.id}/resolve`,
            { action_taken: actionTaken },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowResolve(false);
                    setActionTaken('');
                    toast.success('Clearance action recorded.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Action could not be recorded.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 print:max-w-none print:p-0">
            <div className="print:hidden">
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/dead-stock">
                        <ArrowLeft className="size-4" /> Back to dead stock
                    </Link>
                </Button>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Dead Stock
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            {report.product?.name ?? `#${report.product_id}`}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            {report.warehouse?.name ?? '—'} · reported{' '}
                            {formatDate(report.report_date)}
                        </p>
                    </div>
                    <span className="flex flex-wrap gap-2">
                        <StatusDot
                            dotClassName={state.dot}
                            textClassName={state.text}
                        >
                            {statusLabel(report.status)}
                        </StatusDot>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => window.print()}
                        >
                            <Printer className="size-4" /> Print
                        </Button>
                        {canResolve && (
                            <Button
                                size="sm"
                                onClick={() => setShowResolve(true)}
                            >
                                Resolve
                            </Button>
                        )}
                    </span>
                </div>
            </div>

            {stale && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 print:hidden">
                    Live stock ({qty(live?.quantity)}) differs from this
                    snapshot ({qty(report.current_stock)}). Regenerate the
                    report for current figures.
                </p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Product</CardTitle>
                        <CardDescription>What is idle.</CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Product"
                            value={report.product?.name}
                        />
                        <InfoItem
                            label="SKU"
                            value={report.product?.sku}
                            mono
                        />
                        <InfoItem
                            label="Code"
                            value={report.product?.code}
                            mono
                        />
                        <InfoItem
                            label="Barcode"
                            value={report.product?.primaryBarcode?.code}
                            mono
                        />
                        <InfoItem
                            label="Category"
                            value={report.product?.category?.name}
                        />
                        <InfoItem
                            label="Brand"
                            value={report.product?.brand?.name}
                        />
                        <InfoItem
                            label="Unit"
                            value={report.product?.unit?.name}
                        />
                        <InfoItem
                            label="Batch"
                            value={report.batch?.batch_no}
                            mono
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Inactivity</CardTitle>
                        <CardDescription>
                            Sales-driven classification.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl className="space-y-1 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Last sale</dt>
                                <dd className="font-mono">
                                    {report.last_sold_date
                                        ? formatDate(report.last_sold_date)
                                        : 'Never sold'}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">
                                    Days inactive
                                </dt>
                                <dd className="font-mono">
                                    {report.days_since_sale !== null
                                        ? `${report.days_since_sale} days`
                                        : '—'}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">
                                    Snapshot stock
                                </dt>
                                <dd className="font-mono">
                                    {qty(report.current_stock)}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Locked value</dt>
                                <dd className="font-mono">
                                    {money(report.stock_value)}
                                </dd>
                            </div>
                        </dl>
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Live Position</CardTitle>
                        <CardDescription>
                            Current level alongside the snapshot.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Warehouse"
                            value={report.warehouse?.name}
                        />
                        <InfoItem label="Branch" value={report.branch?.name} />
                        <InfoItem
                            label="On Hand"
                            value={live ? qty(live.quantity) : undefined}
                        />
                        <InfoItem
                            label="Reserved"
                            value={
                                live ? qty(live.reserved_quantity) : undefined
                            }
                        />
                        <InfoItem
                            label="Available"
                            value={live ? qty(live.available) : undefined}
                        />
                        <InfoItem
                            label="Avg Cost"
                            value={live ? money(live.avg_cost) : undefined}
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Batch & Expiry</CardTitle>
                        <CardDescription>
                            Reused expiry classification.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Batch"
                            value={report.batch?.batch_no}
                            mono
                        />
                        <InfoItem
                            label="Expiry"
                            value={formatDate(report.batch?.expiry_date)}
                        />
                        <InfoItem label="Expiry Status" value={expiry?.label} />
                        <InfoItem label="Detail" value={expiry?.text} />
                        <InfoItem
                            label="Supplier"
                            value={report.batch?.supplier?.name}
                        />
                        <InfoItem
                            label="Resolution"
                            value={
                                report.resolvedBy?.name ??
                                (report.resolved_by !== null
                                    ? 'Resolved'
                                    : undefined)
                            }
                        />
                    </CardContent>
                </Card>
            </div>

            {report.action_taken && (
                <Card>
                    <CardHeader>
                        <CardTitle>Clearance Action</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-sm break-words text-slate-700">
                            {report.action_taken}
                        </p>
                    </CardContent>
                </Card>
            )}

            <Dialog open={showResolve} onOpenChange={setShowResolve}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Resolve Dead Stock</DialogTitle>
                        <DialogDescription>
                            Record what was done — discounted sale, transfer,
                            write-off or vendor return.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="action-taken">Action taken</Label>
                        <Input
                            id="action-taken"
                            value={actionTaken}
                            onChange={(event) =>
                                setActionTaken(event.target.value)
                            }
                            placeholder="e.g. 20% clearance"
                            maxLength={2000}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowResolve(false)}
                            disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button onClick={submitResolve} disabled={busy}>
                            {busy ? 'Saving...' : 'Save Resolution'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Dead Stock', href: '/inventory/dead-stock' },
        { title: 'Line Detail', href: '#' },
    ] satisfies BreadcrumbItem[],
};
