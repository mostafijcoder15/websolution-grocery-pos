import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRightLeft,
    MoreHorizontal,
    Package,
    Pencil,
    Power,
    Ruler,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
import { Badge } from '@/components/ui/badge';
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
import { EmptyState } from '@/components/ui/empty-state';
import {
    ListBody,
    ListCard,
    ListCardHeader,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
    StatusDot,
} from '@/components/ui/list-card';
import { BASE_TYPE_LABELS, type Unit, type UnitConversion } from '@/types/unit';
import type { BreadcrumbItem } from '@/types/navigation';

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

function formatFactor(value: string | number): string {
    const amount = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(amount)) {
        return String(value);
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

export default function Show({
    unit,
    canUpdate,
    canDelete,
    canStatus,
}: {
    unit: Unit;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [showStatusDialog, setShowStatusDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/units/${unit.id}/status`,
            { is_active: !unit.is_active },
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusy(false);
                    setShowStatusDialog(false);
                },
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/units/${unit.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.unit as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This unit could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const outgoing = unit.outgoing_conversions ?? [];
    const incoming = unit.incoming_conversions ?? [];
    const productUsage =
        (unit.products_count ?? 0) + (unit.purchase_products_count ?? 0);

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Ruler className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Products · Units
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {unit.name}
                            </h1>
                            {unit.short_code && (
                                <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                                    {unit.short_code}
                                </code>
                            )}
                            <StatusDot
                                dotClassName={
                                    unit.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    unit.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {unit.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {BASE_TYPE_LABELS[unit.base_type ?? ''] ??
                                unit.base_type}{' '}
                            · {unit.decimal_places ?? 0} decimal places
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/units">
                            <ArrowLeft className="size-4" />
                            Back to Units
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            asChild
                        >
                            <Link href={`/units/${unit.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Unit
                            </Link>
                        </Button>
                    )}
                    {(canStatus || canDelete) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${unit.name}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canStatus && (
                                    <DropdownMenuItem
                                        onClick={() =>
                                            setShowStatusDialog(true)
                                        }
                                    >
                                        <Power className="size-4" />
                                        {unit.is_active
                                            ? 'Deactivate'
                                            : 'Activate'}
                                    </DropdownMenuItem>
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
                                        Delete unit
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
                                <Ruler className="size-4 text-[#1e3a5f]" />
                                Basic Information
                            </CardTitle>
                            <CardDescription>
                                Identity, measurement type and precision.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem label="Unit Name" value={unit.name} />
                            <InfoItem
                                label="Short Code"
                                value={unit.short_code}
                                mono
                            />
                            <InfoItem
                                label="Base Type"
                                value={
                                    BASE_TYPE_LABELS[unit.base_type ?? ''] ??
                                    unit.base_type
                                }
                            />
                            <InfoItem
                                label="Decimal Places"
                                value={String(unit.decimal_places ?? 0)}
                            />
                            <InfoItem
                                label="Status"
                                value={unit.is_active ? 'Active' : 'Inactive'}
                            />
                            <InfoItem
                                label="Company"
                                value={unit.company?.name}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Package className="size-4 text-[#1e3a5f]" />
                                Product Usage
                            </CardTitle>
                            <CardDescription>
                                Products referencing this unit as base or
                                purchase unit.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {productUsage === 0 ? (
                                <EmptyState
                                    icon={Package}
                                    title="No products yet"
                                    description="Products using this unit will be counted here."
                                    className="py-6"
                                />
                            ) : (
                                <p className="text-sm text-slate-600">
                                    <span className="text-lg font-bold text-slate-900">
                                        {productUsage}
                                    </span>{' '}
                                    product reference
                                    {productUsage === 1 ? '' : 's'}. Deleting
                                    this unit is blocked while products use it.
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    <ListCard>
                        <ListCardHeader
                            icon={ArrowRightLeft}
                            eyebrow="Conversions"
                            title="Conversion Rules"
                            description="Rules converting from or to this unit."
                            count={outgoing.length + incoming.length}
                            actions={
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8"
                                    asChild
                                >
                                    <Link href="/unit-conversions/create">
                                        Add conversion
                                    </Link>
                                </Button>
                            }
                        />
                        {outgoing.length + incoming.length === 0 ? (
                            <div className="p-4 sm:p-5">
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                    <EmptyState
                                        icon={ArrowRightLeft}
                                        title="No conversions for this unit"
                                        description="Add a conversion such as 1 Box = 12 Pieces."
                                    />
                                </div>
                            </div>
                        ) : (
                            <ListTable>
                                <ListHead>
                                    <ListHeadCell>From</ListHeadCell>
                                    <ListHeadCell>To</ListHeadCell>
                                    <ListHeadCell>Factor</ListHeadCell>
                                    <ListHeadCell>Scope</ListHeadCell>
                                    <ListHeadCell>Product</ListHeadCell>
                                </ListHead>
                                <ListBody>
                                    {outgoing.map((conversion) => (
                                        <ConversionRow
                                            key={conversion.id}
                                            from={unit.name}
                                            conversion={conversion}
                                            to={conversion.to_unit?.name ?? '—'}
                                        />
                                    ))}
                                    {incoming.map((conversion) => (
                                        <ConversionRow
                                            key={conversion.id}
                                            from={
                                                conversion.from_unit?.name ??
                                                '—'
                                            }
                                            conversion={conversion}
                                            to={unit.name}
                                        />
                                    ))}
                                </ListBody>
                            </ListTable>
                        )}
                        <ListFooter>
                            <span>
                                {outgoing.length} outgoing · {incoming.length}{' '}
                                incoming
                            </span>
                            <Link
                                href="/unit-conversions"
                                className="font-semibold text-[#1e3a5f] hover:underline"
                            >
                                Manage all conversions
                            </Link>
                        </ListFooter>
                    </ListCard>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Operational Status</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Status"
                                value={unit.is_active ? 'Active' : 'Inactive'}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(unit.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(unit.updated_at)}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>
                                    {unit.is_active
                                        ? 'Deactivate Unit?'
                                        : 'Activate Unit?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {unit.is_active
                                        ? 'Inactive units are hidden from new product and conversion setup. Existing history is preserved.'
                                        : 'Activate this unit for new product and conversion setup?'}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowStatusDialog(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={busy}
                            onClick={toggleStatus}
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            {busy
                                ? 'Please wait...'
                                : unit.is_active
                                  ? 'Deactivate'
                                  : 'Activate'}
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
                                <DialogTitle>Delete Unit?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “{unit.name}
                                    ”? This action cannot be undone.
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
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmDelete}
                        >
                            {busy ? 'Deleting...' : 'Delete'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function ConversionRow({
    from,
    to,
    conversion,
}: {
    from: string;
    to: string;
    conversion: UnitConversion;
}) {
    return (
        <ListRow>
            <ListCell primary>{from}</ListCell>
            <ListCell>{to}</ListCell>
            <ListCell>
                <span className="font-mono font-semibold">
                    {formatFactor(conversion.factor)}
                </span>
            </ListCell>
            <ListCell>
                <Badge variant="outline">
                    {conversion.product_id ? 'Product' : 'Company'}
                </Badge>
            </ListCell>
            <ListCell>
                {conversion.product?.name ?? (
                    <span className="text-slate-400">All products</span>
                )}
            </ListCell>
        </ListRow>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Units', href: '/units' },
        { title: 'Unit Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
