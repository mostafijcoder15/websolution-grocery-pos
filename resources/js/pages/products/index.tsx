import { Link, router } from '@inertiajs/react';
import {
    Archive,
    Barcode,
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Power,
    Printer,
    RotateCcw,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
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
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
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
    ProductFilters,
    ProductOption,
    ProductPage,
    ProductSummary,
    ProductUnitOption,
} from '@/types/product';

function formatMoney(value: string | number | null): string {
    if (value === null || value === undefined || value === '') {
        return '—';
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
        return String(value);
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function formatQty(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') {
        return '0';
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
        return String(value);
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

export default function Index({
    products,
    filters,
    summary,
    categoryOptions,
    brandOptions,
    units,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
    canRestore,
}: {
    products: ProductPage;
    filters: ProductFilters;
    summary: ProductSummary;
    categoryOptions: ProductOption[];
    brandOptions: ProductOption[];
    units: ProductUnitOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    canRestore: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [archiving, setArchiving] = useState<Product | null>(null);
    const [barcodeProduct, setBarcodeProduct] = useState<Product | null>(null);
    const [barcodeCode, setBarcodeCode] = useState('');
    const [barcodeType, setBarcodeType] = useState('primary');
    const [barcodeUnitId, setBarcodeUnitId] = useState('');
    const [barcodePrimary, setBarcodePrimary] = useState(false);
    const [barcodeActive, setBarcodeActive] = useState(true);
    const [savingBarcode, setSavingBarcode] = useState(false);

    const apply = (patch: Record<string, string | undefined>): void => {
        router.get(
            '/products',
            {
                ...filters,
                search: search || undefined,
                ...patch,
                page: undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) {
                apply({});
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const toggleStatus = (product: Product): void => {
        router.patch(
            `/products/${product.id}/status`,
            { is_active: !product.is_active },
            { preserveScroll: true },
        );
    };

    const restoreProduct = (product: Product): void => {
        router.patch(
            `/products/${product.id}/restore`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Product could not be restored.',
                    ),
            },
        );
    };

    const openBarcodeDialog = (product: Product): void => {
        setBarcodeCode('');
        setBarcodeType('primary');
        setBarcodeUnitId('');
        setBarcodePrimary(false);
        setBarcodeActive(true);
        setBarcodeProduct(product);
    };

    const saveBarcode = (): void => {
        if (!barcodeProduct) {
            return;
        }

        router.post(
            `/products/${barcodeProduct.id}/barcodes`,
            {
                code: barcodeCode,
                type: barcodeType,
                unit_id: barcodeUnitId || null,
                is_primary: barcodePrimary,
                is_active: barcodeActive,
            },
            {
                preserveScroll: true,
                onStart: () => setSavingBarcode(true),
                onFinish: () => setSavingBarcode(false),
                onSuccess: () => setBarcodeProduct(null),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Barcode could not be added.',
                    ),
            },
        );
    };

    const confirmArchive = (): void => {
        if (!archiving) {
            return;
        }
        router.delete(`/products/${archiving.id}`, {
            preserveScroll: true,
            onSuccess: () => setArchiving(null),
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Product could not be archived.',
                ),
        });
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        All Products
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage your grocery catalog, pricing and availability.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" asChild className="bg-white">
                        <Link href="/products/print-labels">
                            <Printer className="size-4" /> Print Labels
                        </Link>
                    </Button>
                    {canCreate && (
                        <Button
                            asChild
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href="/products/create">
                                <Plus className="size-4" /> Add Product
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                <Summary label="Total Products" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Inactive" value={summary.inactive} />
                <Summary label="Archived" value={summary.archived} />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search by name, code or SKU..."
                        aria-label="Search products"
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    <Select
                        value={filters.category ?? ''}
                        onChange={(value) =>
                            apply({ category: value || undefined })
                        }
                        ariaLabel="Filter by category"
                        options={[
                            ['', 'All categories'],
                            ...categoryOptions.map((option) => [
                                String(option.id),
                                option.name,
                            ]),
                        ]}
                    />
                    <Select
                        value={filters.brand ?? ''}
                        onChange={(value) =>
                            apply({ brand: value || undefined })
                        }
                        ariaLabel="Filter by brand"
                        options={[
                            ['', 'All brands'],
                            ...brandOptions.map((option) => [
                                String(option.id),
                                option.name,
                            ]),
                        ]}
                    />
                    <Select
                        value={filters.status ?? ''}
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        ariaLabel="Filter by status"
                        options={[
                            ['', 'All status'],
                            ['active', 'Active'],
                            ['inactive', 'Inactive'],
                        ]}
                    />
                    <Select
                        value={filters.trashed ?? ''}
                        onChange={(value) =>
                            apply({ trashed: value || undefined })
                        }
                        ariaLabel="Filter archived"
                        options={[
                            ['', 'Hide archived'],
                            ['archived', 'Archived only'],
                            ['all', 'Include archived'],
                        ]}
                    />
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>Barcode</ListHeadCell>
                        <ListHeadCell>Category</ListHeadCell>
                        <ListHeadCell>Brand</ListHeadCell>
                        <ListHeadCell>Price</ListHeadCell>
                        <ListHeadCell>Stock</ListHeadCell>
                        <ListHeadCell>Tax</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {products.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No products found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a product or adjust your filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            products.data.map((product) => (
                                <ListRow key={product.id}>
                                    <ListCell primary>
                                        <span className="flex items-center gap-2.5">
                                            {product.image_url ? (
                                                <img
                                                    src={product.image_url}
                                                    alt=""
                                                    className="size-9 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                                                />
                                            ) : (
                                                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-400">
                                                    {product.name
                                                        .trim()
                                                        .slice(0, 2)
                                                        .toUpperCase()}
                                                </span>
                                            )}
                                            <span className="min-w-0">
                                                {product.deleted_at ? (
                                                    <span className="block truncate font-semibold text-slate-500">
                                                        {product.name}
                                                    </span>
                                                ) : (
                                                    <Link
                                                        href={`/products/${product.id}`}
                                                        className="block truncate font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                                    >
                                                        {product.name}
                                                    </Link>
                                                )}
                                                <span className="block truncate font-mono text-xs font-normal text-slate-400">
                                                    {product.code}
                                                    {product.sku
                                                        ? ` · ${product.sku}`
                                                        : ''}
                                                </span>
                                            </span>
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono text-xs">
                                            {product.primary_barcode?.code ??
                                                '—'}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {product.category?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        {product.brand?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {formatMoney(product.price)}
                                        </span>
                                        {product.discount_price && (
                                            <span className="block font-mono text-xs text-emerald-600">
                                                {formatMoney(
                                                    product.discount_price,
                                                )}{' '}
                                                sale
                                            </span>
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {formatQty(product.stock_quantity)}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {product.tax?.name ??
                                            (product.taxes_count
                                                ? `${product.taxes_count} taxes`
                                                : '—')}
                                    </ListCell>
                                    <ListCell>
                                        {product.deleted_at ? (
                                            <StatusDot
                                                dotClassName="bg-slate-400"
                                                textClassName="text-slate-500"
                                            >
                                                Archived
                                            </StatusDot>
                                        ) : (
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
                                        )}
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={`Actions for ${product.name}`}
                                                >
                                                    <MoreHorizontal className="size-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>
                                                    Product actions
                                                </DropdownMenuLabel>
                                                {!product.deleted_at && (
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/products/${product.id}`}
                                                        >
                                                            <ExternalLink className="size-4" />{' '}
                                                            View details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                )}
                                                {canUpdate &&
                                                    !product.deleted_at && (
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/products/${product.id}/edit`}
                                                            >
                                                                <Edit3 className="size-4" />{' '}
                                                                Edit product
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}
                                                {canUpdate &&
                                                    !product.deleted_at && (
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                openBarcodeDialog(
                                                                    product,
                                                                )
                                                            }
                                                        >
                                                            <Barcode className="size-4" />{' '}
                                                            Add barcode
                                                        </DropdownMenuItem>
                                                    )}
                                                {canStatus &&
                                                    !product.deleted_at && (
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                toggleStatus(
                                                                    product,
                                                                )
                                                            }
                                                        >
                                                            <Power className="size-4" />{' '}
                                                            {product.is_active
                                                                ? 'Deactivate'
                                                                : 'Activate'}
                                                        </DropdownMenuItem>
                                                    )}
                                                {canRestore &&
                                                    product.deleted_at && (
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                restoreProduct(
                                                                    product,
                                                                )
                                                            }
                                                        >
                                                            <RotateCcw className="size-4" />{' '}
                                                            Restore product
                                                        </DropdownMenuItem>
                                                    )}
                                                {canDelete &&
                                                    !product.deleted_at && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    setArchiving(
                                                                        product,
                                                                    )
                                                                }
                                                                className="text-red-600 focus:text-red-600"
                                                            >
                                                                <Archive className="size-4" />{' '}
                                                                Archive product
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {products.from ?? 0}–{products.to ?? 0} of{' '}
                        {products.total} products
                    </span>
                    <span className="flex items-center gap-1">
                        <Page href={products.links[0]?.url ?? null}>
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="px-2 text-xs font-semibold text-slate-600">
                            {products.current_page} / {products.last_page || 1}
                        </span>
                        <Page
                            href={
                                products.links[products.links.length - 1]
                                    ?.url ?? null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>

            <Dialog
                open={barcodeProduct !== null}
                onOpenChange={(open) => !open && setBarcodeProduct(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Add Barcode</DialogTitle>
                        <DialogDescription>
                            {barcodeProduct?.name} — active barcodes are
                            globally unique. Setting a barcode as primary
                            replaces the current one.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="list-barcode-code"
                                className="text-sm font-medium text-slate-700"
                            >
                                Barcode
                            </label>
                            <Input
                                id="list-barcode-code"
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
                                    htmlFor="list-barcode-type"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Type
                                </label>
                                <select
                                    id="list-barcode-type"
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
                                    htmlFor="list-barcode-unit"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Unit
                                </label>
                                <select
                                    id="list-barcode-unit"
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
                            onClick={() => setBarcodeProduct(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            onClick={saveBarcode}
                            disabled={
                                savingBarcode || barcodeCode.trim() === ''
                            }
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Barcode className="size-4" /> Add Barcode
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Dialog
                open={archiving !== null}
                onOpenChange={(open) => !open && setArchiving(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 shrink-0 text-amber-600" />
                            <div>
                                <DialogTitle>Archive Product?</DialogTitle>
                                <DialogDescription>
                                    “{archiving?.name}” will be hidden from
                                    sales and product lists. Products with sales
                                    history cannot be archived.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setArchiving(null)}
                        >
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={confirmArchive}>
                            <Trash2 className="size-4" /> Archive
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function Summary({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {value.toLocaleString()}
            </span>
        </div>
    );
}

function Select({
    value,
    onChange,
    options,
    ariaLabel,
}: {
    value: string;
    onChange: (value: string) => void;
    options: string[][];
    ariaLabel: string;
}) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-label={ariaLabel}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            {options.map(([option, label]) => (
                <option key={`${option}-${label}`} value={option}>
                    {label}
                </option>
            ))}
        </select>
    );
}

function Page({
    href,
    children,
}: {
    href: string | null;
    children: React.ReactNode;
}) {
    return href ? (
        <Button variant="outline" size="icon" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="icon" disabled>
            {children}
        </Button>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'All Products', href: '/products' },
    ] satisfies BreadcrumbItem[],
};
