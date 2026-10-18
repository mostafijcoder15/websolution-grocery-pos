import { Form, Link, router } from '@inertiajs/react';
import {
    Apple,
    ArrowLeft,
    Banana,
    Beef,
    Beer,
    Cake,
    CakeSlice,
    Candy,
    Carrot,
    Cherry,
    Citrus,
    Coffee,
    Cookie,
    Croissant,
    CupSoda,
    Dessert,
    Donut,
    Drumstick,
    Egg,
    Fish,
    Folder,
    Grape,
    Ham,
    IceCreamCone,
    ImagePlus,
    LoaderCircle,
    Milk,
    Nut,
    Pizza,
    Popcorn,
    Salad,
    Sandwich,
    Settings2,
    ShoppingBasket,
    Soup,
    Tags,
    TriangleAlert,
    Vegan,
    Wheat,
    Wine,
    X,
    type LucideIcon,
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
    SearchableCombobox,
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
import { cn } from '@/lib/utils';
import type {
    Category,
    CategoryCompany,
    CategoryParentOption,
    CategoryTaxOption,
} from '@/types/category';

const ICON_OPTIONS: { value: string; label: string; icon: LucideIcon }[] = [
    { value: 'shopping-basket', label: 'Basket', icon: ShoppingBasket },
    { value: 'wheat', label: 'Grains', icon: Wheat },
    { value: 'milk', label: 'Dairy', icon: Milk },
    { value: 'coffee', label: 'Coffee & Tea', icon: Coffee },
    { value: 'cookie', label: 'Bakery', icon: Cookie },
    { value: 'croissant', label: 'Pastry', icon: Croissant },
    { value: 'cake', label: 'Cake', icon: Cake },
    { value: 'cake-slice', label: 'Desserts', icon: CakeSlice },
    { value: 'dessert', label: 'Sweets', icon: Dessert },
    { value: 'donut', label: 'Snacks', icon: Donut },
    { value: 'candy', label: 'Candy', icon: Candy },
    { value: 'popcorn', label: 'Munchies', icon: Popcorn },
    { value: 'apple', label: 'Fruits', icon: Apple },
    { value: 'banana', label: 'Fresh Fruit', icon: Banana },
    { value: 'cherry', label: 'Berries', icon: Cherry },
    { value: 'citrus', label: 'Citrus', icon: Citrus },
    { value: 'grape', label: 'Grapes', icon: Grape },
    { value: 'carrot', label: 'Vegetables', icon: Carrot },
    { value: 'salad', label: 'Greens', icon: Salad },
    { value: 'vegan', label: 'Organic', icon: Vegan },
    { value: 'beef', label: 'Meat', icon: Beef },
    { value: 'drumstick', label: 'Poultry', icon: Drumstick },
    { value: 'ham', label: 'Deli', icon: Ham },
    { value: 'fish', label: 'Seafood', icon: Fish },
    { value: 'egg', label: 'Eggs', icon: Egg },
    { value: 'nut', label: 'Nuts & Dry Food', icon: Nut },
    { value: 'sandwich', label: 'Fast Food', icon: Sandwich },
    { value: 'pizza', label: 'Frozen Food', icon: Pizza },
    { value: 'soup', label: 'Soups', icon: Soup },
    { value: 'ice-cream-cone', label: 'Frozen Desserts', icon: IceCreamCone },
    { value: 'cup-soda', label: 'Beverages', icon: CupSoda },
    { value: 'beer', label: 'Drinks', icon: Beer },
    { value: 'wine', label: 'Bottled', icon: Wine },
];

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
        return 'Category name is required.';
    }
    if (name.length < 2) {
        return 'Category name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Category name must not exceed 255 characters.';
    }
    return undefined;
}

function validateSlug(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (value.length > 255) {
        return 'Slug must not exceed 255 characters.';
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
        return 'Slug may only contain lowercase letters, numbers and hyphens.';
    }
    return undefined;
}

