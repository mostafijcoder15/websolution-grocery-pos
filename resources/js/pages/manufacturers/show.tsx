import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Factory,
    MapPin,
    MoreHorizontal,
    Package,
    Pencil,
    Phone,
    Power,
    Trash2,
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
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { Manufacturer } from '@/types/manufacturer';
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

function formattedAddress(manufacturer: Manufacturer): string | null {
    const parts = [
        manufacturer.address,
        manufacturer.city,
        manufacturer.state,
        manufacturer.postal_code,
        manufacturer.country,
    ].filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join(', ') : null;
}

export default function Show({
    manufacturer,
    canUpdate,
    canDelete,
    canStatus,
}: {
    manufacturer: Manufacturer;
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
            `/manufacturers/${manufacturer.id}/status`,
            { is_active: !manufacturer.is_active },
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
        router.delete(`/manufacturers/${manufacturer.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.manufacturer as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This manufacturer could not be deleted.';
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
                        <Factory className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Products · Manufacturers
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {manufacturer.name}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    manufacturer.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    manufacturer.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {manufacturer.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            View manufacturer details, contacts and product
                            usage.
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/manufacturers">
                            <ArrowLeft className="size-4" />
                            Back to Manufacturers
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            asChild
                        >
                            <Link
                                href={`/manufacturers/${manufacturer.id}/edit`}
                            >
                                <Pencil className="size-4" />
                                Edit Manufacturer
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
                                    aria-label={`More actions for ${manufacturer.name}`}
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
                                        {manufacturer.is_active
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
                                        Delete manufacturer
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
                                <Factory className="size-4 text-[#1e3a5f]" />
                                Basic Information
                            </CardTitle>
                            <CardDescription>
                                Identity and availability of this manufacturer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Manufacturer Name"
                                value={manufacturer.name}
                            />
                            <InfoItem
                                label="Status"
                                value={
                                    manufacturer.is_active
                                        ? 'Active'
                                        : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Company"
                                value={manufacturer.company?.name}
                            />
                            <InfoItem
                                label="Products Using This Manufacturer"
                                value={String(manufacturer.products_count ?? 0)}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Phone className="size-4 text-[#1e3a5f]" />
                                Contact Information
                            </CardTitle>
                            <CardDescription>
                                How to reach this manufacturer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Contact Person"
                                value={manufacturer.contact_person}
                            />
                            <InfoItem
                                label="Phone"
                                value={manufacturer.phone}
                            />
                            <InfoItem
                                label="Email"
                                value={manufacturer.email}
                            />
                            <InfoItem
                                label="Website"
                                value={manufacturer.website}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <MapPin className="size-4 text-[#1e3a5f]" />
                                Address
                            </CardTitle>
                            <CardDescription>
                                Physical location of this manufacturer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Address"
                                value={manufacturer.address}
                            />
                            <InfoItem label="City" value={manufacturer.city} />
                            <InfoItem
                                label="State / Division"
                                value={manufacturer.state}
                            />
                            <InfoItem
                                label="Postal Code"
                                value={manufacturer.postal_code}
                            />
                            <InfoItem
                                label="Country"
                                value={manufacturer.country}
                            />
                            <InfoItem
                                label="Full Address"
                                value={formattedAddress(manufacturer)}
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
                                Products currently associated with this
                                manufacturer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {(manufacturer.products_count ?? 0) === 0 ? (
                                <EmptyState
                                    icon={Package}
                                    title="No products yet"
                                    description="Products assigned to this manufacturer will be counted here once the Product module is in use."
                                    className="py-6"
                                />
                            ) : (
                                <p className="text-sm text-slate-600">
                                    <span className="text-lg font-bold text-slate-900">
                                        {manufacturer.products_count}
                                    </span>{' '}
                                    product
                                    {(manufacturer.products_count ?? 0) === 1
                                        ? ''
                                        : 's'}{' '}
                                    {manufacturer.products_count === 1
                                        ? 'uses'
                                        : 'use'}{' '}
                                    this manufacturer. Deleting this
                                    manufacturer is blocked while products
                                    reference it.
                                </p>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Operational Status</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Status"
                                value={
                                    manufacturer.is_active
                                        ? 'Active'
                                        : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(manufacturer.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(manufacturer.updated_at)}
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
                                    {manufacturer.is_active
                                        ? 'Deactivate Manufacturer?'
                                        : 'Activate Manufacturer?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {manufacturer.is_active
                                        ? 'Inactive manufacturers are hidden from new product assignments. Existing product relationships are preserved.'
                                        : 'Activate this manufacturer for new product assignments?'}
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
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            {busy
                                ? 'Please wait...'
                                : manufacturer.is_active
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
                                <DialogTitle>Delete Manufacturer?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {manufacturer.name}”? This action cannot be
                                    undone.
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

Show.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Manufacturers', href: '/manufacturers' },
        { title: 'Manufacturer Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
