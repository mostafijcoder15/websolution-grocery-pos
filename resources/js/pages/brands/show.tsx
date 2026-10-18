import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ImagePlus,
    MoreHorizontal,
    Package,
    Pencil,
    Power,
    Tags,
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
import type { Brand } from '@/types/brand';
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

function brandInitials(name: string): string {
    const words = name.trim().split(/\s+/).slice(0, 2);
    return words
        .map((word) => word[0])
        .join('')
        .toUpperCase();
}

export default function Show({
    brand,
    canUpdate,
    canDelete,
    canStatus,
}: {
    brand: Brand;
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
            `/brands/${brand.id}/status`,
            { is_active: !brand.is_active },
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
        router.delete(`/brands/${brand.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.brand as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This brand could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    {brand.logo_url ? (
                        <img
                            src={brand.logo_url}
                            alt=""
                            className="size-11 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1"
                        />
                    ) : (
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-xs font-bold text-[#1e3a5f]">
                            {brandInitials(brand.name)}
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Products · Brands
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {brand.name}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    brand.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    brand.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {brand.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            View brand details, logo and product usage.
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/brands">
                            <ArrowLeft className="size-4" />
                            Back to Brands
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            asChild
                        >
                            <Link href={`/brands/${brand.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Brand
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
                                    aria-label={`More actions for ${brand.name}`}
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
                                        {brand.is_active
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
                                        Delete brand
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
                                <Tags className="size-4 text-[#1e3a5f]" />
                                Brand Information
                            </CardTitle>
                            <CardDescription>
                                Identity and availability of this brand.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem label="Brand Name" value={brand.name} />
                            <InfoItem
                                label="Status"
                                value={brand.is_active ? 'Active' : 'Inactive'}
                            />
                            <InfoItem
                                label="Company"
                                value={brand.company?.name}
                            />
                            <InfoItem
                                label="Products Using This Brand"
                                value={String(brand.products_count ?? 0)}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <ImagePlus className="size-4 text-[#1e3a5f]" />
                                Logo Preview
                            </CardTitle>
                            <CardDescription>
                                The logo shown across the catalog and POS.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {brand.logo_url ? (
                                <img
                                    src={brand.logo_url}
                                    alt={`${brand.name} logo`}
                                    className="h-36 rounded-xl border border-slate-200 bg-white object-contain p-4"
                                />
                            ) : (
                                <EmptyState
                                    icon={ImagePlus}
                                    title="No logo uploaded"
                                    description="Upload a logo from the edit page to represent this brand."
                                    className="py-6"
                                />
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Package className="size-4 text-[#1e3a5f]" />
                                Product Usage
                            </CardTitle>
                            <CardDescription>
                                Products currently associated with this brand.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {(brand.products_count ?? 0) === 0 ? (
                                <EmptyState
                                    icon={Package}
                                    title="No products yet"
                                    description="Products assigned to this brand will be listed here once the Product module is in use."
                                    className="py-6"
                                />
                            ) : (
                                <p className="text-sm text-slate-600">
                                    <span className="text-lg font-bold text-slate-900">
                                        {brand.products_count}
                                    </span>{' '}
                                    product
                                    {(brand.products_count ?? 0) === 1
                                        ? ''
                                        : 's'}{' '}
                                    {brand.products_count === 1
                                        ? 'uses'
                                        : 'use'}{' '}
                                    this brand. Deleting this brand is blocked
                                    while products reference it.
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
                                value={brand.is_active ? 'Active' : 'Inactive'}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(brand.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(brand.updated_at)}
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
                                    {brand.is_active
                                        ? 'Deactivate Brand?'
                                        : 'Activate Brand?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {brand.is_active
                                        ? 'Inactive brands are hidden from new product assignments. Existing product relationships are preserved.'
                                        : 'Activate this brand for new product assignments?'}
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
                                : brand.is_active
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
                                <DialogTitle>Delete Brand?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {brand.name}”? This action cannot be undone.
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
        { title: 'Brands', href: '/brands' },
        { title: 'Brand Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
