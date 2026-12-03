import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    BadgeDollarSign,
    Barcode,
    Boxes,
    Building2,
    CircleDollarSign,
    ImagePlus,
    Leaf,
    ListOrdered,
    MoreHorizontal,
    Package,
    PackageCheck,
    Pencil,
    Plus,
    Power,
    Archive,
    ShoppingCart,
    Star,
    Tag,
    Trash2,
    TrendingUp,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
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
import { useFormatters } from '@/lib/format';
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

function HeroMetric({
    icon,
    label,
    value,
    iconClassName,
}: {
    icon: ReactNode;
    label: string;
    value: string;
    iconClassName: string;
}) {
    return (
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:border-r sm:last:border-r-0 xl:px-6">
            <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}
            >
                {icon}
            </span>
            <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                    {label}
                </p>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                    {value}
                </p>
            </div>
        </div>
    );
}

function SidebarDetail({
    icon,
    label,
    value,
}: {
    icon: ReactNode;
    label: string;
    value: string | null | undefined;
}) {
    return (
        <div className="flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                {icon}
            </span>
            <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.1em] text-slate-400 uppercase">
                    {label}
                </p>
                <p className="mt-0.5 text-sm leading-5 font-semibold break-words text-slate-700">
                    {value ?? 'Not provided'}
                </p>
            </div>
        </div>
    );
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
    const { moneyExact } = useFormatters();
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
        barcode: ProductBarcode;
    } | null>(null);
    const [barcodeCode, setBarcodeCode] = useState('');
    const [barcodeType, setBarcodeType] = useState('primary');
    const [barcodeUnitId, setBarcodeUnitId] = useState('');
    const [barcodePrimary, setBarcodePrimary] = useState(false);
    const [barcodeActive, setBarcodeActive] = useState(true);
    const [deletingBarcode, setDeletingBarcode] =
        useState<ProductBarcode | null>(null);

    const formatMoney = (
        value: string | number | null | undefined,
    ): string | null => {
        if (value === null || value === undefined || value === '') {
            return null;
        }

        return moneyExact(value);
    };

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

    const openBarcodeDialog = (barcode: ProductBarcode): void => {
        setBarcodeCode(barcode.code);
        setBarcodeType(barcode.type ?? 'primary');
        setBarcodeUnitId(barcode.unit_id ? String(barcode.unit_id) : '');
        setBarcodePrimary(barcode.is_primary);
        setBarcodeActive(barcode.is_active);
        setBarcodeDialog({ barcode });
    };

    const saveBarcode = (): void => {
        if (!barcodeDialog?.barcode) {
            return;
        }

        router.patch(
            `/products/${product.id}/barcodes/${barcodeDialog.barcode.id}`,
            {
                code: barcodeCode,
                type: barcodeType,
                unit_id: barcodeUnitId || null,
                is_primary: barcodePrimary,
                is_active: barcodeActive,
            },
            {
                preserveScroll: true,
                onSuccess: () => setBarcodeDialog(null),
                onError: reportError,
            },
        );
    };

    const taxAmountPerUnit =
        product.tax?.type === 'fixed' ? Number(product.tax.rate) || 0 : 0;
    const taxPercentage =
        product.tax?.type === 'percentage' ? Number(product.tax.rate) || 0 : 0;
    const costWithoutTax = Number(product.cost_price) || 0;
    const purchasePriceWithTax = product.tax_inclusive
        ? costWithoutTax
        : costWithoutTax * (1 + taxPercentage / 100) + taxAmountPerUnit;
    const salesPrice = Number(product.price) || 0;
    const profitMarginPercent =
        purchasePriceWithTax > 0
            ? ((salesPrice - purchasePriceWithTax) / purchasePriceWithTax) * 100
            : null;

    return (
        <main className="flex flex-1 flex-col bg-[#f5f7fa] p-4 sm:p-6 lg:p-8">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
                <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_12px_35px_-20px_rgba(15,23,42,0.28)]">
                    <div className="pointer-events-none absolute -top-28 -right-20 size-72 rounded-full bg-[#1b5bb5]/8 blur-3xl" />
                    <div className="relative grid gap-6 p-5 sm:p-7 xl:grid-cols-[220px_minmax(0,1fr)_auto] xl:items-center">
                        <div className="relative mx-auto w-full max-w-[220px]">
                            {product.image_url ? (
                                <img
                                    src={product.image_url}
                                    alt={`${product.name} product image`}
                                    className="aspect-square w-full rounded-2xl border border-slate-200 bg-slate-50 object-cover shadow-sm"
                                />
                            ) : (
                                <div className="flex aspect-square w-full items-center justify-center rounded-2xl border border-[#1b5bb5]/10 bg-gradient-to-br from-[#eef4fb] via-white to-[#dbeafe] text-[#1b5bb5] shadow-inner">
                                    <Package className="size-16 stroke-[1.35]" />
                                </div>
                            )}
                            <div className="absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 shadow-sm">
                                <PackageCheck className="size-3.5 text-emerald-600" />
                                {product.is_active
                                    ? 'Ready for sale'
                                    : 'Inactive product'}
                            </div>
                        </div>

                        <div className="min-w-0 text-center xl:text-left">
                            <div className="flex flex-wrap items-center justify-center gap-2 xl:justify-start">
                                <span className="text-[11px] font-bold tracking-[0.18em] text-[#1b5bb5] uppercase">
                                    Product overview
                                </span>
                                <span className="size-1 rounded-full bg-slate-300" />
                                <code className="font-mono text-xs font-semibold text-slate-500">
                                    {product.code}
                                </code>
                            </div>
                            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                                {product.name}
                            </h1>
                            <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-500 xl:mx-0">
                                {product.description ??
                                    'A clear view of this product’s identity, commercial setup and catalog information.'}
                            </p>
                            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 xl:justify-start">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                                    <Tag className="size-3.5 text-[#1b5bb5]" />
                                    {product.category?.name ?? 'Uncategorized'}
                                </span>
                                {product.brand && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                                        <Building2 className="size-3.5 text-[#1b5bb5]" />
                                        {product.brand.name}
                                    </span>
                                )}
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                                    <Package className="size-3.5 text-[#1b5bb5]" />
                                    {product.sku ?? 'No SKU'}
                                </span>
                                {product.featured && (
                                    <Badge className="border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-50">
                                        Featured
                                    </Badge>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center xl:flex-col xl:items-stretch xl:justify-end">
                            {canUpdate && (
                                <Button
                                    size="lg"
                                    className="h-11 w-full bg-[#1b5bb5] px-5 text-white shadow-sm hover:bg-[#164e96]"
                                    asChild
                                >
                                    <Link href={`/products/${product.id}/edit`}>
                                        <Pencil className="size-4" />
                                        Edit product
                                    </Link>
                                </Button>
                            )}
                            <Button
                                variant="outline"
                                size="lg"
                                className="h-11 w-full bg-white px-5 xl:w-auto"
                                asChild
                            >
                                <Link href="/products">
                                    <ArrowLeft className="size-4" />
                                    Back to products
                                </Link>
                            </Button>
                            {(canStatus || canDelete) && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            className="size-11 bg-white"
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
                    </div>

                    <div className="relative grid border-t border-slate-100 bg-slate-50/70 sm:grid-cols-2 xl:grid-cols-4">
                        <HeroMetric
                            icon={<ShoppingCart className="size-4" />}
                            label="Sales price"
                            value={formatMoney(product.price) ?? 'Not set'}
                            iconClassName="bg-blue-50 text-[#1b5bb5]"
                        />
                        <HeroMetric
                            icon={<CircleDollarSign className="size-4" />}
                            label="Purchase price"
                            value={
                                formatMoney(purchasePriceWithTax) ?? 'Not set'
                            }
                            iconClassName="bg-violet-50 text-violet-600"
                        />
                        <HeroMetric
                            icon={<TrendingUp className="size-4" />}
                            label="Profit margin"
                            value={
                                profitMarginPercent !== null
                                    ? `${profitMarginPercent.toFixed(2)}%`
                                    : 'Not available'
                            }
                            iconClassName="bg-emerald-50 text-emerald-600"
                        />
                        <HeroMetric
                            icon={<Package className="size-4" />}
                            label="Reorder level"
                            value={
                                formatQty(product.reorder_level) ?? 'Not set'
                            }
                            iconClassName="bg-amber-50 text-amber-600"
                        />
                    </div>
                </section>

                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="grid min-w-0 gap-5">
                        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 py-0 shadow-sm">
                            <CardHeader className="border-b border-slate-100 px-5 py-4 sm:px-6">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <span className="flex size-8 items-center justify-center rounded-lg bg-[#1b5bb5]/10 text-[#1b5bb5]">
                                        <Package className="size-4" />
                                    </span>
                                    Product profile
                                </CardTitle>
                                <CardDescription>
                                    Core identifiers, classification and
                                    ownership.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-5 px-5 py-5 sm:grid-cols-2 sm:px-6">
                                <InfoItem
                                    label="Product Name"
                                    value={product.name}
                                />
                                <InfoItem
                                    label="Product Code"
                                    value={product.code}
                                    mono
                                />
                                <InfoItem
                                    label="SKU"
                                    value={product.sku}
                                    mono
                                />
                                <InfoItem
                                    label="Slug"
                                    value={product.slug}
                                    mono
                                />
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

                        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 py-0 shadow-sm">
                            <CardHeader className="border-b border-slate-100 px-5 py-4 sm:px-6">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <span className="flex size-8 items-center justify-center rounded-lg bg-[#1b5bb5]/10 text-[#1b5bb5]">
                                        <BadgeDollarSign className="size-4" />
                                    </span>
                                    Pricing, units & tax
                                </CardTitle>
                                <CardDescription>
                                    Commercial rates, margin and tax
                                    configuration.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-5 px-5 py-5 sm:grid-cols-2 sm:px-6">
                                <InfoItem
                                    label="Price (without Tax)"
                                    value={formatMoney(product.cost_price)}
                                    mono
                                />
                                <InfoItem
                                    label="Purchase Price (with Tax)"
                                    value={
                                        product.cost_price !== null
                                            ? formatMoney(purchasePriceWithTax)
                                            : null
                                    }
                                    mono
                                />
                                <InfoItem
                                    label="Sales Price"
                                    value={formatMoney(product.price)}
                                    mono
                                />
                                <InfoItem
                                    label="Profit Margin (%)"
                                    value={
                                        profitMarginPercent !== null
                                            ? `${profitMarginPercent.toFixed(2)}%`
                                            : null
                                    }
                                    mono
                                />
                                <InfoItem
                                    label="MRP"
                                    value={formatMoney(product.mrp)}
                                    mono
                                />
                                <InfoItem
                                    label="Wholesale Price"
                                    value={formatMoney(product.wholesale_price)}
                                    mono
                                />
                                <InfoItem
                                    label="Discount Type"
                                    value={
                                        product.discount_type === 'percentage'
                                            ? 'Percentage (%)'
                                            : product.discount_price !== null
                                              ? 'Fixed amount'
                                              : null
                                    }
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
                                        product.taxes &&
                                        product.taxes.length > 0
                                            ? product.taxes
                                                  .map((tax) => tax.name)
                                                  .join(', ')
                                            : null
                                    }
                                />
                                <InfoItem
                                    label="Tax Type"
                                    value={
                                        product.tax_inclusive
                                            ? 'Inclusive'
                                            : 'Exclusive'
                                    }
                                />
                            </CardContent>
                        </Card>

                        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 py-0 shadow-sm">
                            <CardHeader className="border-b border-slate-100 px-5 py-4 sm:px-6">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <span className="flex size-8 items-center justify-center rounded-lg bg-[#1b5bb5]/10 text-[#1b5bb5]">
                                        <Boxes className="size-4" />
                                    </span>
                                    Inventory & tracking
                                </CardTitle>
                                <CardDescription>
                                    Reorder thresholds and label barcode rules.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-5 px-5 py-5 sm:grid-cols-2 sm:px-6">
                                <InfoItem
                                    label="Alert Quantity"
                                    value={formatQty(product.reorder_level)}
                                    mono
                                />
                                <InfoItem
                                    label="Min Selling Qty"
                                    value={formatQty(
                                        product.min_selling_quantity,
                                    )}
                                    mono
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

                        <div className="hidden">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Leaf className="size-4 text-[#1e3a5f]" />
                                        Food & Compliance
                                    </CardTitle>
                                    <CardDescription>
                                        Restrictions, storage and
                                        certifications.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="grid gap-5 sm:grid-cols-2">
                                    <InfoItem
                                        label="Minimum Age"
                                        value={
                                            product.min_age_required !== null
                                                ? String(
                                                      product.min_age_required,
                                                  )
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
                                                ? String(
                                                      product.storage_temp_min,
                                                  )
                                                : null
                                        }
                                    />
                                    <InfoItem
                                        label="Storage Max (°C)"
                                        value={
                                            product.storage_temp_max !== null
                                                ? String(
                                                      product.storage_temp_max,
                                                  )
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
                                        value={
                                            product.organic_certified
                                                ? 'Yes'
                                                : 'No'
                                        }
                                    />
                                    <InfoItem
                                        label="Halal Certified"
                                        value={
                                            product.halal_certified
                                                ? 'Yes'
                                                : 'No'
                                        }
                                    />
                                    <InfoItem
                                        label="Allergens"
                                        value={
                                            product.contains_allergens &&
                                            product.contains_allergens.length >
                                                0
                                                ? product.contains_allergens.join(
                                                      ', ',
                                                  )
                                                : null
                                        }
                                    />
                                    <InfoItem
                                        label="Nutrition"
                                        value={
                                            product.nutrition_info &&
                                            Object.keys(product.nutrition_info)
                                                .length > 0
                                                ? Object.entries(
                                                      product.nutrition_info,
                                                  )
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
                        </div>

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
                                        <ListHeadCell>
                                            Selling Price
                                        </ListHeadCell>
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
                                    {variants.length === 1 ? '' : 's'} · full
                                    SKU is product SKU plus suffix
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
                            />
                            {barcodes.length === 0 ? (
                                <div className="p-4 sm:p-5">
                                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                        <EmptyState
                                            icon={Barcode}
                                            title="No barcodes yet"
                                            description="No barcodes have been assigned to this product yet. Add one from the product list actions."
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
                                                        {barcode.type ??
                                                            'primary'}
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
                                                        {formatMoney(
                                                            row.price,
                                                        ) ?? '—'}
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
                                                        {row.status ??
                                                            'approved'}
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

                    <aside className="sticky top-5 grid min-w-0 gap-4">
                        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 py-0 shadow-sm">
                            <CardHeader className="border-b border-slate-100 px-5 py-4">
                                <CardTitle className="text-base">
                                    Catalog at a glance
                                </CardTitle>
                                <CardDescription>
                                    Commercial and ownership summary.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-4 px-5 py-5">
                                <SidebarDetail
                                    icon={<Tag className="size-4" />}
                                    label="Category"
                                    value={product.category?.name}
                                />
                                <SidebarDetail
                                    icon={<Building2 className="size-4" />}
                                    label="Brand"
                                    value={product.brand?.name}
                                />
                                <SidebarDetail
                                    icon={<Package className="size-4" />}
                                    label="Selling unit"
                                    value={product.unit?.name}
                                />
                                <SidebarDetail
                                    icon={
                                        <BadgeDollarSign className="size-4" />
                                    }
                                    label="Primary tax"
                                    value={
                                        product.tax
                                            ? `${product.tax.name} · ${product.tax.type === 'percentage' ? `${Number(product.tax.rate)}%` : moneyExact(product.tax.rate)}`
                                            : null
                                    }
                                />
                                <SidebarDetail
                                    icon={<Boxes className="size-4" />}
                                    label="Variants & barcodes"
                                    value={`${product.variants_count ?? variants.length} · ${product.barcodes_count ?? barcodes.length}`}
                                />
                            </CardContent>
                        </Card>

                        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 py-0 shadow-sm">
                            <CardHeader className="border-b border-slate-100 px-5 py-4">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <ImagePlus className="size-4 text-[#1b5bb5]" />
                                    Product media
                                </CardTitle>
                                <CardDescription>
                                    Primary image and gallery.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="px-5 py-5">
                                {product.image_url || gallery.length > 0 ? (
                                    <div className="grid grid-cols-2 gap-3">
                                        {product.image_url && (
                                            <img
                                                src={product.image_url}
                                                alt={`${product.name} primary`}
                                                className="aspect-square w-full rounded-xl border border-slate-200 bg-slate-50 object-cover"
                                            />
                                        )}
                                        {gallery.map((url) => (
                                            <img
                                                key={url}
                                                src={url}
                                                alt={`${product.name} gallery`}
                                                className="aspect-square w-full rounded-xl border border-slate-200 bg-slate-50 object-cover"
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center">
                                        <ImagePlus className="mx-auto size-7 text-slate-300" />
                                        <p className="mt-2 text-sm font-semibold text-slate-700">
                                            No images uploaded
                                        </p>
                                        <p className="mt-1 text-xs leading-5 text-slate-500">
                                            Add a primary image from the edit
                                            page.
                                        </p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 py-0 shadow-sm">
                            <CardHeader className="border-b border-slate-100 px-5 py-4">
                                <CardTitle className="text-base">
                                    Operational status
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-4 px-5 py-5">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                                        Status
                                    </span>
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
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                                        Featured
                                    </span>
                                    <span className="text-sm font-semibold text-slate-700">
                                        {product.featured ? 'Yes' : 'No'}
                                    </span>
                                </div>
                                <div className="border-t border-slate-100 pt-4">
                                    <InfoItem
                                        label="Created at"
                                        value={formatDateTime(
                                            product.created_at,
                                        )}
                                    />
                                </div>
                                <InfoItem
                                    label="Updated at"
                                    value={formatDateTime(product.updated_at)}
                                />
                            </CardContent>
                        </Card>
                    </aside>
                </div>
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
                        <DialogTitle>Edit Barcode</DialogTitle>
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
                            Save Changes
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
