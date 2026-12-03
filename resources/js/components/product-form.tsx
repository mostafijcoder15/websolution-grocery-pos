import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Banknote,
    Barcode,
    Boxes,
    Building2,
    ImagePlus,
    Leaf,
    LoaderCircle,
    Package,
    Plus,
    Ruler,
    Settings2,
    Trash2,
    TriangleAlert,
    Upload,
    X,
} from 'lucide-react';
import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type FormEvent,
    type MouseEvent as ReactMouseEvent,
} from 'react';
import { toast } from 'sonner';
import { FormField, FormSection } from '@/components/form-field';
import {
    FormSubmitWatcher,
    ToggleSwitch,
    focusFirstError,
} from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/date-picker';
import type {
    Product,
    ProductCategoryOption,
    ProductCompany,
    ProductOption,
    ProductTaxOption,
    ProductUnitOption,
    ProductWarehouseOption,
} from '@/types/product';
import type { PurchasableProduct } from '@/types/purchase';

function deriveDiscountValue(product?: Product): string {
    if (
        !product ||
        product.discount_price === null ||
        product.discount_price === undefined ||
        product.price === null ||
        product.price === undefined
    ) {
        return '';
    }
    const base = Number(product.price);
    const stored = Number(product.discount_price);
    if (!(base > 0)) {
        return '';
    }
    const value =
        product.discount_type === 'percentage'
            ? (1 - stored / base) * 100
            : base - stored;

    return value.toFixed(2);
}

const PRICE_RE = /^\d{1,11}(\.\d{1,4})?$/;
const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;