function validateSortOrder(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    const amount = Number(value);
    if (!Number.isInteger(amount)) {
        return 'Sort order must be a whole number.';
    }
    if (amount < 0 || amount > 999999) {
        return 'Sort order must be between 0 and 999999.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'slug',
    'parent_id',
    'image',
    'icon',
    'sort_order',
    'tax_profile',
    'require_expiry_entry',
    'require_batch_entry',
    'is_active',
];

export function CategoryForm({
    category,
    parentOptions,
    taxOptions,
    companies,
    companyName,
}: {
    category?: Category;
    parentOptions: CategoryParentOption[];
    taxOptions: CategoryTaxOption[];
    companies: CategoryCompany[];
    companyName: string | null;
}) {
    const isEdit = category !== undefined;
    const action = isEdit ? `/categories/${category.id}` : '/categories';

    const [name, setName] = useState(category?.name ?? '');
    const [slug, setSlug] = useState(category?.slug ?? '');
    const [slugTouched, setSlugTouched] = useState(isEdit);
    const [parentId, setParentId] = useState(
        category?.parent_id ? String(category.parent_id) : '',
    );
    const [icon, setIcon] = useState(category?.icon ?? '');
    const [sortOrder, setSortOrder] = useState(
        category?.sort_order !== null && category?.sort_order !== undefined
            ? String(category.sort_order)
            : '0',
    );
    const [taxProfile, setTaxProfile] = useState(category?.tax_profile ?? '');
    const [requireExpiry, setRequireExpiry] = useState(
        category?.require_expiry_entry ?? false,
    );
    const [requireBatch, setRequireBatch] = useState(
        category?.require_batch_entry ?? false,
    );
    const [isActive, setIsActive] = useState(category?.is_active ?? true);

    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(
        category?.image_url ?? null,
    );
    const [removeImage, setRemoveImage] = useState(false);
    const [imageError, setImageError] = useState<string | undefined>();
    const fileRef = useRef<HTMLInputElement>(null);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);
    const imageObjectUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: category?.name ?? '',
            slug: category?.slug ?? '',
            parentId: category?.parent_id ? String(category.parent_id) : '',
            icon: category?.icon ?? '',
            sortOrder:
                category?.sort_order !== null &&
                category?.sort_order !== undefined
                    ? String(category.sort_order)
                    : '0',
            taxProfile: category?.tax_profile ?? '',
            requireExpiry: category?.require_expiry_entry ?? false,
            requireBatch: category?.require_batch_entry ?? false,
            isActive: category?.is_active ?? true,
            hasImage: Boolean(category?.image_url),
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                slug,
                parentId,
                icon,
                sortOrder,
                taxProfile,
                requireExpiry,
                requireBatch,
                isActive,
                hasImage:
                    imageFile !== null ||
                    (imagePreview !== null && !removeImage),
                removeImage,
            }),
        [
            name,
            slug,
            parentId,
            icon,
            sortOrder,
            taxProfile,
            requireExpiry,
            requireBatch,
            isActive,
            imageFile,
            imagePreview,
            removeImage,
        ],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const nameError = validateName(name);
        if (nameError) {
            result.name = nameError;
        }
        const slugError = validateSlug(slug);
        if (slugError) {
            result.slug = slugError;
        }
        const sortError = validateSortOrder(sortOrder);
        if (sortError) {
            result.sort_order = sortError;
        }
        if (imageError) {
            result.image = imageError;
        }
        return result;
    }, [name, slug, sortOrder, imageError]);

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
        };
    }, []);

    const handleNameChange = (value: string): void => {
        setName(value);
        if (!slugTouched) {
            setSlug(slugify(value));
        }
    };

    const handleImageSelect = (file: File | undefined): void => {
        setImageError(undefined);
        if (!file) {
            return;
        }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setImageError('Category image must be a JPG, PNG or WebP file.');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            setImageError('Category image must not exceed 2 MB.');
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
        setRemoveImage(isEdit && Boolean(category?.image));
        setImageError(undefined);
        if (fileRef.current) {
            fileRef.current.value = '';
        }
    };

    const parentSelectOptions = useMemo(
        () =>
            parentOptions.map((option) => ({
                value: String(option.id),
                label: `${'\u00A0\u00A0'.repeat(Math.min(option.level ?? 0, 6))}${option.name}`,
                sublabel: option.path,
            })),
        [parentOptions],
    );

    const selectedParentPath = useMemo(
        () =>
            parentOptions.find((option) => String(option.id) === parentId)
                ?.path ?? null,
        [parentOptions, parentId],
    );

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
        if (!isDirty) {
            router.visit('/categories');
            return;
        }
        pendingUrlRef.current = '/categories';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/categories');
    };

    const IconPreview = useMemo(() => {
        const found = ICON_OPTIONS.find((option) => option.value === icon);
        return found?.icon ?? Folder;
    }, [icon]);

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
                                Products · Categories
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Category' : 'Add Category'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update category details, hierarchy and inventory rules.'
                                    : 'Create a new product category for your grocery catalog.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/categories">
                                <ArrowLeft className="size-4" />
                                Back to Categories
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
                            description="Name, hierarchy position and display order."
                            icon={<Folder className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Category Name"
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
                                        placeholder="e.g. Rice & Grains"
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
                                        placeholder="e.g. rice-grains"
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
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="parent_id"
                                    label="Parent Category"
                                    error={visibleError(
                                        'parent_id',
                                        errors.parent_id as string | undefined,
                                    )}
                                    hint={
                                        selectedParentPath
                                            ? `Path: ${selectedParentPath}`
                                            : 'Leave empty to create a root category.'
                                    }
                                >
                                    <SearchableCombobox
                                        id="parent_id"
                                        name="parent_id"
                                        value={parentId}
                                        onChange={(next) => {
                                            setParentId(next);
                                            markTouched('parent_id');
                                        }}
                                        options={parentSelectOptions}
                                        placeholder="No parent (root category)"
                                        searchPlaceholder="Search categories..."
                                        emptyText="No categories available."
                                        clearLabel="No parent (root category)"
                                        ariaInvalid={
                                            !!visibleError(
                                                'parent_id',
                                                errors.parent_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="sort_order"
                                    label="Sort Order"
                                    error={visibleError(
                                        'sort_order',
                                        errors.sort_order as string | undefined,
                                    )}
                                    hint="Lower values appear first."
                                >
                                    <Input
                                        id="sort_order"
                                        name="sort_order"
                                        type="number"
                                        min="0"
                                        max="999999"
                                        step="1"
                                        value={sortOrder}
                                        inputMode="numeric"
                                        aria-invalid={
                                            !!visibleError(
                                                'sort_order',
                                                errors.sort_order as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setSortOrder(event.target.value)
                                        }
                                        onBlur={() => markTouched('sort_order')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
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
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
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
                                <p className="text-xs text-slate-500">
                                    This category will belong to{' '}
                                    <span className="font-semibold text-slate-700">
                                        {companyName}
                                    </span>
                                    .
                                </p>
                            )}
                        </FormSection>

                        <FormSection
                            title="Appearance"
                            description="Image and icon shown across the catalog and POS."
                            icon={<ImagePlus className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="image"
                                    label="Category Image"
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
                                                    alt="Category preview"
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
                                                    fileRef.current?.click()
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
                                                    fileRef.current?.click()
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
                                        ref={fileRef}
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
                                    id="icon"
                                    label="Category Icon"
                                    error={visibleError(
                                        'icon',
                                        errors.icon as string | undefined,
                                    )}
                                    hint="Used where no image is available."
                                >
                                    <IconPicker
                                        value={icon}
                                        onChange={(next) => {
                                            setIcon(next);
                                            markTouched('icon');
                                        }}
                                        preview={IconPreview}
                                        ariaInvalid={
                                            !!visibleError(
                                                'icon',
                                                errors.icon as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                    <input
                                        type="hidden"
                                        name="icon"
                                        value={icon}
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Tax & Inventory Rules"
                            description="How products in this category behave in purchase, stock and sales flows."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="tax_profile"
                                    label="Tax Profile"
                                    error={visibleError(
                                        'tax_profile',
                                        errors.tax_profile as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Consumed by the future Product and Sales modules."
                                >
                                    <select
                                        id="tax_profile"
                                        name="tax_profile"
                                        value={taxProfile}
                                        onChange={(event) => {
                                            setTaxProfile(event.target.value);
                                            markTouched('tax_profile');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'tax_profile',
                                                errors.tax_profile as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        <option value="">No tax profile</option>
                                        {taxOptions.map((tax) => (
                                            <option
                                                key={tax.code}
                                                value={tax.code}
                                            >
                                                {tax.code} · {tax.name} (
                                                {tax.rate}%)
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <div>
                                    <ToggleSwitch
                                        id="is_active"
                                        label="Active Category"
                                        description="Inactive categories stay in history but are hidden from new product assignments."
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
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <ToggleSwitch
                                        id="require_expiry_entry"
                                        label="Require Expiry Entry"
                                        description="Products in this category must record expiry dates during stock entry."
                                        checked={requireExpiry}
                                        onChange={(next) => {
                                            setRequireExpiry(next);
                                            markTouched('require_expiry_entry');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="require_expiry_entry"
                                        value={requireExpiry ? '1' : '0'}
                                    />
                                </div>
                                <div>
                                    <ToggleSwitch
                                        id="require_batch_entry"
                                        label="Require Batch Entry"
                                        description="Products in this category must record batch numbers during stock entry."
                                        checked={requireBatch}
                                        onChange={(next) => {
                                            setRequireBatch(next);
                                            markTouched('require_batch_entry');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="require_batch_entry"
                                        value={requireBatch ? '1' : '0'}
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
                                        : 'Creating Category...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Category'}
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

function IconPicker({
    value,
    onChange,
    preview: Preview,
    ariaInvalid,
}: {
    value: string;
    onChange: (next: string) => void;
    preview: LucideIcon;
    ariaInvalid?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');

    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (needle === '') {
            return ICON_OPTIONS;
        }
        return ICON_OPTIONS.filter(
            (option) =>
                option.label.toLowerCase().includes(needle) ||
                option.value.includes(needle),
        );
    }, [query]);

    const selected = ICON_OPTIONS.find((option) => option.value === value);

    return (
        <div className="relative">
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    id="icon"
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    aria-invalid={ariaInvalid}
                    onClick={() => setOpen((isOpen) => !isOpen)}
                    className={cn(
                        'focus-visible:ring-ring flex h-9 flex-1 items-center justify-between gap-2 rounded-md border bg-white px-3 text-sm shadow-xs transition outline-none focus-visible:ring-2',
                        ariaInvalid ? 'border-red-400' : 'border-input',
                    )}
                >
                    <span className="flex min-w-0 items-center gap-2">
                        <Preview className="size-4 shrink-0 text-[#1e3a5f]" />
                        <span
                            className={cn(
                                'truncate',
                                !selected && 'text-muted-foreground',
                            )}
                        >
                            {selected
                                ? `${selected.label} · ${selected.value}`
                                : 'Select an icon'}
                        </span>
                    </span>
                </button>
                {value && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Clear icon"
                        onClick={() => onChange('')}
                    >
                        <X className="size-4" />
                    </Button>
                )}
            </div>
            {open && (
                <div
                    role="listbox"
                    aria-label="Category icons"
                    className="absolute z-30 mt-1 w-full rounded-md border border-slate-200 bg-white p-2 shadow-lg"
                >
                    <Input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search icons..."
                        aria-label="Search icons"
                        className="mb-2 h-8"
                    />
                    <div className="grid max-h-52 grid-cols-6 gap-1 overflow-auto">
                        {filtered.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                role="option"
                                aria-selected={option.value === value}
                                title={`${option.label} · ${option.value}`}
                                onClick={() => {
                                    onChange(option.value);
                                    setOpen(false);
                                    setQuery('');
                                }}
                                className={cn(
                                    'flex size-10 items-center justify-center rounded-md border transition hover:bg-slate-100',
                                    option.value === value
                                        ? 'border-[#1e3a5f] bg-[#1e3a5f]/10 text-[#1e3a5f]'
                                        : 'border-transparent text-slate-500',
                                )}
                            >
                                <option.icon className="size-5" />
                            </button>
                        ))}
                    </div>
                    {filtered.length === 0 && (
                        <p className="px-3 py-2 text-sm text-slate-500">
                            No icons match your search.
                        </p>
                    )}
                    <p className="mt-2 flex items-center gap-1 px-1 text-xs text-slate-400">
                        <Tags className="size-3" />
                        Stored as “{value || '—'}”
                    </p>
                </div>
            )}
        </div>
    );
}
