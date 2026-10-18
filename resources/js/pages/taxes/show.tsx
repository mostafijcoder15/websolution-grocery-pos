import { Link, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    LoaderCircle,
    MoreHorizontal,
    Package,
    PackagePlus,
    Pencil,
    Power,
    Receipt,
    Search,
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
import { Input } from '@/components/ui/input';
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
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types/navigation';
import type { Tax, TaxProduct } from '@/types/tax';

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

function formatRate(tax: Tax): string {
    const amount = Number(tax.rate);
    const formatted = Number.isFinite(amount)
        ? amount.toLocaleString('en-US', { maximumFractionDigits: 4 })
        : String(tax.rate);
    return tax.type === 'percentage' ? `${formatted}%` : formatted;
}

export default function Show({
    tax,
    products,
    canUpdate,
    canDelete,
    canStatus,
    canAssign,
}: {
    tax: Tax;
    products: TaxProduct[];
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    canAssign: boolean;
}) {
    const assignmentForm = useForm<{ product_ids: number[] }>({
        product_ids: tax.products?.map((product) => product.id) ?? [],
    });
    const [productSearch, setProductSearch] = useState('');
    const [showStatusDialog, setShowStatusDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const assignedProducts = tax.products ?? [];
    const visibleProducts = products.filter((product) =>
        `${product.name} ${product.sku ?? ''} ${product.code ?? ''}`
            .toLowerCase()
            .includes(productSearch.toLowerCase()),
    );
    const selectedCount = assignmentForm.data.product_ids.length;

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/taxes/${tax.id}/status`,
            { is_active: !tax.is_active },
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
        router.delete(`/taxes/${tax.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.tax as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This tax could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const toggleProduct = (productId: number, checked: boolean): void => {
        assignmentForm.setData(
            'product_ids',
            checked
                ? [...assignmentForm.data.product_ids, productId]
                : assignmentForm.data.product_ids.filter(
                      (id) => id !== productId,
                  ),
        );
    };

    const saveAssignments = (): void => {
        assignmentForm.put(`/taxes/${tax.id}/products`, {
            preserveScroll: true,
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Receipt className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Products · Taxes
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {tax.name}
                            </h1>
                            {tax.code && (
                                <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                                    {tax.code}
                                </code>
                            )}
                            <StatusDot
                                dotClassName={
                                    tax.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    tax.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {tax.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {formatRate(tax)}{' '}
                            {tax.type === 'percentage' ? 'percentage' : 'fixed'}{' '}
                            · {tax.is_compound ? 'Compound' : 'Simple'}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/taxes">
                            <ArrowLeft className="size-4" />
                            Back to Taxes
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            asChild
                        >
                            <Link href={`/taxes/${tax.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Tax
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
                                    aria-label={`More actions for ${tax.name}`}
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
                                        {tax.is_active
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
                                        Delete tax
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
                                <Receipt className="size-4 text-[#1e3a5f]" />
                                Tax Information
                            </CardTitle>
                            <CardDescription>
                                Rate, calculation type and behaviour of this tax.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem label="Tax Name" value={tax.name} />
                            <InfoItem label="Tax Code" value={tax.code} mono />
                            <InfoItem
                                label={
                                    tax.type === 'percentage'
                                        ? 'Rate (%)'
                                        : 'Rate (Amount)'
                                }
                                value={formatRate(tax)}
                                mono
                            />
                            <InfoItem
                                label="Calculation Type"
                                value={
                                    tax.type === 'percentage'
                                        ? 'Percentage'
                                        : 'Fixed'
                                }
                            />
                            <InfoItem
                                label="Compound Tax"
                                value={tax.is_compound ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Status"
                                value={tax.is_active ? 'Active' : 'Inactive'}
                            />
                        </CardContent>
                    </Card>

                    <ListCard>
                        <ListCardHeader
                            icon={Package}
                            eyebrow="Products"
                            title="Assigned Products"
                            description="Products currently charged with this tax."
                            count={assignedProducts.length}
                        />
                        {assignedProducts.length === 0 ? (
                            <div className="p-4 sm:p-5">
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                    <EmptyState
                                        icon={Package}
                                        title="No products assigned"
                                        description="Assign products below to charge this tax on sales."
                                    />
                                </div>
                            </div>
                        ) : (
                            <ListTable>
                                <ListHead>
                                    <ListHeadCell>Product</ListHeadCell>
                                    <ListHeadCell>SKU / Code</ListHeadCell>
                                    <ListHeadCell>Status</ListHeadCell>
                                </ListHead>
                                <ListBody>
                                    {assignedProducts.map((product) => (
                                        <ListRow key={product.id}>
                                            <ListCell primary>
                                                {product.name}
                                            </ListCell>
                                            <ListCell>
                                                <span className="font-mono text-xs">
                                                    {product.sku ??
                                                        product.code ??
                                                        '—'}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={
                                                        product.is_active
                                                            ? 'bg-emerald-500'
                                                            : 'bg-slate-400'
                                                    }
                                                    textClassName={
                                                        product.is_active
                                                            ? 'text-emerald-700'
                                                            : 'text-slate-500'
                                                    }
                                                >
                                                    {product.is_active
                                                        ? 'Active'
                                                        : 'Inactive'}
                                                </StatusDot>
                                            </ListCell>
                                        </ListRow>
                                    ))}
                                </ListBody>
                            </ListTable>
                        )}
                        <ListFooter>
                            <span>
                                {assignedProducts.length} product
                                {assignedProducts.length === 1 ? '' : 's'}{' '}
                                assigned
                            </span>
                            <span>
                                {selectedCount} selected for assignment
                            </span>
                        </ListFooter>
                    </ListCard>

                    {canAssign && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <PackagePlus className="size-4 text-[#1e3a5f]" />
                                    Assign Products
                                </CardTitle>
                                <CardDescription>
                                    Select the active products charged with
                                    this tax. Changes apply on save.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-3">
                                <div className="relative">
                                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                                    <Input
                                        value={productSearch}
                                        onChange={(event) =>
                                            setProductSearch(
                                                event.target.value,
                                            )
                                        }
                                        placeholder="Search products by name, SKU or code..."
                                        aria-label="Search products"
                                        className="h-9 pl-9"
                                    />
                                </div>
                                {visibleProducts.length === 0 ? (
                                    <EmptyState
                                        icon={Search}
                                        title="No products match"
                                        description="Try a different search term."
                                        className="py-6"
                                    />
                                ) : (
                                    <div className="grid max-h-72 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
                                        {visibleProducts.map((product) => {
                                            const checked =
                                                assignmentForm.data.product_ids.includes(
                                                    product.id,
                                                );
                                            return (
                                                <label
                                                    key={product.id}
                                                    className={cn(
                                                        'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm transition',
                                                        checked
                                                            ? 'border-[#1e3a5f]/40 bg-[#1e3a5f]/5'
                                                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
                                                    )}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(event) =>
                                                            toggleProduct(
                                                                product.id,
                                                                event.target
                                                                    .checked,
                                                            )
                                                        }
                                                        className="mt-0.5 size-4 shrink-0 accent-[#1e3a5f]"
                                                    />
                                                    <span className="min-w-0">
                                                        <span className="block truncate font-medium text-slate-800">
                                                            {product.name}
                                                        </span>
                                                        <span className="block truncate font-mono text-xs text-slate-400">
                                                            {product.sku ??
                                                                product.code ??
                                                                'No SKU'}
                                                        </span>
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                                    <p className="text-xs text-slate-500">
                                        {selectedCount} product
                                        {selectedCount === 1 ? '' : 's'}{' '}
                                        selected
                                    </p>
                                    <Button
                                        type="button"
                                        disabled={assignmentForm.processing}
                                        onClick={saveAssignments}
                                        className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                                    >
                                        {assignmentForm.processing && (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        )}
                                        {assignmentForm.processing
                                            ? 'Saving...'
                                            : 'Save Assignments'}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Operational Status</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Status"
                                value={tax.is_active ? 'Active' : 'Inactive'}
                            />
                            <InfoItem
                                label="Calculation"
                                value={`${formatRate(tax)} · ${
                                    tax.type === 'percentage'
                                        ? 'Percentage'
                                        : 'Fixed'
                                }${tax.is_compound ? ' · Compound' : ''}`}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(tax.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(tax.updated_at)}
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
                                    {tax.is_active
                                        ? 'Deactivate Tax?'
                                        : 'Activate Tax?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {tax.is_active
                                        ? 'Inactive taxes are hidden from new product assignments. Existing product relationships are preserved.'
                                        : 'Activate this tax for new product assignments?'}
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
                                : tax.is_active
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
                                <DialogTitle>Delete Tax?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “{tax.name}”?
                                    Product assignments will be removed. This
                                    action cannot be undone.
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
        { title: 'Taxes', href: '/taxes' },
        { title: 'Tax Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