function readCookie(name: string): string {
    const match = document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${name}=`));

    return match ? decodeURIComponent(match.split('=')[1]) : '';
}

function slugify(value: string): string {
    return value
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 255);
}

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Product name is required.';
    }
    if (name.length < 2) {
        return 'Product name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Product name must not exceed 255 characters.';
    }
    return undefined;
}

function validateCode(value: string): string | undefined {
    if (value.trim() === '') {
        return 'Product code is required.';
    }
    if (value.length > 255) {
        return 'Product code must not exceed 255 characters.';
    }
    return undefined;
}

function validateSlug(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
        return 'Slug may only contain lowercase letters, numbers and hyphens.';
    }
    return undefined;
}

function validatePrice(value: string, label: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (!PRICE_RE.test(value.trim())) {
        return `${label} must be up to 11 digits with max 4 decimals.`;
    }
    return undefined;
}

function validateQty(value: string, label: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (!QTY_RE.test(value.trim())) {
        return `${label} must be a valid quantity (max 3 decimals).`;
    }
    return undefined;
}

function validateInt(
    value: string,
    label: string,
    max: number,
): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 0) {
        return `${label} must be a whole number of 0 or more.`;
    }
    if (amount > max) {
        return `${label} must not exceed ${max}.`;
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'code',
    'sku',
    'slug',
    'category_id',
    'brand_id',
    'manufacturer_id',
    'unit_id',
    'purchase_unit_id',
    'tax_id',
    'cost_price',
    'price',
    'wholesale_price',
    'discount_price',
    'max_discount_percent',
    'reorder_level',
    'min_selling_quantity',
    'barcode_format',
    'image',
    'gallery',
    'min_age_required',
    'company_id',
];

type NutritionRow = { key: string; value: string };

/**
 * Renders the form inside a dialog (e.g. the purchase page's Add Product modal).
 * Submits as JSON and reports the created product instead of navigating.
 */
export type ProductFormModal = {
    companyId: string;
    initialName: string;
    onSaved: (product: PurchasableProduct) => void;
    onCancel: () => void;
};

export function ProductForm({
    product,
    nextCode,
    categories,
    brands,
    manufacturers,
    units,
    taxes,
    warehouses = [],
    companies,
    companyName,
    modal,
}: {
    product?: Product;
    nextCode?: string | null;
    categories: ProductCategoryOption[];
    brands: ProductOption[];
    manufacturers: ProductOption[];
    units: ProductUnitOption[];
    taxes: ProductTaxOption[];
    warehouses?: ProductWarehouseOption[];
    companies: ProductCompany[];
    companyName: string | null;
    modal?: ProductFormModal;
}) {
    const isEdit = product !== undefined;
    const action = isEdit ? `/products/${product.id}` : '/products';

    const [name, setName] = useState(product?.name ?? modal?.initialName ?? '');
    const [code, setCode] = useState(product?.code ?? '');
    const [sku, setSku] = useState(product?.sku ?? '');
    const [slug, setSlug] = useState(
        product?.slug ?? slugify(modal?.initialName ?? ''),
    );
    const [slugTouched, setSlugTouched] = useState(isEdit);
    const [categoryId, setCategoryId] = useState(
        product?.category_id ? String(product.category_id) : '',
    );
    const [brandId, setBrandId] = useState(
        product?.brand_id ? String(product.brand_id) : '',
    );
    const [manufacturerId, setManufacturerId] = useState(
        product?.manufacturer_id ? String(product.manufacturer_id) : '',
    );
    const [description, setDescription] = useState(product?.description ?? '');

    const [unitId, setUnitId] = useState(
        product?.unit_id ? String(product.unit_id) : '',
    );
    const [purchaseUnitId, setPurchaseUnitId] = useState(
        product?.purchase_unit_id ? String(product.purchase_unit_id) : '',
    );
    const [taxId, setTaxId] = useState(
        product?.tax_id ? String(product.tax_id) : '',
    );
    const [taxIds, setTaxIds] = useState<number[]>(
        product?.taxes?.map((tax) => tax.id) ??
            (product?.tax_id ? [product.tax_id] : []),
    );
    const [taxInclusive, setTaxInclusive] = useState(
        product?.tax_inclusive ?? false,
    );

    const [costPrice, setCostPrice] = useState(
        product?.cost_price !== null && product?.cost_price !== undefined
            ? String(product.cost_price)
            : '',
    );
    const [price, setPrice] = useState(
        product?.price !== null && product?.price !== undefined
            ? String(product.price)
            : '',
    );
    const [wholesalePrice, setWholesalePrice] = useState(
        product?.wholesale_price !== null &&
            product?.wholesale_price !== undefined
            ? String(product.wholesale_price)
            : '',
    );
    const [discountType, setDiscountType] = useState<'fixed' | 'percentage'>(
        product?.discount_type === 'percentage' ? 'percentage' : 'fixed',
    );
    const [discountValue, setDiscountValue] = useState(
        deriveDiscountValue(product),
    );
    const discountPrice = ((): string => {
        if (discountValue.trim() === '' || price.trim() === '') {
            return '';
        }
        const value = Number(discountValue);
        const base = Number(price);
        if (Number.isNaN(value) || Number.isNaN(base)) {
            return '';
        }
        const amount =
            discountType === 'percentage'
                ? base * (1 - value / 100)
                : base - value;

        return amount.toFixed(2);
    })();
    const [mrp, setMrp] = useState(
        product?.mrp !== null && product?.mrp !== undefined
            ? String(product.mrp)
            : '',
    );
    const [companyId, setCompanyId] = useState(modal?.companyId ?? '');
    const isWarehouseInScope = (warehouse: ProductWarehouseOption): boolean =>
        companies.length === 0
            ? companyId === '' || String(warehouse.company_id) === companyId
            : String(warehouse.company_id) === companyId;
    const [warehouseId, setWarehouseId] = useState(() =>
        String(
            warehouses.find(
                (warehouse) =>
                    warehouse.is_default && isWarehouseInScope(warehouse),
            )?.id ?? '',
        ),
    );
    const scopedWarehouses = warehouses.filter(isWarehouseInScope);
    const [openingStock, setOpeningStock] = useState('');
    const [maxDiscountPercent, setMaxDiscountPercent] = useState(
        product?.max_discount_percent !== null &&
            product?.max_discount_percent !== undefined
            ? String(product.max_discount_percent)
            : '',
    );

    const [reorderLevel, setReorderLevel] = useState(
        product?.reorder_level !== null && product?.reorder_level !== undefined
            ? String(Number(product.reorder_level))
            : '0',
    );
    const [minSellingQty, setMinSellingQty] = useState(
        product?.min_selling_quantity !== null &&
            product?.min_selling_quantity !== undefined
            ? String(Number(product.min_selling_quantity))
            : '1',
    );
    const [barcodeFormat, setBarcodeFormat] = useState(
        product?.barcode_format ?? '',
    );
    const [printLabel, setPrintLabel] = useState(
        product?.print_barcode_on_label ?? false,
    );

    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(
        product?.image_url ?? null,
    );
    const [removeImage, setRemoveImage] = useState(false);
    const [imageError, setImageError] = useState<string | undefined>();
    const imageRef = useRef<HTMLInputElement>(null);
    const galleryRef = useRef<HTMLInputElement>(null);
    const imageObjectUrlRef = useRef<string | null>(null);

    const [keptGallery, setKeptGallery] = useState<string[]>(
        product?.gallery ?? [],
    );
    const [removedGallery, setRemovedGallery] = useState<string[]>([]);
    const [newGallery, setNewGallery] = useState<
        { file: File; preview: string }[]
    >([]);
    const [galleryError, setGalleryError] = useState<string | undefined>();

    const [minAge, setMinAge] = useState(
        product?.min_age_required !== null &&
            product?.min_age_required !== undefined
            ? String(product.min_age_required)
            : '',
    );
    const [restrictedHours, setRestrictedHours] = useState(
        product?.restricted_sale_hours ?? '',
    );
    const [tempMin, setTempMin] = useState(
        product?.storage_temp_min !== null &&
            product?.storage_temp_min !== undefined
            ? String(product.storage_temp_min)
            : '',
    );
    const [tempMax, setTempMax] = useState(
        product?.storage_temp_max !== null &&
            product?.storage_temp_max !== undefined
            ? String(product.storage_temp_max)
            : '',
    );
    const [originCountry, setOriginCountry] = useState(
        product?.origin_country ?? '',
    );
    const [organic, setOrganic] = useState(product?.organic_certified ?? false);
    const [halal, setHalal] = useState(product?.halal_certified ?? false);
    const [allergens, setAllergens] = useState(
        product?.contains_allergens?.join(', ') ?? '',
    );
    const [nutrition, setNutrition] = useState<NutritionRow[]>(() => {
        const entries = product?.nutrition_info
            ? Object.entries(product.nutrition_info)
            : [];
        return entries.length > 0
            ? entries.map(([key, value]) => ({ key, value: String(value) }))
            : [{ key: '', value: '' }];
    });

    const [seasonal, setSeasonal] = useState(product?.seasonal ?? false);
    const [seasonStart, setSeasonStart] = useState(
        product?.season_start ? String(product.season_start).slice(0, 10) : '',
    );
    const [seasonEnd, setSeasonEnd] = useState(
        product?.season_end ? String(product.season_end).slice(0, 10) : '',
    );
    const [featured, setFeatured] = useState(product?.featured ?? false);
    const [isActive, setIsActive] = useState(product?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);

    const nutritionPayload = useMemo(() => {
        const result: Record<string, string> = {};
        for (const row of nutrition) {
            const key = row.key.trim();
            if (key !== '' && row.value.trim() !== '') {
                result[key] = row.value.trim();
            }
        }
        return result;
    }, [nutrition]);

    const allergenList = useMemo(
        () =>
            allergens
                .split(',')
                .map((item) => item.trim())
                .filter((item) => item !== ''),
        [allergens],
    );

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const put = (key: string, error: string | undefined): void => {
            if (error) {
                result[key] = error;
            }
        };
        put('name', validateName(name));
        if (isEdit) {
            put('code', validateCode(code));
        }
        if (sku.trim() !== '' && sku.length > 100) {
            result.sku = 'SKU must not exceed 100 characters.';
        }
        put('slug', validateSlug(slug));
        if (categoryId === '') {
            result.category_id = 'Category is required.';
        }
        if (unitId === '') {
            result.unit_id = 'Selling unit is required.';
        }
        put('cost_price', validatePrice(costPrice, 'Cost price'));
        put('price', validatePrice(price, 'Selling price'));
        put(
            'wholesale_price',
            validatePrice(wholesalePrice, 'Wholesale price'),
        );
        put('discount_price', validatePrice(discountPrice, 'Discount price'));
        if (
            discountPrice.trim() !== '' &&
            price.trim() !== '' &&
            (Number(discountPrice) >= Number(price) ||
                Number(discountPrice) < 0)
        ) {
            result.discount_price =
                'Discount price must be less than the selling price.';
        }
        if (
            wholesalePrice.trim() !== '' &&
            price.trim() !== '' &&
            Number(wholesalePrice) > Number(price)
        ) {
            result.wholesale_price =
                'Wholesale price must not exceed the selling price.';
        }
        if (maxDiscountPercent.trim() !== '') {
            const amount = Number(maxDiscountPercent);
            if (!Number.isFinite(amount) || amount < 0 || amount > 100) {
                result.max_discount_percent =
                    'Max discount must be between 0 and 100.';
            }
        }
        put('reorder_level', validateQty(reorderLevel, 'Reorder level'));
        put(
            'min_selling_quantity',
            validateQty(minSellingQty, 'Minimum selling quantity'),
        );
        put('min_age_required', validateInt(minAge, 'Minimum age', 120));
        if (imageError) {
            result.image = imageError;
        }
        if (galleryError) {
            result.gallery = galleryError;
        }
        if (keptGallery.length + newGallery.length > 8) {
            result.gallery = 'A maximum of 8 gallery images is allowed.';
        }
        return result;
    }, [
        isEdit,
        name,
        code,
        sku,
        slug,
        categoryId,
        unitId,
        costPrice,
        price,
        wholesalePrice,
        discountPrice,
        maxDiscountPercent,
        reorderLevel,
        minSellingQty,
        minAge,
        imageError,
        galleryError,
        keptGallery,
        newGallery,
    ]);

    const markTouched = (key: string): void => {
        setTouched((previous) =>
            previous[key] ? previous : { ...previous, [key]: true },
        );
    };

    const visibleError = (
        key: string,
        serverError?: string,
    ): string | undefined => {
        if (serverError) {
            return serverError;
        }
        if (showAllErrors || touched[key]) {
            return clientErrors[key];
        }
        return undefined;
    };

    useEffect(() => {
        return () => {
            if (imageObjectUrlRef.current) {
                URL.revokeObjectURL(imageObjectUrlRef.current);
            }
            for (const item of newGallery) {
                URL.revokeObjectURL(item.preview);
            }
        };
    }, []);

    const handleNameChange = (value: string): void => {
        setName(value);
        if (!slugTouched) {
            setSlug(slugify(value));
        }
    };

    const handleCategoryChange = (value: string): void => {
        setCategoryId(value);
        markTouched('category_id');
    };

    const toggleTaxId = (id: number): void => {
        setTaxIds((previous) =>
            previous.includes(id)
                ? previous.filter((item) => item !== id)
                : [...previous, id],
        );
        markTouched('tax_ids');
    };

    const checkImageFile = (file: File): string | undefined => {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            return 'Product image must be a JPG, PNG or WebP file.';
        }
        if (file.size > 2 * 1024 * 1024) {
            return 'Product image must not exceed 2 MB.';
        }
        return undefined;
    };

    const handleImageSelect = (file: File | undefined): void => {
        setImageError(undefined);
        if (!file) {
            return;
        }
        const error = checkImageFile(file);
        if (error) {
            setImageError(error);
            return;
        }
        if (imageObjectUrlRef.current) {
            URL.revokeObjectURL(imageObjectUrlRef.current);
        }
        imageObjectUrlRef.current = URL.createObjectURL(file);
        setImageFile(file);
        setImagePreview(imageObjectUrlRef.current);
        setRemoveImage(false);
        markTouched('image');
    };

    const handleImageRemove = (): void => {
        if (imageObjectUrlRef.current) {
            URL.revokeObjectURL(imageObjectUrlRef.current);
            imageObjectUrlRef.current = null;
        }
        setImageFile(null);
        setImagePreview(null);
        setRemoveImage(isEdit && Boolean(product?.image));
        setImageError(undefined);
        if (imageRef.current) {
            imageRef.current.value = '';
        }
    };

    const selectedPrimaryTax = taxes.find((tax) => String(tax.id) === taxId);
    const taxAmountPerUnit = (() => {
        if (!selectedPrimaryTax) {
            return 0;
        }
        const taxValue = Number(selectedPrimaryTax.rate) || 0;
        return selectedPrimaryTax.type === 'fixed' ? taxValue : 0;
    })();
    const taxPercentage =
        selectedPrimaryTax?.type === 'percentage'
            ? Number(selectedPrimaryTax.rate) || 0
            : 0;
    const priceWithoutTax = Number(costPrice) || 0;
    const purchasePriceWithTax = taxInclusive
        ? priceWithoutTax
        : priceWithoutTax * (1 + taxPercentage / 100) + taxAmountPerUnit;
    const sellingPrice = Number(price) || 0;
    const profitMarginPercent =
        purchasePriceWithTax > 0
            ? ((sellingPrice - purchasePriceWithTax) / purchasePriceWithTax) *
              100
            : null;

    const handleGallerySelect = (files: FileList | null): void => {
        setGalleryError(undefined);
        if (!files) {
            return;
        }
        const room = 8 - keptGallery.length - newGallery.length;
        const picked = Array.from(files).slice(0, Math.max(room, 0));
        if (Array.from(files).length > picked.length) {
            setGalleryError('A maximum of 8 gallery images is allowed.');
        }
        for (const file of picked) {
            const error = checkImageFile(file);
            if (error) {
                setGalleryError(error);
                continue;
            }
            setNewGallery((previous) => [
                ...previous,
                { file, preview: URL.createObjectURL(file) },
            ]);
        }
        markTouched('gallery');
        if (galleryRef.current) {
            galleryRef.current.value = '';
        }
    };

    const removeKeptGallery = (path: string): void => {
        setKeptGallery((previous) => previous.filter((item) => item !== path));
        setRemovedGallery((previous) => [...previous, path]);
    };

    const removeNewGallery = (preview: string): void => {
        setNewGallery((previous) => {
            const target = previous.find((item) => item.preview === preview);
            if (target) {
                URL.revokeObjectURL(target.preview);
            }
            return previous.filter((item) => item.preview !== preview);
        });
    };

    const handleSubmitClick = (
        event: ReactMouseEvent<HTMLButtonElement>,
    ): void => {
        if (Object.keys(clientErrors).length > 0) {
            event.preventDefault();
            event.stopPropagation();
            setShowAllErrors(true);
            toast.error('Please fix the highlighted fields.');
            focusFirstError(clientErrors, ERROR_ORDER);
            return;
        }
        submitAttemptedRef.current = true;
    };

    const [modalProcessing, setModalProcessing] = useState(false);
    const [modalErrors, setModalErrors] = useState<Record<string, string>>({});

    const handleModalSubmit = async (
        event: FormEvent<HTMLFormElement>,
    ): Promise<void> => {
        event.preventDefault();
        event.stopPropagation();
        if (!modal) {
            return;
        }
        setModalErrors({});
        setModalProcessing(true);
        try {
            const response = await fetch(action, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-XSRF-TOKEN': readCookie('XSRF-TOKEN'),
                },
                body: new FormData(event.currentTarget),
            });
            const data = await response.json();
            if (response.status === 422) {
                const fieldErrors: Record<string, string> = {};
                for (const [key, messages] of Object.entries(
                    (data.errors ?? {}) as Record<string, string[]>,
                )) {
                    fieldErrors[key] = messages[0];
                }
                setModalErrors(fieldErrors);
                return;
            }
            if (!response.ok) {
                toast.error(data.message ?? 'Could not add the product.');
                return;
            }
            toast.success('Product added.');
            modal.onSaved(data.product as PurchasableProduct);
        } catch {
            toast.error('Could not add the product. Please try again.');
        } finally {
            setModalProcessing(false);
        }
    };

    const handleCancel = (): void => {
        if (modal) {
            modal.onCancel();
            return;
        }
        router.visit(isEdit ? `/products/${product?.id}` : '/products');
    };

    const selectClass =
        'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

    const renderForm = ({
        processing,
        errors,
        wasSuccessful,
    }: {
        processing: boolean;
        errors: Record<string, string>;
        wasSuccessful: boolean;
    }) => (
        <>
            <FormSubmitWatcher
                wasSuccessful={wasSuccessful}
                errors={errors as Record<string, string>}
                onSubmitted={() => {
                    submittedRef.current = true;
                }}
                onServerErrors={(serverErrors) => {
                    if (submitAttemptedRef.current) {
                        submitAttemptedRef.current = false;
                        toast.error('Please fix the highlighted fields.');
                        focusFirstError(serverErrors, ERROR_ORDER);
                    }
                }}
            />

            {modal && companyId !== '' && (
                <input type="hidden" name="company_id" value={companyId} />
            )}
            {!modal && (
                <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Products · All Products
                        </p>
                        <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                            {isEdit ? 'Edit Product' : 'Add Product'}
                        </h1>
                        <p className="mt-1 max-w-xl text-sm text-slate-500">
                            {isEdit
                                ? 'Update product details, pricing, inventory rules and compliance.'
                                : 'Create a new grocery product with pricing and inventory rules.'}
                        </p>
                    </div>
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/products">
                            <ArrowLeft className="size-4" />
                            Back to Products
                        </Link>
                    </Button>
                </header>
            )}

            {Object.keys(errors).length > 0 && (
                <div
                    role="alert"
                    className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    Please correct the highlighted fields before saving.
                </div>
            )}

            <div className="grid gap-4">
                <FormSection
                    title="Basic Information"
                    description="Name, identifiers, classification and description."
                    icon={<Package className="size-4" />}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            id="name"
                            label="Product Name"
                            required
                            error={visibleError(
                                'name',
                                errors.name as string | undefined,
                            )}
                        >
                            <Input
                                id="name"
                                name="name"
                                value={name}
                                maxLength={255}
                                placeholder="e.g. Miniket Rice 5kg"
                                autoComplete="off"
                                aria-invalid={
                                    !!visibleError(
                                        'name',
                                        errors.name as string | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    handleNameChange(event.target.value)
                                }
                                onBlur={() => markTouched('name')}
                                className="h-9"
                            />
                        </FormField>
                        <FormField
                            id="code"
                            label="Product Code"
                            required
                            error={visibleError(
                                'code',
                                errors.code as string | undefined,
                            )}
                            hint={
                                isEdit
                                    ? 'Unique within your company.'
                                    : 'Generated automatically when you save.'
                            }
                        >
                            <Input
                                id="code"
                                name={isEdit ? 'code' : undefined}
                                value={isEdit ? code : (nextCode ?? '')}
                                readOnly={!isEdit}
                                maxLength={255}
                                placeholder={
                                    isEdit ? 'e.g. PRD-0001' : 'Auto-generated'
                                }
                                autoComplete="off"
                                aria-invalid={
                                    !!visibleError(
                                        'code',
                                        errors.code as string | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setCode(event.target.value)
                                }
                                onBlur={() => markTouched('code')}
                                className="h-9 font-mono"
                            />
                        </FormField>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            id="sku"
                            label="SKU"
                            error={visibleError(
                                'sku',
                                errors.sku as string | undefined,
                            )}
                            hint="Unique among active products. Leave empty to skip."
                        >
                            <Input
                                id="sku"
                                name="sku"
                                value={sku}
                                maxLength={100}
                                placeholder="e.g. RICE-MIN-5KG"
                                spellCheck={false}
                                autoComplete="off"
                                aria-invalid={
                                    !!visibleError(
                                        'sku',
                                        errors.sku as string | undefined,
                                    )
                                }
                                onChange={(event) => setSku(event.target.value)}
                                onBlur={() => markTouched('sku')}
                                className="h-9 font-mono"
                            />
                        </FormField>
                        <FormField
                            id="slug"
                            label="Slug"
                            error={visibleError(
                                'slug',
                                errors.slug as string | undefined,
                            )}
                            hint={
                                slug.trim() === ''
                                    ? 'Left empty, a slug is generated from the name.'
                                    : undefined
                            }
                        >
                            <Input
                                id="slug"
                                name="slug"
                                value={slug}
                                maxLength={255}
                                placeholder="e.g. miniket-rice-5kg"
                                spellCheck={false}
                                autoComplete="off"
                                aria-invalid={
                                    !!visibleError(
                                        'slug',
                                        errors.slug as string | undefined,
                                    )
                                }
                                onChange={(event) => {
                                    setSlug(slugify(event.target.value));
                                    setSlugTouched(true);
                                }}
                                onBlur={() => markTouched('slug')}
                                className="h-9 font-mono"
                            />
                        </FormField>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <FormField
                            id="category_id"
                            label="Category"
                            required
                            error={visibleError(
                                'category_id',
                                errors.category_id as string | undefined,
                            )}
                        >
                            <select
                                id="category_id"
                                name="category_id"
                                value={categoryId}
                                onChange={(event) =>
                                    handleCategoryChange(event.target.value)
                                }
                                aria-invalid={
                                    !!visibleError(
                                        'category_id',
                                        errors.category_id as
                                            | string
                                            | undefined,
                                    )
                                }
                                className={selectClass}
                            >
                                <option value="" disabled>
                                    Select a category
                                </option>
                                {categories.map((option) => (
                                    <option key={option.id} value={option.id}>
                                        {option.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                        <FormField
                            id="brand_id"
                            label="Brand"
                            error={visibleError(
                                'brand_id',
                                errors.brand_id as string | undefined,
                            )}
                        >
                            <select
                                id="brand_id"
                                name="brand_id"
                                value={brandId}
                                onChange={(event) => {
                                    setBrandId(event.target.value);
                                    markTouched('brand_id');
                                }}
                                aria-invalid={
                                    !!visibleError(
                                        'brand_id',
                                        errors.brand_id as string | undefined,
                                    )
                                }
                                className={selectClass}
                            >
                                <option value="">No brand</option>
                                {brands.map((option) => (
                                    <option key={option.id} value={option.id}>
                                        {option.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                        <FormField
                            id="manufacturer_id"
                            label="Manufacturer"
                            error={visibleError(
                                'manufacturer_id',
                                errors.manufacturer_id as string | undefined,
                            )}
                        >
                            <select
                                id="manufacturer_id"
                                name="manufacturer_id"
                                value={manufacturerId}
                                onChange={(event) => {
                                    setManufacturerId(event.target.value);
                                    markTouched('manufacturer_id');
                                }}
                                aria-invalid={
                                    !!visibleError(
                                        'manufacturer_id',
                                        errors.manufacturer_id as
                                            | string
                                            | undefined,
                                    )
                                }
                                className={selectClass}
                            >
                                <option value="">No manufacturer</option>
                                {manufacturers.map((option) => (
                                    <option key={option.id} value={option.id}>
                                        {option.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    </div>
                    <FormField
                        id="description"
                        label="Description"
                        error={errors.description as string | undefined}
                    >
                        <textarea
                            id="description"
                            name="description"
                            value={description}
                            maxLength={5000}
                            rows={3}
                            placeholder="Short description shown on shelf labels and receipts."
                            onChange={(event) =>
                                setDescription(event.target.value)
                            }
                            onBlur={() => markTouched('description')}
                            className="border-input focus-visible:ring-ring min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2"
                        />
                    </FormField>
                    {!isEdit && companies.length > 0 && (
                        <FormField
                            id="company_id"
                            label="Company"
                            required
                            error={errors.company_id as string | undefined}
                        >
                            <select
                                id="company_id"
                                name="company_id"
                                aria-invalid={!!errors.company_id}
                                className={selectClass}
                                value={companyId}
                                onChange={(event) => {
                                    setCompanyId(event.target.value);
                                    setWarehouseId(
                                        String(
                                            warehouses.find(
                                                (warehouse) =>
                                                    warehouse.is_default &&
                                                    String(
                                                        warehouse.company_id,
                                                    ) === event.target.value,
                                            )?.id ?? '',
                                        ),
                                    );
                                }}
                            >
                                <option value="" disabled>
                                    Select a company
                                </option>
                                {companies.map((company) => (
                                    <option key={company.id} value={company.id}>
                                        {company.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    )}
                    {companyName && (
                        <p className="flex items-center gap-1.5 text-xs text-slate-500">
                            <Building2 className="size-3.5" />
                            This product will belong to{' '}
                            <span className="font-semibold text-slate-700">
                                {companyName}
                            </span>
                            .
                        </p>
                    )}
                </FormSection>

                <FormSection
                    title="Units & Tax"
                    description="Selling and purchase units plus applicable taxes."
                    icon={<Ruler className="size-4" />}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            id="unit_id"
                            label="Selling Unit"
                            required
                            error={visibleError(
                                'unit_id',
                                errors.unit_id as string | undefined,
                            )}
                        >
                            <select
                                id="unit_id"
                                name="unit_id"
                                value={unitId}
                                onChange={(event) => {
                                    setUnitId(event.target.value);
                                    markTouched('unit_id');
                                }}
                                aria-invalid={
                                    !!visibleError(
                                        'unit_id',
                                        errors.unit_id as string | undefined,
                                    )
                                }
                                className={selectClass}
                            >
                                <option value="" disabled>
                                    Select a unit
                                </option>
                                {units.map((option) => (
                                    <option key={option.id} value={option.id}>
                                        {option.name}
                                        {option.short_code
                                            ? ` (${option.short_code})`
                                            : ''}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                        <FormField
                            id="purchase_unit_id"
                            label="Purchase Unit"
                            error={visibleError(
                                'purchase_unit_id',
                                errors.purchase_unit_id as string | undefined,
                            )}
                            hint="Unit used when buying from suppliers."
                        >
                            <select
                                id="purchase_unit_id"
                                name="purchase_unit_id"
                                value={purchaseUnitId}
                                onChange={(event) => {
                                    setPurchaseUnitId(event.target.value);
                                    markTouched('purchase_unit_id');
                                }}
                                aria-invalid={
                                    !!visibleError(
                                        'purchase_unit_id',
                                        errors.purchase_unit_id as
                                            | string
                                            | undefined,
                                    )
                                }
                                className={selectClass}
                            >
                                <option value="">Same as selling unit</option>
                                {units.map((option) => (
                                    <option key={option.id} value={option.id}>
                                        {option.name}
                                        {option.short_code
                                            ? ` (${option.short_code})`
                                            : ''}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            id="tax_id"
                            label="Primary Tax"
                            error={visibleError(
                                'tax_id',
                                errors.tax_id as string | undefined,
                            )}
                            hint="Default tax; also kept in the tax list."
                        >
                            <select
                                id="tax_id"
                                name="tax_id"
                                value={taxId}
                                onChange={(event) => {
                                    setTaxId(event.target.value);
                                    markTouched('tax_id');
                                    if (
                                        event.target.value !== '' &&
                                        !taxIds.includes(
                                            Number(event.target.value),
                                        )
                                    ) {
                                        setTaxIds((previous) => [
                                            ...previous,
                                            Number(event.target.value),
                                        ]);
                                    }
                                }}
                                aria-invalid={
                                    !!visibleError(
                                        'tax_id',
                                        errors.tax_id as string | undefined,
                                    )
                                }
                                className={selectClass}
                            >
                                <option value="">No tax</option>
                                {taxes.map((option) => (
                                    <option key={option.id} value={option.id}>
                                        {option.name} · {Number(option.rate)}%
                                    </option>
                                ))}
                            </select>
                        </FormField>
                        <FormField
                            id="tax_inclusive"
                            label="Tax Type"
                            hint="Whether the entered price already includes tax."
                        >
                            <select
                                id="tax_inclusive"
                                name="tax_inclusive"
                                value={taxInclusive ? '1' : '0'}
                                onChange={(event) => {
                                    setTaxInclusive(event.target.value === '1');
                                    markTouched('tax_inclusive');
                                }}
                                className={selectClass}
                            >
                                <option value="1">Inclusive</option>
                                <option value="0">Exclusive</option>
                            </select>
                        </FormField>
                    </div>
                    <FormField
                        id="tax_ids"
                        label="Additional Taxes"
                        error={visibleError(
                            'tax_ids',
                            (errors.tax_ids as string | undefined) ??
                                (errors['tax_ids.0'] as string | undefined),
                        )}
                        hint="All checked taxes are charged on this product."
                    >
                        {taxes.length === 0 ? (
                            <p className="text-sm text-slate-500">
                                No active taxes available.
                            </p>
                        ) : (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {taxes.map((option) => {
                                    const checked = taxIds.includes(option.id);
                                    return (
                                        <label
                                            key={option.id}
                                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-sm transition ${
                                                checked
                                                    ? 'border-[#1e3a5f]/40 bg-[#1e3a5f]/5'
                                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() =>
                                                    toggleTaxId(option.id)
                                                }
                                                className="size-4 shrink-0 accent-[#1e3a5f]"
                                            />
                                            <span className="min-w-0">
                                                <span className="block truncate font-medium text-slate-800">
                                                    {option.name}
                                                </span>
                                                <span className="block truncate font-mono text-xs text-slate-400">
                                                    {option.type ===
                                                    'percentage'
                                                        ? `${Number(option.rate)}%`
                                                        : Number(option.rate)}
                                                </span>
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                        {taxIds.map((id) => (
                            <input
                                key={id}
                                type="hidden"
                                name="tax_ids[]"
                                value={id}
                            />
                        ))}
                    </FormField>
                </FormSection>

                <FormSection
                    title="Pricing"
                    description="Cost, selling, wholesale and discount prices."
                    icon={<Banknote className="size-4" />}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            id="cost_price"
                            label="Price (without Tax)"
                            error={visibleError(
                                'cost_price',
                                errors.cost_price as string | undefined,
                            )}
                            hint="Purchase price per selling unit, before tax."
                        >
                            <Input
                                id="cost_price"
                                name="cost_price"
                                type="number"
                                min="0"
                                step="0.0001"
                                value={costPrice}
                                inputMode="decimal"
                                aria-invalid={
                                    !!visibleError(
                                        'cost_price',
                                        errors.cost_price as string | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setCostPrice(event.target.value)
                                }
                                onBlur={() => markTouched('cost_price')}
                                className="h-9"
                            />
                        </FormField>
                        <FormField
                            id="purchase_price_with_tax"
                            label="Purchase Price (with Tax)"
                            hint="Calculated from price and tax."
                        >
                            <Input
                                id="purchase_price_with_tax"
                                type="text"
                                value={purchasePriceWithTax.toFixed(2)}
                                readOnly
                                className="h-9 bg-slate-50"
                            />
                        </FormField>
                        <FormField
                            id="price"
                            label="Sales Price"
                            error={visibleError(
                                'price',
                                errors.price as string | undefined,
                            )}
                            hint="Retail price per selling unit."
                        >
                            <Input
                                id="price"
                                name="price"
                                type="number"
                                min="0"
                                step="0.0001"
                                value={price}
                                inputMode="decimal"
                                aria-invalid={
                                    !!visibleError(
                                        'price',
                                        errors.price as string | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setPrice(event.target.value)
                                }
                                onBlur={() => markTouched('price')}
                                className="h-9"
                            />
                        </FormField>
                        <FormField
                            id="profit_margin"
                            label="Profit Margin (%)"
                            hint="Calculated from purchase and sales price."
                        >
                            <Input
                                id="profit_margin"
                                type="text"
                                value={
                                    profitMarginPercent === null
                                        ? ''
                                        : profitMarginPercent.toFixed(2)
                                }
                                readOnly
                                className="h-9 bg-slate-50"
                            />
                        </FormField>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <FormField
                            id="wholesale_price"
                            label="Wholesale Price"
                            error={visibleError(
                                'wholesale_price',
                                errors.wholesale_price as string | undefined,
                            )}
                            hint="Must not exceed the selling price."
                        >
                            <Input
                                id="wholesale_price"
                                name="wholesale_price"
                                type="number"
                                min="0"
                                step="0.0001"
                                value={wholesalePrice}
                                inputMode="decimal"
                                aria-invalid={
                                    !!visibleError(
                                        'wholesale_price',
                                        errors.wholesale_price as
                                            | string
                                            | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setWholesalePrice(event.target.value)
                                }
                                onBlur={() => markTouched('wholesale_price')}
                                className="h-9"
                            />
                        </FormField>
                        <FormField
                            id="discount_type"
                            label="Discount Type"
                            hint="Discount as a fixed amount or a percentage of the selling price."
                        >
                            <select
                                id="discount_type"
                                name="discount_type"
                                value={discountType}
                                onChange={(event) => {
                                    setDiscountType(
                                        event.target.value === 'percentage'
                                            ? 'percentage'
                                            : 'fixed',
                                    );
                                    markTouched('discount_price');
                                }}
                                className={selectClass}
                            >
                                <option value="fixed">Fixed amount</option>
                                <option value="percentage">
                                    Percentage (%)
                                </option>
                            </select>
                        </FormField>
                        <FormField
                            id="discount_value"
                            label="Discount"
                            error={visibleError(
                                'discount_price',
                                errors.discount_price as string | undefined,
                            )}
                            hint={
                                discountPrice !== ''
                                    ? `Discounted price: ${discountPrice}`
                                    : 'Enter the discount amount or percentage.'
                            }
                        >
                            <Input
                                id="discount_value"
                                type="number"
                                min="0"
                                step="0.0001"
                                inputMode="decimal"
                                value={discountValue}
                                aria-invalid={
                                    !!visibleError(
                                        'discount_price',
                                        errors.discount_price as
                                            | string
                                            | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setDiscountValue(event.target.value)
                                }
                                onBlur={() => markTouched('discount_price')}
                                className="h-9"
                            />
                            <input
                                type="hidden"
                                name="discount_price"
                                value={discountPrice}
                            />
                        </FormField>
                        <FormField
                            id="mrp"
                            label="MRP"
                            hint="Maximum retail price printed on the product."
                            error={visibleError(
                                'mrp',
                                errors.mrp as string | undefined,
                            )}
                        >
                            <Input
                                id="mrp"
                                name="mrp"
                                type="number"
                                min="0"
                                step="0.0001"
                                inputMode="decimal"
                                value={mrp}
                                onChange={(event) => setMrp(event.target.value)}
                                className="h-9"
                            />
                        </FormField>
                        <FormField
                            id="max_discount_percent"
                            label="Max Discount %"
                            error={visibleError(
                                'max_discount_percent',
                                errors.max_discount_percent as
                                    | string
                                    | undefined,
                            )}
                            hint="POS cap, 0–100."
                        >
                            <Input
                                id="max_discount_percent"
                                name="max_discount_percent"
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                value={maxDiscountPercent}
                                inputMode="decimal"
                                aria-invalid={
                                    !!visibleError(
                                        'max_discount_percent',
                                        errors.max_discount_percent as
                                            | string
                                            | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setMaxDiscountPercent(event.target.value)
                                }
                                onBlur={() =>
                                    markTouched('max_discount_percent')
                                }
                                className="h-9"
                            />
                        </FormField>
                    </div>
                </FormSection>

                {!isEdit && (
                    <FormSection
                        title="Opening Stock"
                        description="Stock received into a warehouse when the product is first saved."
                        icon={<Boxes className="size-4" />}
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField
                                id="warehouse_id"
                                label="Warehouse"
                                error={visibleError(
                                    'warehouse_id',
                                    errors.warehouse_id as string | undefined,
                                )}
                                hint="Where the opening stock is received."
                            >
                                <select
                                    id="warehouse_id"
                                    name="warehouse_id"
                                    value={warehouseId}
                                    onChange={(event) =>
                                        setWarehouseId(event.target.value)
                                    }
                                    className={selectClass}
                                >
                                    <option value="">No warehouse</option>
                                    {scopedWarehouses.map((warehouse) => (
                                        <option
                                            key={warehouse.id}
                                            value={warehouse.id}
                                        >
                                            {warehouse.name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>
                            <FormField
                                id="opening_stock"
                                label="Opening Stock"
                                error={visibleError(
                                    'opening_stock',
                                    errors.opening_stock as string | undefined,
                                )}
                                hint="Quantity in the selling unit. Leave empty for none."
                            >
                                <Input
                                    id="opening_stock"
                                    name="opening_stock"
                                    type="number"
                                    min="0"
                                    step="0.001"
                                    inputMode="decimal"
                                    value={openingStock}
                                    onChange={(event) =>
                                        setOpeningStock(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </FormField>
                        </div>
                    </FormSection>
                )}
                <FormSection
                    title="Inventory & Tracking"
                    description="Alert quantity and minimum selling quantity."
                    icon={<Boxes className="size-4" />}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            id="reorder_level"
                            label="Alert Quantity"
                            error={visibleError(
                                'reorder_level',
                                errors.reorder_level as string | undefined,
                            )}
                        >
                            <Input
                                id="reorder_level"
                                name="reorder_level"
                                type="number"
                                min="0"
                                step="0.001"
                                value={reorderLevel}
                                inputMode="decimal"
                                aria-invalid={
                                    !!visibleError(
                                        'reorder_level',
                                        errors.reorder_level as
                                            | string
                                            | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setReorderLevel(event.target.value)
                                }
                                onBlur={() => markTouched('reorder_level')}
                                className="h-9"
                            />
                        </FormField>
                        <FormField
                            id="min_selling_quantity"
                            label="Min Selling Qty"
                            error={visibleError(
                                'min_selling_quantity',
                                errors.min_selling_quantity as
                                    | string
                                    | undefined,
                            )}
                        >
                            <Input
                                id="min_selling_quantity"
                                name="min_selling_quantity"
                                type="number"
                                min="0"
                                step="0.001"
                                value={minSellingQty}
                                inputMode="decimal"
                                aria-invalid={
                                    !!visibleError(
                                        'min_selling_quantity',
                                        errors.min_selling_quantity as
                                            | string
                                            | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setMinSellingQty(event.target.value)
                                }
                                onBlur={() =>
                                    markTouched('min_selling_quantity')
                                }
                                className="h-9"
                            />
                        </FormField>
                    </div>
                </FormSection>

                <FormSection
                    title="Barcode"
                    description="Barcode format and shelf label printing."
                    icon={<Barcode className="size-4" />}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            id="barcode_format"
                            label="Barcode Format"
                            error={visibleError(
                                'barcode_format',
                                errors.barcode_format as string | undefined,
                            )}
                            hint="e.g. EAN13, CODE128."
                        >
                            <Input
                                id="barcode_format"
                                name="barcode_format"
                                value={barcodeFormat}
                                maxLength={20}
                                placeholder="e.g. EAN13"
                                autoComplete="off"
                                aria-invalid={
                                    !!visibleError(
                                        'barcode_format',
                                        errors.barcode_format as
                                            | string
                                            | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    setBarcodeFormat(event.target.value)
                                }
                                onBlur={() => markTouched('barcode_format')}
                                className="h-9"
                            />
                        </FormField>
                        <div>
                            <ToggleSwitch
                                id="print_barcode_on_label"
                                label="Print Barcode on Label"
                                description="Include the barcode when printing shelf labels."
                                checked={printLabel}
                                onChange={(next) => {
                                    setPrintLabel(next);
                                    markTouched('print_barcode_on_label');
                                }}
                            />
                            <input
                                type="hidden"
                                name="print_barcode_on_label"
                                value={printLabel ? '1' : '0'}
                            />
                        </div>
                    </div>
                </FormSection>

                <FormSection
                    title="Media"
                    description="Primary image and gallery shown across the catalog and POS."
                    icon={<ImagePlus className="size-4" />}
                >
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
                        <FormField
                            id="image"
                            label="Primary Image"
                            error={visibleError(
                                'image',
                                errors.image as string | undefined,
                            )}
                        >
                            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                                {imagePreview ? (
                                    <img
                                        src={imagePreview}
                                        alt="Product preview"
                                        className="size-24 shrink-0 rounded-lg border border-slate-200 bg-white object-cover shadow-sm"
                                    />
                                ) : (
                                    <div className="flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white text-slate-400">
                                        <ImagePlus className="size-6" />
                                        <span className="text-[11px] font-medium">
                                            No image
                                        </span>
                                    </div>
                                )}
                                <div className="min-w-0 flex-1 space-y-3">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-slate-800">
                                            {imagePreview
                                                ? (imageFile?.name ??
                                                  'Current image')
                                                : 'No image selected'}
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            JPG, PNG or WebP · max 2 MB
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                imageRef.current?.click()
                                            }
                                        >
                                            <Upload />
                                            {imagePreview
                                                ? 'Replace'
                                                : 'Upload image'}
                                        </Button>
                                        {imagePreview && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={handleImageRemove}
                                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                            >
                                                <Trash2 />
                                                Remove
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <input
                                ref={imageRef}
                                id="image"
                                type="file"
                                name="image"
                                accept="image/jpeg,image/png,image/webp"
                                className="sr-only"
                                aria-invalid={
                                    !!visibleError(
                                        'image',
                                        errors.image as string | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    handleImageSelect(event.target.files?.[0])
                                }
                            />
                            {isEdit && (
                                <input
                                    type="hidden"
                                    name="remove_image"
                                    value={removeImage ? '1' : '0'}
                                />
                            )}
                        </FormField>
                        <FormField
                            id="gallery"
                            label="Gallery"
                            error={visibleError(
                                'gallery',
                                (errors.gallery as string | undefined) ??
                                    (errors['gallery.0'] as string | undefined),
                            )}
                        >
                            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                                <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
                                    {keptGallery.map((path) => (
                                        <div key={path} className="group relative">
                                            <div className="flex aspect-square items-center justify-center rounded-lg border border-slate-200 bg-white px-1 text-center font-mono text-[10px] break-all text-slate-500">
                                                Saved image
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    removeKeptGallery(path)
                                                }
                                                aria-label="Remove gallery image"
                                                className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-slate-900 text-white shadow hover:bg-slate-700"
                                            >
                                                <X className="size-3" />
                                            </button>
                                        </div>
                                    ))}
                                    {newGallery.map((item) => (
                                        <div
                                            key={item.preview}
                                            className="group relative"
                                        >
                                            <img
                                                src={item.preview}
                                                alt="New gallery preview"
                                                className="aspect-square w-full rounded-lg border border-slate-200 bg-white object-cover"
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    removeNewGallery(item.preview)
                                                }
                                                aria-label="Remove gallery image"
                                                className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-slate-900 text-white shadow hover:bg-slate-700"
                                            >
                                                <X className="size-3" />
                                            </button>
                                        </div>
                                    ))}
                                    {keptGallery.length + newGallery.length <
                                        8 && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                galleryRef.current?.click()
                                            }
                                            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white text-slate-400 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                                        >
                                            <Plus className="size-5" />
                                            <span className="text-[11px] font-medium">
                                                Add
                                            </span>
                                        </button>
                                    )}
                                </div>
                                <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
                                    <span>
                                        Up to 8 images · JPG, PNG or WebP ·
                                        max 2 MB each
                                    </span>
                                    <span className="shrink-0 font-medium tabular-nums text-slate-600">
                                        {keptGallery.length + newGallery.length}
                                        /8
                                    </span>
                                </div>
                            </div>
                            <input
                                ref={galleryRef}
                                id="gallery"
                                type="file"
                                name="gallery[]"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                className="sr-only"
                                aria-invalid={
                                    !!visibleError(
                                        'gallery',
                                        errors.gallery as string | undefined,
                                    )
                                }
                                onChange={(event) =>
                                    handleGallerySelect(event.target.files)
                                }
                            />
                            {removedGallery.map((path) => (
                                <input
                                    key={path}
                                    type="hidden"
                                    name="remove_gallery[]"
                                    value={path}
                                />
                            ))}
                        </FormField>
                    </div>
                </FormSection>

                <FormSection
                    title="Product Status"
                    description="Control whether this product can be sold."
                    icon={<Settings2 className="size-4" />}
                >
                    <div>
                        <ToggleSwitch
                            id="is_active"
                            label="Active Product"
                            description="Inactive products stay in history but are hidden from new sales."
                            checked={isActive}
                            onChange={(next) => {
                                setIsActive(next);
                                markTouched('is_active');
                            }}
                        />
                        <input
                            type="hidden"
                            name="is_active"
                            value={isActive ? '1' : '0'}
                        />
                    </div>
                </FormSection>

                {/* Food & Compliance and Seasonal & Visibility are hidden for now.
                            Kept in the DOM so their values still submit with the form. */}
                <div className="hidden">
                    <FormSection
                        title="Food & Compliance"
                        description="Age limits, storage, origin and certifications."
                        icon={<Leaf className="size-4" />}
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField
                                id="min_age_required"
                                label="Minimum Age"
                                error={visibleError(
                                    'min_age_required',
                                    errors.min_age_required as
                                        | string
                                        | undefined,
                                )}
                                hint="Leave empty for no age restriction."
                            >
                                <Input
                                    id="min_age_required"
                                    name="min_age_required"
                                    type="number"
                                    min="0"
                                    max="120"
                                    step="1"
                                    value={minAge}
                                    inputMode="numeric"
                                    aria-invalid={
                                        !!visibleError(
                                            'min_age_required',
                                            errors.min_age_required as
                                                | string
                                                | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        setMinAge(event.target.value)
                                    }
                                    onBlur={() =>
                                        markTouched('min_age_required')
                                    }
                                    className="h-9"
                                />
                            </FormField>
                            <FormField
                                id="restricted_sale_hours"
                                label="Restricted Sale Hours"
                                error={
                                    errors.restricted_sale_hours as
                                        | string
                                        | undefined
                                }
                                hint="e.g. 10:00-22:00."
                            >
                                <Input
                                    id="restricted_sale_hours"
                                    name="restricted_sale_hours"
                                    value={restrictedHours}
                                    maxLength={50}
                                    placeholder="e.g. 10:00-22:00"
                                    autoComplete="off"
                                    onChange={(event) =>
                                        setRestrictedHours(event.target.value)
                                    }
                                    onBlur={() =>
                                        markTouched('restricted_sale_hours')
                                    }
                                    className="h-9"
                                />
                            </FormField>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <FormField
                                id="storage_temp_min"
                                label="Storage Min (°C)"
                                error={
                                    errors.storage_temp_min as
                                        | string
                                        | undefined
                                }
                            >
                                <Input
                                    id="storage_temp_min"
                                    name="storage_temp_min"
                                    type="number"
                                    step="0.1"
                                    value={tempMin}
                                    inputMode="decimal"
                                    onChange={(event) =>
                                        setTempMin(event.target.value)
                                    }
                                    onBlur={() =>
                                        markTouched('storage_temp_min')
                                    }
                                    className="h-9"
                                />
                            </FormField>
                            <FormField
                                id="storage_temp_max"
                                label="Storage Max (°C)"
                                error={
                                    errors.storage_temp_max as
                                        | string
                                        | undefined
                                }
                            >
                                <Input
                                    id="storage_temp_max"
                                    name="storage_temp_max"
                                    type="number"
                                    step="0.1"
                                    value={tempMax}
                                    inputMode="decimal"
                                    onChange={(event) =>
                                        setTempMax(event.target.value)
                                    }
                                    onBlur={() =>
                                        markTouched('storage_temp_max')
                                    }
                                    className="h-9"
                                />
                            </FormField>
                            <FormField
                                id="origin_country"
                                label="Origin Country"
                                error={
                                    errors.origin_country as string | undefined
                                }
                            >
                                <Input
                                    id="origin_country"
                                    name="origin_country"
                                    value={originCountry}
                                    maxLength={100}
                                    placeholder="e.g. Bangladesh"
                                    autoComplete="country-name"
                                    onChange={(event) =>
                                        setOriginCountry(event.target.value)
                                    }
                                    onBlur={() => markTouched('origin_country')}
                                    className="h-9"
                                />
                            </FormField>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <ToggleSwitch
                                    id="organic_certified"
                                    label="Organic Certified"
                                    description="Certified organic product."
                                    checked={organic}
                                    onChange={(next) => {
                                        setOrganic(next);
                                        markTouched('organic_certified');
                                    }}
                                />
                                <input
                                    type="hidden"
                                    name="organic_certified"
                                    value={organic ? '1' : '0'}
                                />
                            </div>
                            <div>
                                <ToggleSwitch
                                    id="halal_certified"
                                    label="Halal Certified"
                                    description="Certified halal product."
                                    checked={halal}
                                    onChange={(next) => {
                                        setHalal(next);
                                        markTouched('halal_certified');
                                    }}
                                />
                                <input
                                    type="hidden"
                                    name="halal_certified"
                                    value={halal ? '1' : '0'}
                                />
                            </div>
                        </div>
                        <FormField
                            id="contains_allergens"
                            label="Allergens"
                            error={
                                errors.contains_allergens as string | undefined
                            }
                            hint="Comma separated, e.g. milk, gluten, nuts."
                        >
                            <Input
                                id="contains_allergens"
                                value={allergens}
                                maxLength={1000}
                                placeholder="e.g. milk, gluten"
                                autoComplete="off"
                                onChange={(event) =>
                                    setAllergens(event.target.value)
                                }
                                onBlur={() => markTouched('contains_allergens')}
                                className="h-9"
                            />
                            {allergenList.map((item) => (
                                <input
                                    key={item}
                                    type="hidden"
                                    name="contains_allergens[]"
                                    value={item}
                                />
                            ))}
                        </FormField>
                        <FormField
                            id="nutrition_info"
                            label="Nutrition Info"
                            error={errors.nutrition_info as string | undefined}
                            hint="Optional per-serving facts. Empty rows are ignored."
                        >
                            <div className="grid gap-2">
                                {nutrition.map((row, index) => (
                                    <div
                                        key={index}
                                        className="flex items-center gap-2"
                                    >
                                        <Input
                                            value={row.key}
                                            maxLength={100}
                                            placeholder="e.g. Energy"
                                            aria-label={`Nutrition label ${index + 1}`}
                                            autoComplete="off"
                                            onChange={(event) =>
                                                setNutrition((previous) =>
                                                    previous.map(
                                                        (item, position) =>
                                                            position === index
                                                                ? {
                                                                      ...item,
                                                                      key: event
                                                                          .target
                                                                          .value,
                                                                  }
                                                                : item,
                                                    ),
                                                )
                                            }
                                            className="h-9"
                                        />
                                        <Input
                                            value={row.value}
                                            maxLength={100}
                                            placeholder="e.g. 350 kcal"
                                            aria-label={`Nutrition value ${index + 1}`}
                                            autoComplete="off"
                                            onChange={(event) =>
                                                setNutrition((previous) =>
                                                    previous.map(
                                                        (item, position) =>
                                                            position === index
                                                                ? {
                                                                      ...item,
                                                                      value: event
                                                                          .target
                                                                          .value,
                                                                  }
                                                                : item,
                                                    ),
                                                )
                                            }
                                            className="h-9"
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Remove nutrition row"
                                            disabled={nutrition.length <= 1}
                                            onClick={() =>
                                                setNutrition((previous) =>
                                                    previous.filter(
                                                        (_, position) =>
                                                            position !== index,
                                                    ),
                                                )
                                            }
                                        >
                                            <X className="size-4" />
                                        </Button>
                                        {row.key.trim() !== '' &&
                                            row.value.trim() !== '' && (
                                                <input
                                                    type="hidden"
                                                    name={`nutrition_info[${row.key.trim()}]`}
                                                    value={row.value.trim()}
                                                />
                                            )}
                                    </div>
                                ))}
                                <div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            setNutrition((previous) => [
                                                ...previous,
                                                { key: '', value: '' },
                                            ])
                                        }
                                    >
                                        Add Row
                                    </Button>
                                </div>
                            </div>
                        </FormField>
                    </FormSection>

                    <FormSection
                        title="Seasonal & Visibility"
                        description="Season window, featuring and availability."
                        icon={<Settings2 className="size-4" />}
                    >
                        <div>
                            <ToggleSwitch
                                id="seasonal"
                                label="Seasonal Product"
                                description="Only sold during the season window below."
                                checked={seasonal}
                                onChange={(next) => {
                                    setSeasonal(next);
                                    markTouched('seasonal');
                                }}
                            />
                            <input
                                type="hidden"
                                name="seasonal"
                                value={seasonal ? '1' : '0'}
                            />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField
                                id="season_start"
                                label="Season Start"
                                error={
                                    errors.season_start as string | undefined
                                }
                            >
                                <DatePicker
                                    id="season_start"
                                    name="season_start"
                                    value={seasonStart}
                                    disabled={!seasonal}
                                    onChange={setSeasonStart}
                                    onBlur={() => markTouched('season_start')}
                                />
                            </FormField>
                            <FormField
                                id="season_end"
                                label="Season End"
                                error={errors.season_end as string | undefined}
                            >
                                <DatePicker
                                    id="season_end"
                                    name="season_end"
                                    value={seasonEnd}
                                    disabled={!seasonal}
                                    onChange={setSeasonEnd}
                                    onBlur={() => markTouched('season_end')}
                                />
                            </FormField>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <ToggleSwitch
                                    id="featured"
                                    label="Featured Product"
                                    description="Highlight across the catalog and POS."
                                    checked={featured}
                                    onChange={(next) => {
                                        setFeatured(next);
                                        markTouched('featured');
                                    }}
                                />
                                <input
                                    type="hidden"
                                    name="featured"
                                    value={featured ? '1' : '0'}
                                />
                            </div>
                        </div>
                    </FormSection>
                </div>
            </div>

            <div className="mt-4 flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500">
                    Required fields are marked with{' '}
                    <span className="text-red-500" aria-hidden="true">
                        *
                    </span>
                </p>
                <div className="flex gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        className="h-9"
                        onClick={handleCancel}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        disabled={processing}
                        onClick={handleSubmitClick}
                        className="h-9 min-w-36 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        {processing && (
                            <LoaderCircle className="size-4 animate-spin" />
                        )}
                        {processing
                            ? isEdit
                                ? 'Saving Changes...'
                                : 'Creating Product...'
                            : isEdit
                              ? 'Save Changes'
                              : 'Create Product'}
                    </Button>
                </div>
            </div>
        </>
    );

    if (modal) {
        return (
            <form onSubmit={handleModalSubmit} noValidate className="p-6">
                {renderForm({
                    processing: modalProcessing,
                    errors: modalErrors,
                    wasSuccessful: false,
                })}
            </form>
        );
    }

    return (
        <Form
            action={action}
            method={isEdit ? 'patch' : 'post'}
            options={{ preserveScroll: true }}
        >
            {renderForm}
        </Form>
    );
}
