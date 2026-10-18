import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Banknote,
    Boxes,
    Building2,
    ImagePlus,
    Leaf,
    LoaderCircle,
    Package,
    Ruler,
    Settings2,
    TriangleAlert,
    X,
} from 'lucide-react';
import {
    useEffect,
    useMemo,
    useRef,
    useState,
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
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/date-picker';
import type {
    Product,
    ProductCategoryOption,
    ProductCompany,
    ProductOption,
    ProductTaxOption,
    ProductUnitOption,
} from '@/types/product';

const PRICE_RE = /^\d{1,11}(\.\d{1,4})?$/;
const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;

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
    'min_stock',
    'reorder_level',
    'min_selling_quantity',
    'weight',
    'tare_weight',
    'shelf_life_days',
    'barcode_format',
    'image',
    'gallery',
    'min_age_required',
    'company_id',
];

type NutritionRow = { key: string; value: string };

export function ProductForm({
    product,
    categories,
    brands,
    manufacturers,
    units,
    taxes,
    companies,
    companyName,
}: {
    product?: Product;
    categories: ProductCategoryOption[];
    brands: ProductOption[];
    manufacturers: ProductOption[];
    units: ProductUnitOption[];
    taxes: ProductTaxOption[];
    companies: ProductCompany[];
    companyName: string | null;
}) {
    const isEdit = product !== undefined;
    const action = isEdit ? `/products/${product.id}` : '/products';

    const [name, setName] = useState(product?.name ?? '');
    const [code, setCode] = useState(product?.code ?? '');
    const [sku, setSku] = useState(product?.sku ?? '');
    const [slug, setSlug] = useState(product?.slug ?? '');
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
    const [discountPrice, setDiscountPrice] = useState(
        product?.discount_price !== null &&
            product?.discount_price !== undefined
            ? String(product.discount_price)
            : '',
    );
    const [maxDiscountPercent, setMaxDiscountPercent] = useState(
        product?.max_discount_percent !== null &&
            product?.max_discount_percent !== undefined
            ? String(product.max_discount_percent)
            : '',
    );

    const [minStock, setMinStock] = useState(
        product?.min_stock !== null && product?.min_stock !== undefined
            ? String(product.min_stock)
            : '0',
    );
    const [reorderLevel, setReorderLevel] = useState(
        product?.reorder_level !== null && product?.reorder_level !== undefined
            ? String(product.reorder_level)
            : '0',
    );
    const [minSellingQty, setMinSellingQty] = useState(
        product?.min_selling_quantity !== null &&
            product?.min_selling_quantity !== undefined
            ? String(product.min_selling_quantity)
            : '1',
    );
    const [weight, setWeight] = useState(
        product?.weight !== null && product?.weight !== undefined
            ? String(product.weight)
            : '',
    );
    const [trackBatch, setTrackBatch] = useState(product?.track_batch ?? false);
    const [hasExpiry, setHasExpiry] = useState(product?.has_expiry ?? false);
    const [trackingPrefilled, setTrackingPrefilled] = useState(false);
    const [shelfLife, setShelfLife] = useState(
        product?.shelf_life_days !== null &&
            product?.shelf_life_days !== undefined
            ? String(product.shelf_life_days)
            : '',
    );
    const [isWeighable, setIsWeighable] = useState(
        product?.is_weighable ?? false,
    );
    const [tareWeight, setTareWeight] = useState(
        product?.tare_weight !== null && product?.tare_weight !== undefined
            ? String(product.tare_weight)
            : '0',
    );
    const [isSerialized, setIsSerialized] = useState(
        product?.is_serialized ?? false,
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
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: product?.name ?? '',
            code: product?.code ?? '',
            sku: product?.sku ?? '',
            slug: product?.slug ?? '',
            categoryId: product?.category_id ? String(product.category_id) : '',
            brandId: product?.brand_id ? String(product.brand_id) : '',
            manufacturerId: product?.manufacturer_id
                ? String(product.manufacturer_id)
                : '',
            description: product?.description ?? '',
            unitId: product?.unit_id ? String(product.unit_id) : '',
            purchaseUnitId: product?.purchase_unit_id
                ? String(product.purchase_unit_id)
                : '',
            taxId: product?.tax_id ? String(product.tax_id) : '',
            taxIds: product?.taxes?.map((tax) => tax.id) ?? [],
            taxInclusive: product?.tax_inclusive ?? false,
            costPrice: product?.cost_price ?? '',
            price: product?.price ?? '',
            wholesalePrice: product?.wholesale_price ?? '',
            discountPrice: product?.discount_price ?? '',
            maxDiscountPercent: product?.max_discount_percent ?? '',
            minStock: product?.min_stock ?? '0',
            reorderLevel: product?.reorder_level ?? '0',
            minSellingQty: product?.min_selling_quantity ?? '1',
            weight: product?.weight ?? '',
            trackBatch: product?.track_batch ?? false,
            hasExpiry: product?.has_expiry ?? false,
            shelfLife: product?.shelf_life_days ?? '',
            isWeighable: product?.is_weighable ?? false,
            tareWeight: product?.tare_weight ?? '0',
            isSerialized: product?.is_serialized ?? false,
            barcodeFormat: product?.barcode_format ?? '',
            printLabel: product?.print_barcode_on_label ?? false,
            hasImage: Boolean(product?.image_url),
            gallery: product?.gallery ?? [],
            minAge: product?.min_age_required ?? '',
            restrictedHours: product?.restricted_sale_hours ?? '',
            tempMin: product?.storage_temp_min ?? '',
            tempMax: product?.storage_temp_max ?? '',
            originCountry: product?.origin_country ?? '',
            organic: product?.organic_certified ?? false,
            halal: product?.halal_certified ?? false,
            allergens: product?.contains_allergens?.join(', ') ?? '',
            nutrition: product?.nutrition_info ?? {},
            seasonal: product?.seasonal ?? false,
            seasonStart: product?.season_start ?? '',
            seasonEnd: product?.season_end ?? '',
            featured: product?.featured ?? false,
            isActive: product?.is_active ?? true,
        }),
    );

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

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                code,
                sku,
                slug,
                categoryId,
                brandId,
                manufacturerId,
                description,
                unitId,
                purchaseUnitId,
                taxId,
                taxIds,
                taxInclusive,
                costPrice,
                price,
                wholesalePrice,
                discountPrice,
                maxDiscountPercent,
                minStock,
                reorderLevel,
                minSellingQty,
                weight,
                trackBatch,
                hasExpiry,
                shelfLife,
                isWeighable,
                tareWeight,
                isSerialized,
                barcodeFormat,
                printLabel,
                hasImage:
                    imageFile !== null ||
                    (imagePreview !== null && !removeImage),
                removeImage,
                gallery: [
                    ...keptGallery,
                    ...newGallery.map((item) => item.file.name),
                ],
                removedGallery,
                minAge,
                restrictedHours,
                tempMin,
                tempMax,
                originCountry,
                organic,
                halal,
                allergens,
                nutrition: nutritionPayload,
                seasonal,
                seasonStart,
                seasonEnd,
                featured,
                isActive,
            }),
        [
            name,
            code,
            sku,
            slug,
            categoryId,
            brandId,
            manufacturerId,
            description,
            unitId,
            purchaseUnitId,
            taxId,
            taxIds,
            taxInclusive,
            costPrice,
            price,
            wholesalePrice,
            discountPrice,
            maxDiscountPercent,
            minStock,
            reorderLevel,
            minSellingQty,
            weight,
            trackBatch,
            hasExpiry,
            shelfLife,
            isWeighable,
            tareWeight,
            isSerialized,
            barcodeFormat,
            printLabel,
            imageFile,
            imagePreview,
            removeImage,
            keptGallery,
            newGallery,
            removedGallery,
            minAge,
            restrictedHours,
            tempMin,
            tempMax,
            originCountry,
            organic,
            halal,
            allergens,
            nutritionPayload,
            seasonal,
            seasonStart,
            seasonEnd,
            featured,
            isActive,
        ],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const put = (key: string, error: string | undefined): void => {
            if (error) {
                result[key] = error;
            }
        };
        put('name', validateName(name));
        put('code', validateCode(code));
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
            Number(discountPrice) >= Number(price)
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
        put('min_stock', validateQty(minStock, 'Minimum stock'));
        put('reorder_level', validateQty(reorderLevel, 'Reorder level'));
        put(
            'min_selling_quantity',
            validateQty(minSellingQty, 'Minimum selling quantity'),
        );
        put('weight', validateQty(weight, 'Weight'));
        put('tare_weight', validateQty(tareWeight, 'Tare weight'));
        put('shelf_life_days', validateInt(shelfLife, 'Shelf life', 3650));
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
        minStock,
        reorderLevel,
        minSellingQty,
        weight,
        tareWeight,
        shelfLife,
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
        if (!isDirty || submittedRef.current) {
            return;
        }
        const handler = (event: BeforeUnloadEvent): void => {
            event.preventDefault();
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, [isDirty]);

    useEffect(() => {
        const remove = router.on('before', (event) => {
            const visit = event.detail.visit;
            if (submittedRef.current || bypassLeaveRef.current) {
                return;
            }
            if (!dirtyRef.current) {
                return;
            }
            if (visit.method !== 'get') {
                return;
            }
            pendingUrlRef.current = `${visit.url.pathname}${visit.url.search}`;
            setShowLeaveDialog(true);
            return false;
        });
        return () => {
            remove();
        };
    }, []);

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
        if (!isEdit && !trackingPrefilled && value !== '') {
            const option = categories.find((item) => String(item.id) === value);
            if (option) {
                setTrackBatch(Boolean(option.require_batch_entry));
                setHasExpiry(Boolean(option.require_expiry_entry));
                setTrackingPrefilled(true);
            }
        }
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

    const handleCancel = (): void => {
        const fallback = isEdit ? `/products/${product?.id}` : '/products';
        if (!isDirty) {
            router.visit(fallback);
            return;
        }
        pendingUrlRef.current = fallback;
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/products');
    };

    const selectClass =
        'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

    return (
        <Form
            action={action}
            method={isEdit ? 'patch' : 'post'}
            options={{ preserveScroll: true }}
        >
            {({ processing, errors, wasSuccessful }) => (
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
                                toast.error(
                                    'Please fix the highlighted fields.',
                                );
                                focusFirstError(serverErrors, ERROR_ORDER);
                            }
                        }}
                    />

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
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/products">
                                <ArrowLeft className="size-4" />
                                Back to Products
                            </Link>
                        </Button>
                    </header>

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
                                                errors.name as
                                                    | string
                                                    | undefined,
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
                                    hint="Unique within your company."
                                >
                                    <Input
                                        id="code"
                                        name="code"
                                        value={code}
                                        maxLength={255}
                                        placeholder="e.g. PRD-0001"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'code',
                                                errors.code as
                                                    | string
                                                    | undefined,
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
                                                errors.sku as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setSku(event.target.value)
                                        }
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
                                                errors.slug as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) => {
                                            setSlug(
                                                slugify(event.target.value),
                                            );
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
                                        errors.category_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Batch/expiry defaults come from the category on create."
                                >
                                    <select
                                        id="category_id"
                                        name="category_id"
                                        value={categoryId}
                                        onChange={(event) =>
                                            handleCategoryChange(
                                                event.target.value,
                                            )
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
                                            <option
                                                key={option.id}
                                                value={option.id}
                                            >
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
                                                errors.brand_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClass}
                                    >
                                        <option value="">No brand</option>
                                        {brands.map((option) => (
                                            <option
                                                key={option.id}
                                                value={option.id}
                                            >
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
                                        errors.manufacturer_id as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <select
                                        id="manufacturer_id"
                                        name="manufacturer_id"
                                        value={manufacturerId}
                                        onChange={(event) => {
                                            setManufacturerId(
                                                event.target.value,
                                            );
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
                                        <option value="">
                                            No manufacturer
                                        </option>
                                        {manufacturers.map((option) => (
                                            <option
                                                key={option.id}
                                                value={option.id}
                                            >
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
                                    error={
                                        errors.company_id as string | undefined
                                    }
                                >
                                    <select
                                        id="company_id"
                                        name="company_id"
                                        aria-invalid={!!errors.company_id}
                                        className={selectClass}
                                        defaultValue=""
                                    >
                                        <option value="" disabled>
                                            Select a company
                                        </option>
                                        {companies.map((company) => (
                                            <option
                                                key={company.id}
                                                value={company.id}
                                            >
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
                                                errors.unit_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClass}
                                    >
                                        <option value="" disabled>
                                            Select a unit
                                        </option>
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
                                </FormField>
                                <FormField
                                    id="purchase_unit_id"
                                    label="Purchase Unit"
                                    error={visibleError(
                                        'purchase_unit_id',
                                        errors.purchase_unit_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Unit used when buying from suppliers."
                                >
                                    <select
                                        id="purchase_unit_id"
                                        name="purchase_unit_id"
                                        value={purchaseUnitId}
                                        onChange={(event) => {
                                            setPurchaseUnitId(
                                                event.target.value,
                                            );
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
                                        <option value="">
                                            Same as selling unit
                                        </option>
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
                                                errors.tax_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClass}
                                    >
                                        <option value="">No tax</option>
                                        {taxes.map((option) => (
                                            <option
                                                key={option.id}
                                                value={option.id}
                                            >
                                                {option.name} ·{' '}
                                                {Number(option.rate)}%
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <div>
                                    <ToggleSwitch
                                        id="tax_inclusive"
                                        label="Tax Inclusive Price"
                                        description="Selling price already includes tax."
                                        checked={taxInclusive}
                                        onChange={(next) => {
                                            setTaxInclusive(next);
                                            markTouched('tax_inclusive');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="tax_inclusive"
                                        value={taxInclusive ? '1' : '0'}
                                    />
                                </div>
                            </div>
                            <FormField
                                id="tax_ids"
                                label="Additional Taxes"
                                error={visibleError(
                                    'tax_ids',
                                    (errors.tax_ids as string | undefined) ??
                                        (errors['tax_ids.0'] as
                                            | string
                                            | undefined),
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
                                            const checked = taxIds.includes(
                                                option.id,
                                            );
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
                                                            toggleTaxId(
                                                                option.id,
                                                            )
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
                                                                : Number(
                                                                      option.rate,
                                                                  )}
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
                                    label="Cost Price"
                                    error={visibleError(
                                        'cost_price',
                                        errors.cost_price as string | undefined,
                                    )}
                                    hint="Purchase cost per selling unit."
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
                                                errors.cost_price as
                                                    | string
                                                    | undefined,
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
                                    id="price"
                                    label="Selling Price"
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
                                                errors.price as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setPrice(event.target.value)
                                        }
                                        onBlur={() => markTouched('price')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <FormField
                                    id="wholesale_price"
                                    label="Wholesale Price"
                                    error={visibleError(
                                        'wholesale_price',
                                        errors.wholesale_price as
                                            | string
                                            | undefined,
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
                                            setWholesalePrice(
                                                event.target.value,
                                            )
                                        }
                                        onBlur={() =>
                                            markTouched('wholesale_price')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="discount_price"
                                    label="Discount Price"
                                    error={visibleError(
                                        'discount_price',
                                        errors.discount_price as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Must be below the selling price."
                                >
                                    <Input
                                        id="discount_price"
                                        name="discount_price"
                                        type="number"
                                        min="0"
                                        step="0.0001"
                                        value={discountPrice}
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'discount_price',
                                                errors.discount_price as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setDiscountPrice(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('discount_price')
                                        }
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
                                            setMaxDiscountPercent(
                                                event.target.value,
                                            )
                                        }
                                        onBlur={() =>
                                            markTouched('max_discount_percent')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Inventory & Tracking"
                            description="Stock thresholds, batch, expiry and weighable settings."
                            icon={<Boxes className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-3">
                                <FormField
                                    id="min_stock"
                                    label="Minimum Stock"
                                    error={visibleError(
                                        'min_stock',
                                        errors.min_stock as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="min_stock"
                                        name="min_stock"
                                        type="number"
                                        min="0"
                                        step="0.001"
                                        value={minStock}
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'min_stock',
                                                errors.min_stock as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setMinStock(event.target.value)
                                        }
                                        onBlur={() => markTouched('min_stock')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="reorder_level"
                                    label="Reorder Level"
                                    error={visibleError(
                                        'reorder_level',
                                        errors.reorder_level as
                                            | string
                                            | undefined,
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
                                        onBlur={() =>
                                            markTouched('reorder_level')
                                        }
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
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <ToggleSwitch
                                        id="track_batch"
                                        label="Track Batches"
                                        description="Require batch numbers during stock entry."
                                        checked={trackBatch}
                                        onChange={(next) => {
                                            setTrackBatch(next);
                                            markTouched('track_batch');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="track_batch"
                                        value={trackBatch ? '1' : '0'}
                                    />
                                </div>
                                <div>
                                    <ToggleSwitch
                                        id="has_expiry"
                                        label="Has Expiry"
                                        description="Require expiry dates during stock entry."
                                        checked={hasExpiry}
                                        onChange={(next) => {
                                            setHasExpiry(next);
                                            markTouched('has_expiry');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="has_expiry"
                                        value={hasExpiry ? '1' : '0'}
                                    />
                                </div>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <FormField
                                    id="shelf_life_days"
                                    label="Shelf Life (Days)"
                                    error={visibleError(
                                        'shelf_life_days',
                                        errors.shelf_life_days as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="shelf_life_days"
                                        name="shelf_life_days"
                                        type="number"
                                        min="0"
                                        max="3650"
                                        step="1"
                                        value={shelfLife}
                                        inputMode="numeric"
                                        aria-invalid={
                                            !!visibleError(
                                                'shelf_life_days',
                                                errors.shelf_life_days as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setShelfLife(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('shelf_life_days')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="weight"
                                    label="Weight"
                                    error={visibleError(
                                        'weight',
                                        errors.weight as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="weight"
                                        name="weight"
                                        type="number"
                                        min="0"
                                        step="0.001"
                                        value={weight}
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'weight',
                                                errors.weight as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setWeight(event.target.value)
                                        }
                                        onBlur={() => markTouched('weight')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="barcode_format"
                                    label="Barcode Format"
                                    error={visibleError(
                                        'barcode_format',
                                        errors.barcode_format as
                                            | string
                                            | undefined,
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
                                        onBlur={() =>
                                            markTouched('barcode_format')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <ToggleSwitch
                                        id="is_weighable"
                                        label="Weighable Product"
                                        description="Sold by weight through the scale."
                                        checked={isWeighable}
                                        onChange={(next) => {
                                            setIsWeighable(next);
                                            markTouched('is_weighable');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="is_weighable"
                                        value={isWeighable ? '1' : '0'}
                                    />
                                </div>
                                <FormField
                                    id="tare_weight"
                                    label="Tare Weight"
                                    error={visibleError(
                                        'tare_weight',
                                        errors.tare_weight as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="tare_weight"
                                        name="tare_weight"
                                        type="number"
                                        min="0"
                                        step="0.001"
                                        value={tareWeight}
                                        inputMode="decimal"
                                        disabled={!isWeighable}
                                        aria-invalid={
                                            !!visibleError(
                                                'tare_weight',
                                                errors.tare_weight as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setTareWeight(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('tare_weight')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <ToggleSwitch
                                        id="is_serialized"
                                        label="Serialized Product"
                                        description="Track individual serial numbers."
                                        checked={isSerialized}
                                        onChange={(next) => {
                                            setIsSerialized(next);
                                            markTouched('is_serialized');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="is_serialized"
                                        value={isSerialized ? '1' : '0'}
                                    />
                                </div>
                                <div>
                                    <ToggleSwitch
                                        id="print_barcode_on_label"
                                        label="Print Barcode on Label"
                                        description="Include the barcode when printing shelf labels."
                                        checked={printLabel}
                                        onChange={(next) => {
                                            setPrintLabel(next);
                                            markTouched(
                                                'print_barcode_on_label',
                                            );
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
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="image"
                                    label="Primary Image"
                                    error={visibleError(
                                        'image',
                                        errors.image as string | undefined,
                                    )}
                                    hint="JPG, PNG or WebP · max 2 MB."
                                >
                                    <div className="flex items-start gap-3">
                                        {imagePreview ? (
                                            <div className="relative">
                                                <img
                                                    src={imagePreview}
                                                    alt="Product preview"
                                                    className="size-20 rounded-lg border border-slate-200 object-cover"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleImageRemove}
                                                    aria-label="Remove image"
                                                    className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-slate-900 text-white shadow hover:bg-slate-700"
                                                >
                                                    <X className="size-3.5" />
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    imageRef.current?.click()
                                                }
                                                className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-slate-400 hover:text-slate-500"
                                            >
                                                <ImagePlus className="size-5" />
                                                <span className="text-[11px] font-medium">
                                                    Upload
                                                </span>
                                            </button>
                                        )}
                                        <div className="grid gap-2">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    imageRef.current?.click()
                                                }
                                            >
                                                {imagePreview
                                                    ? 'Replace image'
                                                    : 'Choose image'}
                                            </Button>
                                            {imagePreview && (
                                                <p className="max-w-44 truncate text-xs text-slate-500">
                                                    {imageFile?.name ??
                                                        'Current image'}
                                                </p>
                                            )}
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
                                                errors.image as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            handleImageSelect(
                                                event.target.files?.[0],
                                            )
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
                                        (errors.gallery as
                                            | string
                                            | undefined) ??
                                            (errors['gallery.0'] as
                                                | string
                                                | undefined),
                                    )}
                                    hint="Up to 8 images · JPG, PNG or WebP · max 2 MB each."
                                >
                                    <div className="flex flex-wrap gap-2">
                                        {keptGallery.map((path) => (
                                            <div
                                                key={path}
                                                className="relative"
                                            >
                                                <div className="flex size-16 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-1 text-center font-mono text-[10px] break-all text-slate-500">
                                                    Saved image
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        removeKeptGallery(path)
                                                    }
                                                    aria-label="Remove gallery image"
                                                    className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-slate-900 text-white shadow hover:bg-slate-700"
                                                >
                                                    <X className="size-3" />
                                                </button>
                                            </div>
                                        ))}
                                        {newGallery.map((item) => (
                                            <div
                                                key={item.preview}
                                                className="relative"
                                            >
                                                <img
                                                    src={item.preview}
                                                    alt="New gallery preview"
                                                    className="size-16 rounded-lg border border-slate-200 object-cover"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        removeNewGallery(
                                                            item.preview,
                                                        )
                                                    }
                                                    aria-label="Remove gallery image"
                                                    className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-slate-900 text-white shadow hover:bg-slate-700"
                                                >
                                                    <X className="size-3" />
                                                </button>
                                            </div>
                                        ))}
                                        {keptGallery.length +
                                            newGallery.length <
                                            8 && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    galleryRef.current?.click()
                                                }
                                                className="flex size-16 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-slate-400 hover:text-slate-500"
                                            >
                                                <ImagePlus className="size-5" />
                                                <span className="text-[11px] font-medium">
                                                    Add
                                                </span>
                                            </button>
                                        )}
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
                                                errors.gallery as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            handleGallerySelect(
                                                event.target.files,
                                            )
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
                                            setRestrictedHours(
                                                event.target.value,
                                            )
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
                                        errors.origin_country as
                                            | string
                                            | undefined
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
                                        onBlur={() =>
                                            markTouched('origin_country')
                                        }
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
                                    errors.contains_allergens as
                                        | string
                                        | undefined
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
                                    onBlur={() =>
                                        markTouched('contains_allergens')
                                    }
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
                                error={
                                    errors.nutrition_info as string | undefined
                                }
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
                                                                position ===
                                                                index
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
                                                                position ===
                                                                index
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
                                                                position !==
                                                                index,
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
                                        errors.season_start as
                                            | string
                                            | undefined
                                    }
                                >
                                    <DatePicker
                                        id="season_start"
                                        name="season_start"
                                        value={seasonStart}
                                        disabled={!seasonal}
                                        onChange={setSeasonStart}
                                        onBlur={() =>
                                            markTouched('season_start')
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="season_end"
                                    label="Season End"
                                    error={
                                        errors.season_end as string | undefined
                                    }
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
                            </div>
                        </FormSection>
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
                                className="h-9 min-w-36 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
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

                    <Dialog
                        open={showLeaveDialog}
                        onOpenChange={setShowLeaveDialog}
                    >
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Unsaved changes</DialogTitle>
                                <DialogDescription>
                                    You have unsaved changes. Are you sure you
                                    want to leave?
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setShowLeaveDialog(false)}
                                >
                                    Stay
                                </Button>
                                <Button type="button" onClick={confirmLeave}>
                                    Leave
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </>
            )}
        </Form>
    );
}
