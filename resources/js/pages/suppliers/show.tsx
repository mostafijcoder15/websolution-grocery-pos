import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    BookOpenText,
    Building2,
    Landmark,
    MoreHorizontal,
    Package,
    Pencil,
    Phone,
    Power,
    Star,
    Trash2,
    Truck,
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
import { Input } from '@/components/ui/input';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    LinkableProduct,
    PackUnitOption,
    Supplier,
    SupplierLedgerEntry,
    SupplierProductLink,
} from '@/types/supplier';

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

function formattedAddress(supplier: Supplier): string | null {
    const parts = [
        supplier.address?.line,
        supplier.address?.city,
        supplier.address?.state,
        supplier.address?.postal_code,
        supplier.address?.country,
    ].filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join(', ') : null;
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

export default function Show({
    supplier,
    links,
    ledger,
    productOptions,
    unitOptions,
    canUpdate,
    canDelete,
    canStatus,
    canAssignProducts,
}: {
    supplier: Supplier;
    links: SupplierProductLink[];
    ledger: SupplierLedgerEntry[];
    productOptions: LinkableProduct[];
    unitOptions: PackUnitOption[];
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    canAssignProducts: boolean;
}) {
    const [showStatusDialog, setShowStatusDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/suppliers/${supplier.id}/status`,
            { is_active: !supplier.is_active },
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
        router.delete(`/suppliers/${supplier.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.supplier as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This supplier could not be deleted.';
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
                        <Truck className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Purchases · Suppliers
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {supplier.name}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    supplier.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    supplier.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {supplier.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            View supplier details, linked products and ledger.
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/suppliers">
                            <ArrowLeft className="size-4" />
                            Back to Suppliers
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            asChild
                        >
                            <Link href={`/suppliers/${supplier.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Supplier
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
                                    aria-label={`More actions for ${supplier.name}`}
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
                                        {supplier.is_active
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
                                        Delete supplier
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
                                <Truck className="size-4 text-[#1e3a5f]" />
                                Basic Information
                            </CardTitle>
                            <CardDescription>
                                Identity and availability of this supplier.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Supplier Name"
                                value={supplier.name}
                            />
                            <InfoItem
                                label="Status"
                                value={
                                    supplier.is_active ? 'Active' : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Company"
                                value={supplier.company?.name}
                            />
                            <InfoItem
                                label="Branch"
                                value={supplier.branch?.name ?? '—'}
                            />
                            <InfoItem label="Tax ID" value={supplier.tax_id} />
                            <InfoItem
                                label="Website"
                                value={supplier.website}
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
                                How to reach this supplier.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Contact Person"
                                value={supplier.contact_name}
                            />
                            <InfoItem label="Phone" value={supplier.phone} />
                            <InfoItem label="Email" value={supplier.email} />
                            <InfoItem
                                label="Address"
                                value={formattedAddress(supplier)}
                            />
                        </CardContent>
                        {(supplier.address?.line ||
                            supplier.address?.city ||
                            supplier.address?.state ||
                            supplier.address?.postal_code ||
                            supplier.address?.country) && (
                            <CardContent className="grid gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">
                                <InfoItem
                                    label="Street"
                                    value={supplier.address?.line}
                                />
                                <InfoItem
                                    label="City"
                                    value={supplier.address?.city}
                                />
                                <InfoItem
                                    label="State / Division"
                                    value={supplier.address?.state}
                                />
                                <InfoItem
                                    label="Postal Code"
                                    value={supplier.address?.postal_code}
                                />
                                <InfoItem
                                    label="Country"
                                    value={supplier.address?.country}
                                />
                            </CardContent>
                        )}
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Building2 className="size-4 text-[#1e3a5f]" />
                                Commercial Terms
                            </CardTitle>
                            <CardDescription>
                                Balances, credit and ordering terms.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Current Balance"
                                value={money(supplier.current_balance)}
                            />
                            <InfoItem
                                label="Opening Balance"
                                value={money(supplier.opening_balance)}
                            />
                            <InfoItem
                                label="Credit Limit"
                                value={
                                    supplier.credit_limit !== null
                                        ? money(supplier.credit_limit)
                                        : null
                                }
                            />
                            <InfoItem
                                label="Payment Terms"
                                value={
                                    supplier.payment_terms_days !== null
                                        ? `${supplier.payment_terms_days} days`
                                        : null
                                }
                            />
                            <InfoItem
                                label="Lead Time"
                                value={
                                    supplier.lead_time_days !== null
                                        ? `${supplier.lead_time_days} days`
                                        : null
                                }
                            />
                            <InfoItem
                                label="Minimum Order"
                                value={
                                    supplier.minimum_order_amount !== null
                                        ? money(supplier.minimum_order_amount)
                                        : null
                                }
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Landmark className="size-4 text-[#1e3a5f]" />
                                Bank & Notes
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Bank Name"
                                value={supplier.bank_name}
                            />
                            <InfoItem
                                label="Preferred Method"
                                value={
                                    supplier.payment_method_preference
                                        ? supplier.payment_method_preference
                                              .charAt(0)
                                              .toUpperCase() +
                                          supplier.payment_method_preference.slice(
                                              1,
                                          )
                                        : null
                                }
                            />
                            <InfoItem
                                label="Account Number"
                                value={supplier.bank_account_number}
                            />
                            <InfoItem
                                label="Routing Number"
                                value={supplier.bank_routing_number}
                            />
                            <InfoItem label="Notes" value={supplier.notes} />
                        </CardContent>
                    </Card>

                    <ProductsCard
                        supplier={supplier}
                        links={links}
                        productOptions={productOptions}
                        unitOptions={unitOptions}
                        canAssignProducts={canAssignProducts}
                    />

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <BookOpenText className="size-4 text-[#1e3a5f]" />
                                Supplier Ledger
                            </CardTitle>
                            <CardDescription>
                                Latest balance movements for this supplier.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {ledger.length === 0 ? (
                                <EmptyState
                                    icon={BookOpenText}
                                    title="No ledger entries"
                                    description="Opening balances, purchases and payments will appear here."
                                    className="py-6"
                                />
                            ) : (
                                <div className="overflow-hidden rounded-xl border border-slate-200">
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[580px] text-sm">
                                            <thead>
                                                <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white/90 uppercase">
                                                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                                                        Date
                                                    </th>
                                                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                                                        Type
                                                    </th>
                                                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                                                        Note
                                                    </th>
                                                    <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                                                        Amount
                                                    </th>
                                                    <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                                                        Balance
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 bg-white">
                                                {ledger.map((entry) => (
                                                    <tr
                                                        key={entry.id}
                                                        className="transition-colors hover:bg-slate-50"
                                                    >
                                                        <td className="px-3 py-3 whitespace-nowrap text-slate-500">
                                                            {formatDateTime(
                                                                entry.created_at,
                                                            ) ?? '—'}
                                                        </td>
                                                        <td className="px-3 py-3 whitespace-nowrap capitalize">
                                                            {entry.type}
                                                        </td>
                                                        <td className="px-3 py-3 text-slate-600">
                                                            {entry.note ?? '—'}
                                                        </td>
                                                        <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                                                            {money(
                                                                entry.amount,
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                                                            {money(
                                                                entry.balance_after,
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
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
                                    supplier.is_active ? 'Active' : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Linked Products"
                                value={String(
                                    supplier.products_count ?? links.length,
                                )}
                            />
                            <InfoItem
                                label="Purchases"
                                value={String(supplier.purchases_count ?? 0)}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(supplier.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(supplier.updated_at)}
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
                                    {supplier.is_active
                                        ? 'Deactivate Supplier?'
                                        : 'Activate Supplier?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {supplier.is_active
                                        ? 'Inactive suppliers are hidden from new purchase assignments. Existing records are preserved.'
                                        : 'Activate this supplier for new purchase assignments?'}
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
                                : supplier.is_active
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
                                <DialogTitle>Delete Supplier?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {supplier.name}”? This action cannot be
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

function ProductsCard({
    supplier,
    links,
    productOptions,
    unitOptions,
    canAssignProducts,
}: {
    supplier: Supplier;
    links: SupplierProductLink[];
    productOptions: LinkableProduct[];
    unitOptions: PackUnitOption[];
    canAssignProducts: boolean;
}) {
    const [productId, setProductId] = useState('');
    const [unitCost, setUnitCost] = useState('');
    const [preferred, setPreferred] = useState(false);
    const [editing, setEditing] = useState<SupplierProductLink | null>(null);
    const [editCost, setEditCost] = useState('');
    const [editCode, setEditCode] = useState('');
    const [editPackUnit, setEditPackUnit] = useState('');
    const [editPreferred, setEditPreferred] = useState(false);
    const [busy, setBusy] = useState(false);

    const base = `/suppliers/${supplier.id}/products`;

    const attach = (): void => {
        if (productId === '') {
            toast.error('Select a product to link.');
            return;
        }
        setBusy(true);
        router.post(
            base,
            {
                product_id: Number(productId),
                unit_cost: unitCost === '' ? undefined : unitCost,
                is_preferred: preferred,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setProductId('');
                    setUnitCost('');
                    setPreferred(false);
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Product could not be linked.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const openEdit = (link: SupplierProductLink): void => {
        setEditing(link);
        setEditCost(
            link.unit_cost !== null && link.unit_cost !== undefined
                ? String(link.unit_cost)
                : '',
        );
        setEditCode(link.supplier_product_code ?? '');
        setEditPackUnit(link.pack_unit_id ? String(link.pack_unit_id) : '');
        setEditPreferred(link.is_preferred);
    };

    const saveEdit = (): void => {
        if (!editing) {
            return;
        }
        setBusy(true);
        router.patch(
            `${base}/${editing.id}`,
            {
                supplier_product_code: editCode === '' ? null : editCode,
                unit_cost: editCost === '' ? null : editCost,
                pack_unit_id: editPackUnit === '' ? null : Number(editPackUnit),
                is_preferred: editPreferred,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditing(null),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Product link could not be updated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const unlink = (link: SupplierProductLink): void => {
        router.delete(`${base}/${link.id}`, {
            preserveScroll: true,
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Product could not be unlinked.',
                ),
        });
    };

    const makePreferred = (link: SupplierProductLink): void => {
        router.patch(
            `${base}/${link.id}/preferred`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Preferred product could not be updated.',
                    ),
            },
        );
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Package className="size-4 text-[#1e3a5f]" />
                    Supplier Products
                </CardTitle>
                <CardDescription>
                    Products sourced from this supplier with unit costs.
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {canAssignProducts && (
                    <div className="grid gap-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[minmax(0,1fr)_140px_auto] sm:items-end">
                        <div>
                            <label
                                htmlFor="link-product"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Product
                            </label>
                            <select
                                id="link-product"
                                value={productId}
                                onChange={(event) =>
                                    setProductId(event.target.value)
                                }
                                className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                            >
                                <option value="">Select product</option>
                                {productOptions.map((option) => (
                                    <option
                                        key={option.id}
                                        value={String(option.id)}
                                    >
                                        {option.name} ({option.code})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label
                                htmlFor="link-cost"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Unit Cost
                            </label>
                            <Input
                                id="link-cost"
                                type="number"
                                min="0"
                                step="0.0001"
                                value={unitCost}
                                inputMode="decimal"
                                placeholder="0.00"
                                onChange={(event) =>
                                    setUnitCost(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1.5 text-xs text-slate-600">
                                <input
                                    type="checkbox"
                                    checked={preferred}
                                    onChange={(event) =>
                                        setPreferred(event.target.checked)
                                    }
                                    className="size-4 accent-[#1e3a5f]"
                                />
                                Preferred
                            </label>
                            <Button
                                size="sm"
                                disabled={busy}
                                onClick={attach}
                                className="h-9 bg-red-600 text-white hover:bg-red-700"
                            >
                                Save
                            </Button>
                        </div>
                    </div>
                )}
                {links.length === 0 ? (
                    <EmptyState
                        icon={Package}
                        title="No linked products"
                        description="Link catalog products to track supplier costs and preferred sources."
                        className="py-6"
                    />
                ) : (
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[640px] text-sm">
                                <thead>
                                    <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white/90 uppercase">
                                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                                            Product
                                        </th>
                                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                                            Supplier Code
                                        </th>
                                        <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                                            Unit Cost
                                        </th>
                                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                                            Pack
                                        </th>
                                        <th className="px-3 py-2.5 text-center font-semibold whitespace-nowrap">
                                            Preferred
                                        </th>
                                        {canAssignProducts && (
                                            <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                                                Actions
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                    {links.map((link) => (
                                        <tr
                                            key={link.id}
                                            className="transition-colors hover:bg-slate-50"
                                        >
                                            <td className="px-3 py-3">
                                                <span className="font-semibold text-slate-900">
                                                    {link.product?.name ??
                                                        `#${link.product_id}`}
                                                </span>
                                                {link.product?.code && (
                                                    <code className="block text-xs text-slate-400">
                                                        {link.product.code}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                                                {link.supplier_product_code ??
                                                    '—'}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                                                {money(link.unit_cost)}
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                                                {link.pack_unit?.short_code ??
                                                    link.pack_unit?.name ??
                                                    '—'}
                                            </td>
                                            <td className="px-3 py-3">
                                                <div className="flex justify-center">
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            !canAssignProducts
                                                        }
                                                        onClick={() =>
                                                            makePreferred(link)
                                                        }
                                                        aria-label={
                                                            link.is_preferred
                                                                ? 'Preferred supplier product'
                                                                : 'Mark as preferred'
                                                        }
                                                        className={
                                                            link.is_preferred
                                                                ? 'text-amber-500'
                                                                : 'text-slate-300 hover:text-amber-400'
                                                        }
                                                    >
                                                        <Star
                                                            className="size-4"
                                                            fill={
                                                                link.is_preferred
                                                                    ? 'currentColor'
                                                                    : 'none'
                                                            }
                                                        />
                                                    </button>
                                                </div>
                                            </td>
                                            {canAssignProducts && (
                                                <td className="px-3 py-3 text-right">
                                                    <div className="flex justify-end gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() =>
                                                                openEdit(link)
                                                            }
                                                            aria-label="Edit link"
                                                        >
                                                            <Pencil className="size-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() =>
                                                                unlink(link)
                                                            }
                                                            aria-label="Unlink product"
                                                            className="text-red-600 hover:text-red-700"
                                                        >
                                                            <Trash2 className="size-4" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </CardContent>

            <Dialog
                open={editing !== null}
                onOpenChange={(open) => !open && setEditing(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Edit Supplier Product</DialogTitle>
                        <DialogDescription>
                            Update cost and supplier code for{' '}
                            {editing?.product?.name}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div>
                            <label
                                htmlFor="edit-code"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Supplier Product Code
                            </label>
                            <Input
                                id="edit-code"
                                value={editCode}
                                maxLength={255}
                                onChange={(event) =>
                                    setEditCode(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="edit-cost"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Unit Cost
                            </label>
                            <Input
                                id="edit-cost"
                                type="number"
                                min="0"
                                step="0.0001"
                                value={editCost}
                                inputMode="decimal"
                                onChange={(event) =>
                                    setEditCost(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="edit-pack-unit"
                                className="mb-1 block text-xs font-medium text-slate-600"
                            >
                                Pack Unit
                            </label>
                            <select
                                id="edit-pack-unit"
                                value={editPackUnit}
                                onChange={(event) =>
                                    setEditPackUnit(event.target.value)
                                }
                                className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                            >
                                <option value="">Not set</option>
                                {unitOptions.map((option) => (
                                    <option
                                        key={option.id}
                                        value={String(option.id)}
                                    >
                                        {option.name}
                                        {option.short_code
                                            ? ` (${option.short_code})`
                                            : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <label className="flex items-center gap-1.5 text-sm text-slate-600">
                            <input
                                type="checkbox"
                                checked={editPreferred}
                                onChange={(event) =>
                                    setEditPreferred(event.target.checked)
                                }
                                className="size-4 accent-[#1e3a5f]"
                            />
                            Preferred source for this product
                        </label>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setEditing(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            disabled={busy}
                            onClick={saveEdit}
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            Save Changes
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/suppliers' },
        { title: 'Suppliers', href: '/suppliers' },
        { title: 'Supplier Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
