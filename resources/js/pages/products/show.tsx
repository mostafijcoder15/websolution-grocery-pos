import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    BadgeDollarSign,
    Barcode,
    Boxes,
    ImagePlus,
    Leaf,
    ListOrdered,
    MoreHorizontal,
    Package,
    Pencil,
    Plus,
    Power,
    Archive,
    Star,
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Product,
    ProductBarcode,
    ProductUnitOption,
    ProductVariant,
} from '@/types/product';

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

function formatMoney(value: string | number | null | undefined): string | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
        return String(value);
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

function formatQty(value: string | number | null | undefined): string | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
        return String(value);
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

export default function Show({
    product,
    units,
    canUpdate,
    canDelete,
    canStatus,
}: {
    product: Product;
    units: ProductUnitOption[];
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [showStatusDialog, setShowStatusDialog] = useState(false);
    const [showArchiveDialog, setShowArchiveDialog] = useState(false);
    const [archiveError, setArchiveError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const [variantDialog, setVariantDialog] = useState<{
        variant?: ProductVariant;
    } | null>(null);
    const [variantName, setVariantName] = useState('');
    const [variantSuffix, setVariantSuffix] = useState('');
    const [variantCost, setVariantCost] = useState('');
    const [variantSelling, setVariantSelling] = useState('');
    const [variantActive, setVariantActive] = useState(true);
    const [deletingVariant, setDeletingVariant] =
        useState<ProductVariant | null>(null);

    const [barcodeDialog, setBarcodeDialog] = useState<{
        barcode?: ProductBarcode;
    } | null>(null);
    const [barcodeCode, setBarcodeCode] = useState('');
    const [barcodeType, setBarcodeType] = useState('primary');
    const [barcodeUnitId, setBarcodeUnitId] = useState('');
    const [barcodePrimary, setBarcodePrimary] = useState(false);
    const [barcodeActive, setBarcodeActive] = useState(true);
    const [deletingBarcode, setDeletingBarcode] =
        useState<ProductBarcode | null>(null);

    const reportError = (errors: Record<string, string>): void => {
        toast.error(
            (Object.values(errors)[0] as string | undefined) ??
                'Something went wrong. Please try again.',
        );
    };

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/products/${product.id}/status`,
            { is_active: !product.is_active },
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusy(false);
                    setShowStatusDialog(false);
                },
            },
        );
    };

    const confirmArchive = (): void => {
        setBusy(true);
        setArchiveError(null);
        router.delete(`/products/${product.id}`, {
            onSuccess: () => {
                setShowArchiveDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.product as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This product could not be archived.';
                setArchiveError(message);
                toast.error(message);
            },
        });
    };

    const variants = product.variants ?? [];
    const barcodes = product.barcodes ?? [];
    const prices = product.prices ?? [];
    const gallery = product.gallery_urls ?? [];

    const fullSku = (variant: ProductVariant): string => {
        const base = product.sku || product.code;
        if (!variant.sku_suffix) {
            return base;
        }
        return `${base}-${variant.sku_suffix}`;
    };

    const openVariantDialog = (variant?: ProductVariant): void => {
        setVariantName(variant?.name ?? '');
        setVariantSuffix(variant?.sku_suffix ?? '');
        setVariantCost(
            variant?.cost_price !== null && variant?.cost_price !== undefined
                ? String(variant.cost_price)
                : '',
        );
        setVariantSelling(
            variant?.selling_price !== null &&
                variant?.selling_price !== undefined
                ? String(variant.selling_price)
                : '',
        );
        setVariantActive(variant?.is_active ?? true);
        setVariantDialog({ variant });
    };

    const saveVariant = (): void => {
        const payload = {
            name: variantName || null,
            sku_suffix: variantSuffix || null,
            cost_price: variantCost || null,
            selling_price: variantSelling || null,
            is_active: variantActive,
        };
        const options = {
            preserveScroll: true,
            onSuccess: () => setVariantDialog(null),
            onError: reportError,
        } as const;
        if (variantDialog?.variant) {
            router.patch(
                `/products/${product.id}/variants/${variantDialog.variant.id}`,
                payload,
                options,
            );
        } else {
            router.post(`/products/${product.id}/variants`, payload, options);
        }
    };

    const openBarcodeDialog = (barcode?: ProductBarcode): void => {
        setBarcodeCode(barcode?.code ?? '');
        setBarcodeType(barcode?.type ?? 'primary');
        setBarcodeUnitId(barcode?.unit_id ? String(barcode.unit_id) : '');
        setBarcodePrimary(barcode?.is_primary ?? barcodes.length === 0);
        setBarcodeActive(barcode?.is_active ?? true);
        setBarcodeDialog({ barcode });
    };

    const saveBarcode = (): void => {
        const payload = {
            code: barcodeCode,
            type: barcodeType,
            unit_id: barcodeUnitId || null,
            is_primary: barcodePrimary,
            is_active: barcodeActive,
        };
        const options = {
            preserveScroll: true,
            onSuccess: () => setBarcodeDialog(null),
            onError: reportError,
        } as const;
        if (barcodeDialog?.barcode) {
            router.patch(
                `/products/${product.id}/barcodes/${barcodeDialog.barcode.id}`,
                payload,
                options,
            );
        } else {
            router.post(`/products/${product.id}/barcodes`, payload, options);
        }
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    {product.image_url ? (
                        <img
                            src={product.image_url}
                            alt=""
                            className="size-11 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
                        />
                    ) : (
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                            <Package className="size-5" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Products · All Products
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {product.name}
                            </h1>
                            <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                                {product.code}
                            </code>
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
                                {product.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                            {product.featured && (
                                <Badge variant="outline">Featured</Badge>
                            )}
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {product.category?.name ?? 'Uncategorized'}
                            {product.brand ? ` · ${product.brand.name}` : ''}
                            {product.price
                                ? ` · ${formatMoney(product.price)}`
                                : ''}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/products">
                            <ArrowLeft className="size-4" />
                            Back to Products
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            asChild
                        >
                            <Link href={`/products/${product.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Product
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
                                    aria-label={`More actions for ${product.name}`}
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
                                        {product.is_active
                                            ? 'Deactivate'
                                            : 'Activate'}
                                    </DropdownMenuItem>
                                )}
                                {canDelete && (
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setArchiveError(null);
                                            setShowArchiveDialog(true);
                                        }}
                                        className="text-red-600 focus:text-red-600"
                                    >
                                        <Archive className="size-4" />
                                        Archive product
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
                                <Package className="size-4 text-[#1e3a5f]" />
                                Product Information
                            </CardTitle>
                            <CardDescription>
                                Identity, classification and description.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Product Name"
                                value={product.name}
                            />
                            <InfoItem
                                label="Product Code"
                                value={product.code}
                                mono
                            />
                            <InfoItem label="SKU" value={product.sku} mono />
                            <InfoItem label="Slug" value={product.slug} mono />
                            <InfoItem
                                label="Category"
                                value={product.category?.name}
                            />
                            <InfoItem
                                label="Brand"
                                value={product.brand?.name}
                            />
                            <InfoItem
                                label="Manufacturer"
                                value={product.manufacturer?.name}
                            />
                            <InfoItem
                                label="Company"
                                value={product.company?.name}
                            />
                            <div className="sm:col-span-2">
                                <InfoItem
                                    label="Description"
                                    value={product.description}
                                />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <BadgeDollarSign className="size-4 text-[#1e3a5f]" />
                                Pricing, Units & Tax
                            </CardTitle>
                            <CardDescription>
                                Current snapshot prices and tax setup.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Cost Price"
                                value={formatMoney(product.cost_price)}
                                mono
                            />
                            <InfoItem
                                label="Selling Price"
                                value={formatMoney(product.price)}
                                mono
                            />
                            <InfoItem
                                label="Wholesale Price"
                                value={formatMoney(product.wholesale_price)}
                                mono
                            />
                            <InfoItem
                                label="Discount Price"
                                value={formatMoney(product.discount_price)}
                                mono
                            />
                            <InfoItem
                                label="Max Discount %"
                                value={
                                    product.max_discount_percent !== null
                                        ? `${product.max_discount_percent}%`
                                        : null
                                }
                            />
                            <InfoItem
                                label="Selling Unit"
                                value={
                                    product.unit
                                        ? `${product.unit.name}${product.unit.short_code ? ` (${product.unit.short_code})` : ''}`
                                        : null
                                }
                            />
                            <InfoItem
                                label="Purchase Unit"
                                value={
                                    product.purchase_unit
                                        ? `${product.purchase_unit.name}${product.purchase_unit.short_code ? ` (${product.purchase_unit.short_code})` : ''}`
                                        : 'Same as selling unit'
                                }
                            />
                            <InfoItem
                                label="Primary Tax"
                                value={
                                    product.tax
                                        ? `${product.tax.name} (${product.tax.type === 'percentage' ? `${Number(product.tax.rate)}%` : Number(product.tax.rate)})`
                                        : null
                                }
                            />
                            <InfoItem
                                label="All Taxes"
                                value={
                                    product.taxes && product.taxes.length > 0
                                        ? product.taxes
                                              .map((tax) => tax.name)
                                              .join(', ')
                                        : null
                                }
                            />
                            <InfoItem
                                label="Tax Inclusive"
                                value={product.tax_inclusive ? 'Yes' : 'No'}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Boxes className="size-4 text-[#1e3a5f]" />
                                Inventory & Tracking
                            </CardTitle>
                            <CardDescription>
                                Thresholds and stock-entry rules.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Minimum Stock"
                                value={formatQty(product.min_stock)}
                                mono
                            />
                            <InfoItem
                                label="Reorder Level"
                                value={formatQty(product.reorder_level)}
                                mono
                            />
                            <InfoItem
                                label="Min Selling Qty"
                                value={formatQty(product.min_selling_quantity)}
                                mono
                            />
                            <InfoItem
                                label="Weight"
                                value={formatQty(product.weight)}
                                mono
                            />
                            <InfoItem
                                label="Track Batches"
                                value={product.track_batch ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Has Expiry"
                                value={product.has_expiry ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Shelf Life (Days)"
                                value={
                                    product.shelf_life_days !== null
                                        ? String(product.shelf_life_days)
                                        : null
                                }
                            />
                            <InfoItem
                                label="Weighable"
                                value={product.is_weighable ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Tare Weight"
                                value={formatQty(product.tare_weight)}
                                mono
                            />
                            <InfoItem
                                label="Serialized"
                                value={product.is_serialized ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Barcode Format"
                                value={product.barcode_format}
                                mono
                            />
                            <InfoItem
                                label="Print Barcode on Label"
                                value={
                                    product.print_barcode_on_label
                                        ? 'Yes'
                                        : 'No'
                                }
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <ImagePlus className="size-4 text-[#1e3a5f]" />
                                Media
                            </CardTitle>
                            <CardDescription>
                                Primary image and gallery.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {product.image_url || gallery.length > 0 ? (
                                <div className="flex flex-wrap gap-3">
                                    {product.image_url && (
                                        <img
                                            src={product.image_url}
                                            alt={`${product.name} primary`}
                                            className="h-36 w-36 rounded-xl border border-slate-200 bg-white object-cover"
                                        />
                                    )}
                                    {gallery.map((url) => (
                                        <img
                                            key={url}
                                            src={url}
                                            alt={`${product.name} gallery`}
                                            className="h-36 w-36 rounded-xl border border-slate-200 bg-white object-cover"
                                        />
                                    ))}
                                </div>
                            ) : (
                                <EmptyState
                                    icon={ImagePlus}
                                    title="No images uploaded"
                                    description="Add a primary image from the edit page."
                                    className="py-6"
                                />
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Leaf className="size-4 text-[#1e3a5f]" />
                                Food & Compliance
                            </CardTitle>
                            <CardDescription>
                                Restrictions, storage and certifications.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Minimum Age"
                                value={
                                    product.min_age_required !== null
                                        ? String(product.min_age_required)
                                        : null
                                }
                            />
                            <InfoItem
                                label="Restricted Hours"
                                value={product.restricted_sale_hours}
                                mono
                            />
                            <InfoItem
                                label="Storage Min (°C)"
                                value={
                                    product.storage_temp_min !== null
                                        ? String(product.storage_temp_min)
                                        : null
                                }
                            />
                            <InfoItem
                                label="Storage Max (°C)"
                                value={
                                    product.storage_temp_max !== null
                                        ? String(product.storage_temp_max)
                                        : null
                                }
                            />
                            <InfoItem
                                label="Origin Country"
                                value={product.origin_country}
                            />
                            <InfoItem
                                label="Seasonal"
                                value={
                                    product.seasonal
                                        ? `Yes${product.season_start ? ` (${String(product.season_start).slice(0, 10)} → ${String(product.season_end ?? '').slice(0, 10)})` : ''}`
                                        : 'No'
                                }
                            />
                            <InfoItem
                                label="Organic Certified"
                                value={product.organic_certified ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Halal Certified"
                                value={product.halal_certified ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Allergens"
                                value={
                                    product.contains_allergens &&
                                    product.contains_allergens.length > 0
                                        ? product.contains_allergens.join(', ')
                                        : null
                                }
                            />
                            <InfoItem
                                label="Nutrition"
                                value={
                                    product.nutrition_info &&
                                    Object.keys(product.nutrition_info).length >
                                        0
                                        ? Object.entries(product.nutrition_info)
                                              .map(
                                                  ([key, value]) =>
                                                      `${key}: ${value}`,
                                              )
                                              .join(' · ')
                                        : null
                                }
                            />
                        </CardContent>
                    </Card>

                    <ListCard>
                        <ListCardHeader
                            icon={ListOrdered}
                            eyebrow="Variants"
                            title="Product Variants"
                            description="Pricing and SKU variants of this product."
                            count={variants.length}
                            actions={
                                canUpdate ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8"
                                        onClick={() => openVariantDialog()}
                                    >
                                        <Plus className="size-4" />
                                        Add variant
                                    </Button>
                                ) : undefined
                            }
                        />
                        {variants.length === 0 ? (
                            <div className="p-4 sm:p-5">
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                    <EmptyState
                                        icon={ListOrdered}
                                        title="No variants yet"
                                        description="Add size, flavour or pack variants with their own SKU and pricing."
                                        action={
                                            canUpdate ? (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        openVariantDialog()
                                                    }
                                                >
                                                    <Plus className="size-4" />
                                                    Add variant
                                                </Button>
                                            ) : undefined
                                        }
                                    />
                                </div>
                            </div>
                        ) : (
                            <ListTable>
                                <ListHead>
                                    <ListHeadCell>Variant</ListHeadCell>
                                    <ListHeadCell>Full SKU</ListHeadCell>
                                    <ListHeadCell>Selling Price</ListHeadCell>
                                    <ListHeadCell>Status</ListHeadCell>
                                    {canUpdate && (
                                        <ListHeadCell className="text-right">
                                            Actions
                                        </ListHeadCell>
                                    )}
                                </ListHead>
                                <ListBody>
                                    {variants.map((variant) => (
                                        <ListRow key={variant.id}>
                                            <ListCell primary>
                                                {variant.name ?? '—'}
                                            </ListCell>
                                            <ListCell>
                                                <span className="font-mono text-xs">
                                                    {fullSku(variant)}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                <span className="font-mono">
                                                    {formatMoney(
                                                        variant.selling_price,
                                                    ) ?? '—'}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={
                                                        variant.is_active
                                                            ? 'bg-emerald-500'
                                                            : 'bg-slate-400'
                                                    }
                                                    textClassName={
                                                        variant.is_active
                                                            ? 'text-emerald-700'
                                                            : 'text-slate-500'
                                                    }
                                                >
                                                    {variant.is_active
                                                        ? 'Active'
                                                        : 'Inactive'}
                                                </StatusDot>
                                            </ListCell>
                                            {canUpdate && (
                                                <ListCell className="text-right">
                                                    <span className="inline-flex gap-1">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={`Edit variant ${variant.name ?? variant.id}`}
                                                            onClick={() =>
                                                                openVariantDialog(
                                                                    variant,
                                                                )
                                                            }
                                                        >
                                                            <Pencil className="size-4" />
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={`Delete variant ${variant.name ?? variant.id}`}
                                                            className="text-red-600 hover:text-red-700"
                                                            onClick={() =>
                                                                setDeletingVariant(
                                                                    variant,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="size-4" />
                                                        </Button>
                                                    </span>
                                                </ListCell>
                                            )}
                                        </ListRow>
                                    ))}
                                </ListBody>
                            </ListTable>
                        )}
                        <ListFooter>
                            <span>
                                {variants.length} variant
                                {variants.length === 1 ? '' : 's'} · full SKU is
                                product SKU plus suffix
                            </span>
                        </ListFooter>
                    </ListCard>

                    <ListCard>
                        <ListCardHeader
                            icon={Barcode}
                            eyebrow="Barcodes"
                            title="Product Barcodes"
                            description="Primary, supplier, internal and PLU codes."
                            count={barcodes.length}
                            actions={
                                canUpdate ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8"
                                        onClick={() => openBarcodeDialog()}
                                    >
                                        <Plus className="size-4" />
                                        Add barcode
                                    </Button>
                                ) : undefined
                            }
                        />
                        {barcodes.length === 0 ? (
                            <div className="p-4 sm:p-5">
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                    <EmptyState
                                        icon={Barcode}
                                        title="No barcodes yet"
                                        description="Add the primary barcode plus supplier, internal or PLU codes."
                                        action={
                                            canUpdate ? (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        openBarcodeDialog()
                                                    }
                                                >
                                                    <Plus className="size-4" />
                                                    Add barcode
                                                </Button>
                                            ) : undefined
                                        }
                                    />
                                </div>
                            </div>
                        ) : (
                            <ListTable>
                                <ListHead>
                                    <ListHeadCell>Code</ListHeadCell>
                                    <ListHeadCell>Type</ListHeadCell>
                                    <ListHeadCell>Status</ListHeadCell>
                                    {canUpdate && (
                                        <ListHeadCell className="text-right">
                                            Actions
                                        </ListHeadCell>
                                    )}
                                </ListHead>
                                <ListBody>
                                    {barcodes.map((barcode) => (
                                        <ListRow key={barcode.id}>
                                            <ListCell primary>
                                                <span className="font-mono">
                                                    {barcode.code}
                                                </span>
                                                {barcode.is_primary && (
                                                    <Badge
                                                        variant="outline"
                                                        className="ml-2"
                                                    >
                                                        Primary
                                                    </Badge>
                                                )}
                                            </ListCell>
                                            <ListCell>
                                                <Badge variant="outline">
                                                    {barcode.type ?? 'primary'}
                                                </Badge>
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={
                                                        barcode.is_active
                                                            ? 'bg-emerald-500'
                                                            : 'bg-slate-400'
                                                    }
                                                    textClassName={
                                                        barcode.is_active
                                                            ? 'text-emerald-700'
                                                            : 'text-slate-500'
                                                    }
                                                >
                                                    {barcode.is_active
                                                        ? 'Active'
                                                        : 'Inactive'}
                                                </StatusDot>
                                            </ListCell>
                                            {canUpdate && (
                                                <ListCell className="text-right">
                                                    <span className="inline-flex gap-1">
                                                        {!barcode.is_primary &&
                                                            barcode.is_active && (
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    aria-label={`Set ${barcode.code} as primary`}
                                                                    title="Set as primary"
                                                                    onClick={() =>
                                                                        router.patch(
                                                                            `/products/${product.id}/barcodes/${barcode.id}/primary`,
                                                                            {},
                                                                            {
                                                                                preserveScroll: true,
                                                                                onError:
                                                                                    reportError,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Star className="size-4" />
                                                                </Button>
                                                            )}
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={`Edit barcode ${barcode.code}`}
                                                            onClick={() =>
                                                                openBarcodeDialog(
                                                                    barcode,
                                                                )
                                                            }
                                                        >
                                                            <Pencil className="size-4" />
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={`Remove barcode ${barcode.code}`}
                                                            className="text-red-600 hover:text-red-700"
                                                            onClick={() =>
                                                                setDeletingBarcode(
                                                                    barcode,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="size-4" />
                                                        </Button>
                                                    </span>
                                                </ListCell>
                                            )}
                                        </ListRow>
                                    ))}
                                </ListBody>
                            </ListTable>
                        )}
                        <ListFooter>
                            <span>
                                {barcodes.length} barcode
                                {barcodes.length === 1 ? '' : 's'} · active
                                codes are globally unique
                            </span>
                        </ListFooter>
                    </ListCard>

                    <ListCard>
                        <ListCardHeader
                            icon={BadgeDollarSign}
                            eyebrow="Pricing"
                            title="Price Schedule"
                            description="Retail, wholesale and branch prices with approvals."
                            count={prices.length}
                        />
                        {prices.length === 0 ? (
                            <div className="p-4 sm:p-5">
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                    <EmptyState
                                        icon={BadgeDollarSign}
                                        title="No scheduled prices"
                                        description="Add retail, wholesale or branch-specific prices with approval workflow."
                                    />
                                </div>
                            </div>
                        ) : (
                            <ListTable>
                                <ListHead>
                                    <ListHeadCell>Type</ListHeadCell>
                                    <ListHeadCell>Branch</ListHeadCell>
                                    <ListHeadCell>Price</ListHeadCell>
                                    <ListHeadCell>Effective</ListHeadCell>
                                    <ListHeadCell>Status</ListHeadCell>
                                </ListHead>
                                <ListBody>
                                    {prices.map((row) => (
                                        <ListRow key={row.id}>
                                            <ListCell primary>
                                                {row.price_type ?? 'retail'}
                                            </ListCell>
                                            <ListCell>
                                                {row.branch?.name ?? (
                                                    <span className="text-slate-400">
                                                        All branches
                                                    </span>
                                                )}
                                            </ListCell>
                                            <ListCell>
                                                <span className="font-mono">
                                                    {formatMoney(row.price) ??
                                                        '—'}
                                                </span>
                                            </ListCell>
                                            <ListCell>
                                                {row.effective_from
                                                    ? String(
                                                          row.effective_from,
                                                      ).slice(0, 10)
                                                    : '—'}
                                            </ListCell>
                                            <ListCell>
                                                <Badge variant="outline">
                                                    {row.status ?? 'approved'}
                                                </Badge>
                                            </ListCell>
                                        </ListRow>
                                    ))}
                                </ListBody>
                            </ListTable>
                        )}
                        <ListFooter>
                            <span>
                                {prices.length} price
                                {prices.length === 1 ? '' : 's'}
                            </span>
                            <Button variant="outline" size="sm" asChild>
                                <Link
                                    href={`/product-prices?product=${product.id}`}
                                >
                                    Manage pricing
                                </Link>
                            </Button>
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
                                value={
                                    product.is_active ? 'Active' : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Featured"
                                value={product.featured ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Variants"
                                value={String(
                                    product.variants_count ?? variants.length,
                                )}
                            />
                            <InfoItem
                                label="Barcodes"
                                value={String(
                                    product.barcodes_count ?? barcodes.length,
                                )}
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(product.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(product.updated_at)}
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
                                    {product.is_active
                                        ? 'Deactivate Product?'
                                        : 'Activate Product?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {product.is_active
                                        ? 'Inactive products are hidden from new sales. Existing history is preserved.'
                                        : 'Activate this product for new sales?'}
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
                                : product.is_active
                                  ? 'Deactivate'
                                  : 'Activate'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={showArchiveDialog}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setShowArchiveDialog(false);
                        setArchiveError(null);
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
                                <DialogTitle>Archive Product?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to archive “
                                    {product.name}”? It will be hidden from
                                    sales but can be restored later.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    {archiveError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {archiveError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                                setShowArchiveDialog(false);
                                setArchiveError(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmArchive}
                        >
                            {busy ? (
                                'Archiving...'
                            ) : (
                                <>
                                    <Trash2 className="size-4" /> Archive
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={variantDialog !== null}
                onOpenChange={(open) => !open && setVariantDialog(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {variantDialog?.variant
                                ? 'Edit Variant'
                                : 'Add Variant'}
                        </DialogTitle>
                        <DialogDescription>
                            {variantDialog?.variant ? (
                                <>
                                    Full SKU:{' '}
                                    <span className="font-mono">
                                        {fullSku(variantDialog.variant)}
                                    </span>
                                </>
                            ) : (
                                <>
                                    Full SKU is built as product SKU plus
                                    suffix, e.g.{' '}
                                    <span className="font-mono">
                                        {product.sku || product.code}-1L
                                    </span>
                                </>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="variant-name"
                                className="text-sm font-medium text-slate-700"
                            >
                                Variant Name
                            </label>
                            <Input
                                id="variant-name"
                                value={variantName}
                                maxLength={100}
                                placeholder="e.g. 1 Litre"
                                autoComplete="off"
                                onChange={(event) =>
                                    setVariantName(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="variant-suffix"
                                className="text-sm font-medium text-slate-700"
                            >
                                SKU Suffix
                            </label>
                            <Input
                                id="variant-suffix"
                                value={variantSuffix}
                                maxLength={50}
                                placeholder="e.g. 1L"
                                autoComplete="off"
                                spellCheck={false}
                                onChange={(event) =>
                                    setVariantSuffix(event.target.value)
                                }
                                className="h-9 font-mono"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <label
                                    htmlFor="variant-cost"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Cost Price
                                </label>
                                <Input
                                    id="variant-cost"
                                    type="number"
                                    min="0"
                                    step="0.0001"
                                    value={variantCost}
                                    inputMode="decimal"
                                    onChange={(event) =>
                                        setVariantCost(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <label
                                    htmlFor="variant-selling"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Selling Price
                                </label>
                                <Input
                                    id="variant-selling"
                                    type="number"
                                    min="0"
                                    step="0.0001"
                                    value={variantSelling}
                                    inputMode="decimal"
                                    onChange={(event) =>
                                        setVariantSelling(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                            <input
                                type="checkbox"
                                checked={variantActive}
                                onChange={(event) =>
                                    setVariantActive(event.target.checked)
                                }
                                className="size-4 accent-[#1e3a5f]"
                            />
                            Active variant
                        </label>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setVariantDialog(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            onClick={saveVariant}
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            {variantDialog?.variant
                                ? 'Save Changes'
                                : 'Add Variant'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={deletingVariant !== null}
                onOpenChange={(open) => !open && setDeletingVariant(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Variant?</DialogTitle>
                                <DialogDescription>
                                    “{deletingVariant?.name ?? 'This variant'}”
                                    will be removed. This action cannot be
                                    undone.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingVariant(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={() => {
                                if (!deletingVariant) {
                                    return;
                                }
                                router.delete(
                                    `/products/${product.id}/variants/${deletingVariant.id}`,
                                    {
                                        preserveScroll: true,
                                        onSuccess: () =>
                                            setDeletingVariant(null),
                                        onError: reportError,
                                    },
                                );
                            }}
                        >
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={barcodeDialog !== null}
                onOpenChange={(open) => !open && setBarcodeDialog(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {barcodeDialog?.barcode
                                ? 'Edit Barcode'
                                : 'Add Barcode'}
                        </DialogTitle>
                        <DialogDescription>
                            Active barcodes are globally unique. Setting a
                            barcode as primary replaces the current one.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="barcode-code"
                                className="text-sm font-medium text-slate-700"
                            >
                                Barcode
                            </label>
                            <Input
                                id="barcode-code"
                                value={barcodeCode}
                                maxLength={255}
                                placeholder="e.g. 8901234567890"
                                autoComplete="off"
                                spellCheck={false}
                                onChange={(event) =>
                                    setBarcodeCode(event.target.value)
                                }
                                className="h-9 font-mono"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <label
                                    htmlFor="barcode-type"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Type
                                </label>
                                <select
                                    id="barcode-type"
                                    value={barcodeType}
                                    onChange={(event) =>
                                        setBarcodeType(event.target.value)
                                    }
                                    className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                >
                                    <option value="primary">Primary</option>
                                    <option value="supplier">Supplier</option>
                                    <option value="internal">Internal</option>
                                    <option value="plu">PLU</option>
                                    <option value="carton">Carton</option>
                                </select>
                            </div>
                            <div className="grid gap-1.5">
                                <label
                                    htmlFor="barcode-unit"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Unit
                                </label>
                                <select
                                    id="barcode-unit"
                                    value={barcodeUnitId}
                                    onChange={(event) =>
                                        setBarcodeUnitId(event.target.value)
                                    }
                                    className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                >
                                    <option value="">No unit</option>
                                    {units.map((option) => (
                                        <option
                                            key={option.id}
                                            value={option.id}
                                        >
                                            {option.name}
                                            {option.short_code
                                                ? ` (${option.short_code})`
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                            <input
                                type="checkbox"
                                checked={barcodePrimary}
                                onChange={(event) =>
                                    setBarcodePrimary(event.target.checked)
                                }
                                className="size-4 accent-[#1e3a5f]"
                            />
                            Primary barcode
                        </label>
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                            <input
                                type="checkbox"
                                checked={barcodeActive}
                                onChange={(event) =>
                                    setBarcodeActive(event.target.checked)
                                }
                                className="size-4 accent-[#1e3a5f]"
                            />
                            Active barcode
                        </label>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setBarcodeDialog(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            onClick={saveBarcode}
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            {barcodeDialog?.barcode
                                ? 'Save Changes'
                                : 'Add Barcode'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={deletingBarcode !== null}
                onOpenChange={(open) => !open && setDeletingBarcode(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Remove Barcode?</DialogTitle>
                                <DialogDescription>
                                    <span className="font-mono">
                                        {deletingBarcode?.code}
                                    </span>{' '}
                                    will be removed
                                    {deletingBarcode?.is_primary
                                        ? ' and the oldest remaining active barcode becomes primary.'
                                        : '.'}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingBarcode(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={() => {
                                if (!deletingBarcode) {
                                    return;
                                }
                                router.delete(
                                    `/products/${product.id}/barcodes/${deletingBarcode.id}`,
                                    {
                                        preserveScroll: true,
                                        onSuccess: () =>
                                            setDeletingBarcode(null),
                                        onError: reportError,
                                    },
                                );
                            }}
                        >
                            Remove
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
        { title: 'All Products', href: '/products' },
        { title: 'Product Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
