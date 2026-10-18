import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    LoaderCircle,
    Settings2,
    Tags,
    TriangleAlert,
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
import { FormSubmitWatcher, focusFirstError } from '@/components/form-controls';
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
    BranchPriceOption,
    ProductPrice,
    ProductPriceOption,
} from '@/types/product-price';

function validatePrice(value: string): string | undefined {
    if (value.trim() === '') {
        return 'Price is required.';
    }
    if (!/^\d{1,11}(\.\d{1,4})?$/.test(value.trim())) {
        return 'Enter a valid price up to 11 digits with max 4 decimals.';
    }
    if (Number(value) < 0) {
        return 'Price must be 0 or greater.';
    }
    return undefined;
}

const todayString = () => new Date().toISOString().slice(0, 10);

const ERROR_ORDER = [
    'product_id',
    'price_type',
    'branch_id',
    'price',
    'effective_from',
    'effective_to',
    'status',
    'change_reason',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export function ProductPriceForm({
    price,
    productOptions,
    branchOptions,
}: {
    price?: ProductPrice;
    productOptions: ProductPriceOption[];
    branchOptions: BranchPriceOption[];
}) {
    const isEdit = price !== undefined;
    const action = isEdit ? `/product-prices/${price.id}` : '/product-prices';

    const [productId, setProductId] = useState(
        price ? String(price.product_id) : '',
    );
    const [priceType, setPriceType] = useState<string>(
        price?.price_type ?? 'retail',
    );
    const [branchId, setBranchId] = useState(
        price?.branch_id ? String(price.branch_id) : '',
    );
    const [amount, setAmount] = useState(
        price?.price !== null && price?.price !== undefined
            ? String(price.price)
            : '',
    );
    const [effectiveFrom, setEffectiveFrom] = useState(
        price?.effective_from ?? todayString(),
    );
    const [effectiveTo, setEffectiveTo] = useState(price?.effective_to ?? '');
    const [status, setStatus] = useState<string>(
        price?.status ?? 'pending_approval',
    );
    const [changeReason, setChangeReason] = useState('');

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            productId: price ? String(price.product_id) : '',
            priceType: price?.price_type ?? 'retail',
            branchId: price?.branch_id ? String(price.branch_id) : '',
            amount:
                price?.price !== null && price?.price !== undefined
                    ? String(price.price)
                    : '',
            effectiveFrom: price?.effective_from ?? todayString(),
            effectiveTo: price?.effective_to ?? '',
            status: price?.status ?? 'pending_approval',
            changeReason: '',
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                productId,
                priceType,
                branchId,
                amount,
                effectiveFrom,
                effectiveTo,
                status,
                changeReason,
            }),
        [
            productId,
            priceType,
            branchId,
            amount,
            effectiveFrom,
            effectiveTo,
            status,
            changeReason,
        ],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        if (!isEdit && productId === '') {
            result.product_id = 'Select a product.';
        }
        if (priceType === 'branch' && branchId === '') {
            result.branch_id = 'A branch is required for branch pricing.';
        }
        const priceError = validatePrice(amount);
        if (priceError) {
            result.price = priceError;
        }
        if (
            effectiveFrom !== '' &&
            effectiveTo !== '' &&
            effectiveTo < effectiveFrom
        ) {
            result.effective_to =
                'The end date must be on or after the start date.';
        }
        return result;
    }, [
        isEdit,
        productId,
        priceType,
        branchId,
        amount,
        effectiveFrom,
        effectiveTo,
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
            router.visit(
                isEdit ? `/product-prices/${price?.id}` : '/product-prices',
            );
            return;
        }
        pendingUrlRef.current = isEdit
            ? `/product-prices/${price?.id}`
            : '/product-prices';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/product-prices');
    };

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
                                Products · Pricing
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Price' : 'Add Price'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update price, effective dates and approval status.'
                                    : 'Set a retail, wholesale or branch-specific price for a product.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/product-prices">
                                <ArrowLeft className="size-4" />
                                Back to Pricing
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
                            title="Price Details"
                            description="Product, pricing scope and the selling price."
                            icon={<Tags className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="product_id"
                                    label="Product"
                                    required={!isEdit}
                                    error={visibleError(
                                        'product_id',
                                        errors.product_id as string | undefined,
                                    )}
                                    hint={
                                        isEdit
                                            ? `Pricing for ${price?.product?.name ?? 'this product'}. Product cannot be changed.`
                                            : 'Company-wide active products.'
                                    }
                                >
                                    <select
                                        id="product_id"
                                        name="product_id"
                                        value={productId}
                                        disabled={isEdit}
                                        onChange={(event) => {
                                            setProductId(event.target.value);
                                            markTouched('product_id');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'product_id',
                                                errors.product_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClassName}
                                    >
                                        <option value="">Select product</option>
                                        {isEdit && price?.product && (
                                            <option
                                                key={price.product.id}
                                                value={String(price.product.id)}
                                            >
                                                {price.product.name} (
                                                {price.product.code})
                                            </option>
                                        )}
                                        {productOptions
                                            .filter(
                                                (option) =>
                                                    !isEdit ||
                                                    option.id !==
                                                        price?.product?.id,
                                            )
                                            .map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.name} ({option.code}
                                                    )
                                                </option>
                                            ))}
                                    </select>
                                </FormField>
                                <FormField
                                    id="price_type"
                                    label="Price Type"
                                    required={!isEdit}
                                    error={visibleError(
                                        'price_type',
                                        errors.price_type as string | undefined,
                                    )}
                                    hint={
                                        isEdit
                                            ? 'Price type cannot be changed after creation.'
                                            : 'Retail and wholesale apply company-wide.'
                                    }
                                >
                                    <select
                                        id="price_type"
                                        name="price_type"
                                        value={priceType}
                                        disabled={isEdit}
                                        onChange={(event) => {
                                            setPriceType(event.target.value);
                                            if (
                                                event.target.value !== 'branch'
                                            ) {
                                                setBranchId('');
                                            }
                                            markTouched('price_type');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'price_type',
                                                errors.price_type as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClassName}
                                    >
                                        <option value="retail">Retail</option>
                                        <option value="wholesale">
                                            Wholesale
                                        </option>
                                        <option value="branch">Branch</option>
                                    </select>
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                {priceType === 'branch' && (
                                    <FormField
                                        id="branch_id"
                                        label="Branch"
                                        required
                                        error={visibleError(
                                            'branch_id',
                                            errors.branch_id as
                                                | string
                                                | undefined,
                                        )}
                                        hint="Branch-specific override for this product."
                                    >
                                        <select
                                            id="branch_id"
                                            name="branch_id"
                                            value={branchId}
                                            onChange={(event) => {
                                                setBranchId(event.target.value);
                                                markTouched('branch_id');
                                            }}
                                            aria-invalid={
                                                !!visibleError(
                                                    'branch_id',
                                                    errors.branch_id as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                            className={selectClassName}
                                        >
                                            <option value="">
                                                Select branch
                                            </option>
                                            {branchOptions.map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.name}
                                                </option>
                                            ))}
                                        </select>
                                    </FormField>
                                )}
                                <FormField
                                    id="price"
                                    label="Price"
                                    required
                                    error={visibleError(
                                        'price',
                                        errors.price as string | undefined,
                                    )}
                                    hint="Selling price, up to 4 decimals."
                                >
                                    <Input
                                        id="price"
                                        name="price"
                                        type="number"
                                        min="0"
                                        step="0.0001"
                                        value={amount}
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
                                            setAmount(event.target.value)
                                        }
                                        onBlur={() => markTouched('price')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Validity & Approval"
                            description="When this price is effective and its approval state."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="effective_from"
                                    label="Effective From"
                                    error={visibleError(
                                        'effective_from',
                                        errors.effective_from as
                                            | string
                                            | undefined,
                                    )}
                                    hint="First day this price applies. Defaults to today."
                                >
                                    <DatePicker
                                        id="effective_from"
                                        name="effective_from"
                                        value={effectiveFrom}
                                        onChange={setEffectiveFrom}
                                        onBlur={() =>
                                            markTouched('effective_from')
                                        }
                                        ariaInvalid={
                                            !!visibleError(
                                                'effective_from',
                                                errors.effective_from as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="effective_to"
                                    label="Effective To"
                                    error={visibleError(
                                        'effective_to',
                                        errors.effective_to as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Leave empty for an open-ended price."
                                >
                                    <DatePicker
                                        id="effective_to"
                                        name="effective_to"
                                        value={effectiveTo}
                                        min={
                                            effectiveFrom === ''
                                                ? undefined
                                                : effectiveFrom
                                        }
                                        onChange={setEffectiveTo}
                                        onBlur={() =>
                                            markTouched('effective_to')
                                        }
                                        ariaInvalid={
                                            !!visibleError(
                                                'effective_to',
                                                errors.effective_to as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="status"
                                    label="Status"
                                    required
                                    error={visibleError(
                                        'status',
                                        errors.status as string | undefined,
                                    )}
                                    hint="Approved prices update the product catalog."
                                >
                                    <select
                                        id="status"
                                        name="status"
                                        value={status}
                                        onChange={(event) => {
                                            setStatus(event.target.value);
                                            markTouched('status');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'status',
                                                errors.status as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClassName}
                                    >
                                        <option value="draft">Draft</option>
                                        <option value="pending_approval">
                                            Pending Approval
                                        </option>
                                        <option value="approved">
                                            Approved
                                        </option>
                                        {isEdit && (
                                            <option value="rejected">
                                                Rejected
                                            </option>
                                        )}
                                    </select>
                                </FormField>
                                <FormField
                                    id="change_reason"
                                    label="Change Reason"
                                    error={visibleError(
                                        'change_reason',
                                        errors.change_reason as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Recorded in the price history."
                                >
                                    <Input
                                        id="change_reason"
                                        name="change_reason"
                                        value={changeReason}
                                        maxLength={1000}
                                        placeholder="e.g. Supplier cost increased"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setChangeReason(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('change_reason')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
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
                                        : 'Creating Price...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Price'}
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
