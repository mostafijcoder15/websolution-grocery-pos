import { Link } from '@inertiajs/react';
import { ArrowLeft, ExternalLink, Printer } from 'lucide-react';
import { InfoItem } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { StockMovementRow } from '@/types/stock';

type MovementDetail = StockMovementRow & {
    branch_id: number | null;
    branch?: { id: number; name: string } | null;
    company?: { id: number; name: string } | null;
    reference_id: number | null;
    notes: string | null;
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
    batch?: {
        id: number;
        batch_no: string;
        expiry_date: string | null;
    } | null;
    created_at: string;
};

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

function formatDateTime(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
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

export default function Show({
    movement,
    referenceLabel,
    sourceHref,
}: {
    movement: MovementDetail;
    referenceLabel: string;
    sourceHref: string | null;
}) {
    const inbound = movement.movement_type === 'IN';

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 print:max-w-none print:p-0">
            <div className="print:hidden">
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/movements">
                        <ArrowLeft className="size-4" /> Back to movements
                    </Link>
                </Button>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Movement #{movement.id}
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            {movement.product?.name ?? `#${movement.product_id}`}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            {referenceLabel} · {movement.reference_no ?? '—'} ·{' '}
                            {formatDateTime(movement.created_at)}
                        </p>
                    </div>
                    <span className="flex flex-wrap gap-2">
                        <StatusDot
                            dotClassName={
                                inbound ? 'bg-emerald-500' : 'bg-red-500'
                            }
                            textClassName={
                                inbound ? 'text-emerald-700' : 'text-red-700'
                            }
                        >
                            {movement.movement_type}{' '}
                            {qty(movement.quantity)}{' '}
                            {movement.product?.unit?.short_code ?? ''}
                        </StatusDot>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => window.print()}
                        >
                            <Printer className="size-3.5" /> Print
                        </Button>
                        {sourceHref && (
                            <Button size="sm" asChild>
                                <Link href={sourceHref}>
                                    <ExternalLink className="size-3.5" /> View
                                    Source
                                </Link>
                            </Button>
                        )}
                    </span>
                </div>
            </div>

            <div className="hidden print:block">
                <h1 className="text-xl font-bold">
                    Stock Movement #{movement.id}
                </h1>
                <p className="text-sm text-slate-600">
                    {movement.company?.name ?? ''} · {referenceLabel} ·{' '}
                    {movement.reference_no ?? ''} ·{' '}
                    {formatDateTime(movement.created_at)}
                </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Product</CardTitle>
                        <CardDescription>
                            What moved.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Product"
                            value={movement.product?.name}
                        />
                        <InfoItem
                            label="SKU"
                            value={movement.product?.sku}
                            mono
                        />
                        <InfoItem
                            label="Code"
                            value={movement.product?.code}
                            mono
                        />
                        <InfoItem
                            label="Barcode"
                            value={movement.product?.primaryBarcode?.code}
                            mono
                        />
                        <InfoItem
                            label="Category"
                            value={movement.product?.category?.name}
                        />
                        <InfoItem
                            label="Brand"
                            value={movement.product?.brand?.name}
                        />
                        <InfoItem
                            label="Unit"
                            value={movement.product?.unit?.name}
                        />
                        <InfoItem
                            label="Batch"
                            value={movement.batch?.batch_no}
                            mono
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Movement</CardTitle>
                        <CardDescription>
                            Direction, quantities and valuation.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl className="space-y-1 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Direction</dt>
                                <dd className="font-mono font-semibold">
                                    {movement.movement_type}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Quantity</dt>
                                <dd className="font-mono">
                                    {inbound ? '+' : '−'}
                                    {qty(movement.quantity)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Balance after</dt>
                                <dd className="font-mono">
                                    {qty(movement.balance_after)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Unit cost</dt>
                                <dd className="font-mono">
                                    {money(movement.unit_cost)}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Total cost</dt>
                                <dd className="font-mono">
                                    {money(
                                        Number(movement.quantity ?? 0) *
                                            Number(movement.unit_cost ?? 0),
                                    )}
                                </dd>
                            </div>
                        </dl>
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Inventory</CardTitle>
                        <CardDescription>
                            Where the stock sat.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Warehouse"
                            value={movement.warehouse?.name}
                        />
                        <InfoItem
                            label="Branch"
                            value={
                                movement.branch?.name ??
                                movement.warehouse?.branch?.name
                            }
                        />
                        <InfoItem
                            label="Reference"
                            value={movement.reference_no}
                            mono
                        />
                        <InfoItem
                            label="Reference Type"
                            value={referenceLabel}
                        />
                        <InfoItem
                            label="Expiry"
                            value={formatDate(movement.batch?.expiry_date)}
                        />
                        <InfoItem label="Reason" value={movement.reason} />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Audit</CardTitle>
                        <CardDescription>
                            Immutable trail — movements are never edited.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4">
                        <InfoItem
                            label="Created By"
                            value={movement.creator?.name}
                        />
                        <InfoItem
                            label="Created At"
                            value={formatDateTime(movement.created_at)}
                        />
                        <InfoItem
                            label="Notes"
                            value={movement.notes ?? undefined}
                        />
                        {sourceHref ? (
                            <div className="min-w-0">
                                <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                                    Source
                                </p>
                                <p className="mt-1 text-sm break-words text-slate-700">
                                    <Link
                                        href={sourceHref}
                                        className="font-medium text-[#1e3a5f] hover:underline"
                                    >
                                        View {referenceLabel} →
                                    </Link>
                                </p>
                            </div>
                        ) : (
                            <InfoItem label="Source" value="—" />
                        )}
                    </CardContent>
                </Card>
            </div>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Movements', href: '/inventory/movements' },
        { title: 'Movement Detail', href: '#' },
    ] satisfies BreadcrumbItem[],
};
