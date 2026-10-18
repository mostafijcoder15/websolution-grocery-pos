import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRightLeft,
    LoaderCircle,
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
import {
    FormSubmitWatcher,
    SearchableCombobox,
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
    ConversionProductOption,
    UnitConversion,
    UnitOption,
} from '@/types/unit';

function validateFactor(value: string): string | undefined {
    if (value.trim() === '') {
        return 'Conversion factor is required.';
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
        return 'Enter a valid conversion factor.';
    }
    if (amount <= 0) {
        return 'Conversion factor must be greater than zero.';
    }
    if (amount > 9999999999) {
        return 'Conversion factor is too large.';
    }
    return undefined;
}

const ERROR_ORDER = ['from_unit_id', 'to_unit_id', 'factor', 'product_id'];

export function ConversionForm({
    conversion,
    unitOptions,
    productOptions,
}: {
    conversion?: UnitConversion;
    unitOptions: UnitOption[];
    productOptions: ConversionProductOption[];
}) {
    const isEdit = conversion !== undefined;
    const action = isEdit
        ? `/unit-conversions/${conversion.id}`
        : '/unit-conversions';

    const [fromUnitId, setFromUnitId] = useState(
        conversion?.from_unit_id ? String(conversion.from_unit_id) : '',
    );
    const [toUnitId, setToUnitId] = useState(
        conversion?.to_unit_id ? String(conversion.to_unit_id) : '',
    );
    const [factor, setFactor] = useState(
        conversion?.factor !== undefined && conversion?.factor !== null
            ? String(conversion.factor)
            : '',
    );
    const [scope, setScope] = useState<'company' | 'product'>(
        conversion?.product_id ? 'product' : 'company',
    );
    const [productId, setProductId] = useState(
        conversion?.product_id ? String(conversion.product_id) : '',
    );

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            fromUnitId: conversion?.from_unit_id
                ? String(conversion.from_unit_id)
                : '',
            toUnitId: conversion?.to_unit_id
                ? String(conversion.to_unit_id)
                : '',
            factor:
                conversion?.factor !== undefined && conversion?.factor !== null
                    ? String(conversion.factor)
                    : '',
            scope: conversion?.product_id ? 'product' : 'company',
            productId: conversion?.product_id
                ? String(conversion.product_id)
                : '',
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({ fromUnitId, toUnitId, factor, scope, productId }),
        [fromUnitId, toUnitId, factor, scope, productId],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const fromUnit = unitOptions.find(
        (option) => String(option.id) === fromUnitId,
    );
    const toUnit = unitOptions.find((option) => String(option.id) === toUnitId);

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        if (fromUnitId === '') {
            result.from_unit_id = 'Please select the from-unit.';
        }
        if (toUnitId === '') {
            result.to_unit_id = 'Please select the to-unit.';
        }
        if (fromUnitId !== '' && toUnitId !== '' && fromUnitId === toUnitId) {
            result.to_unit_id = 'From Unit and To Unit must be different.';
        }
        if (
            fromUnit &&
            toUnit &&
            fromUnit.base_type &&
            toUnit.base_type &&
            fromUnit.base_type !== toUnit.base_type
        ) {
            result.to_unit_id = `Units of type '${fromUnit.base_type}' cannot convert directly to '${toUnit.base_type}'.`;
        }
        const factorError = validateFactor(factor);
        if (factorError) {
            result.factor = factorError;
        }
        if (scope === 'product' && productId === '') {
            result.product_id =
                'Please select a product for product-specific conversions.';
        }
        return result;
    }, [fromUnitId, toUnitId, fromUnit, toUnit, factor, scope, productId]);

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

    const unitSelectOptions = useMemo(
        () =>
            unitOptions.map((option) => ({
                value: String(option.id),
                label: `${option.name}${option.short_code ? ` (${option.short_code})` : ''}${option.is_active ? '' : ' · Inactive'}`,
                sublabel: option.base_type ?? undefined,
            })),
        [unitOptions],
    );

    const productSelectOptions = useMemo(
        () =>
            productOptions.map((option) => ({
                value: String(option.id),
                label: option.name,
            })),
        [productOptions],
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
            router.visit('/unit-conversions');
            return;
        }
        pendingUrlRef.current = '/unit-conversions';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/unit-conversions');
    };

    const previewAmount = Number(factor);
    const showPreview =
        fromUnit &&
        toUnit &&
        Number.isFinite(previewAmount) &&
        previewAmount > 0;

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
                                Products · Unit Conversions
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Conversion' : 'Add Conversion'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                Define how quantities convert between two units.
                                1 from-unit equals factor × to-units.
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/unit-conversions">
                                <ArrowLeft className="size-4" />
                                Back to Conversions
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
                            title="Conversion"
                            description="The unit pair and factor. Meaning: 1 from-unit = factor × to-units."
                            icon={<ArrowRightLeft className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="from_unit_id"
                                    label="From Unit"
                                    required
                                    error={visibleError(
                                        'from_unit_id',
                                        errors.from_unit_id as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <SearchableCombobox
                                        id="from_unit_id"
                                        name="from_unit_id"
                                        value={fromUnitId}
                                        onChange={(next) => {
                                            setFromUnitId(next);
                                            markTouched('from_unit_id');
                                        }}
                                        options={unitSelectOptions}
                                        placeholder="Select unit"
                                        searchPlaceholder="Search units..."
                                        emptyText="No active units available."
                                        ariaInvalid={
                                            !!visibleError(
                                                'from_unit_id',
                                                errors.from_unit_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="to_unit_id"
                                    label="To Unit"
                                    required
                                    error={visibleError(
                                        'to_unit_id',
                                        errors.to_unit_id as string | undefined,
                                    )}
                                >
                                    <SearchableCombobox
                                        id="to_unit_id"
                                        name="to_unit_id"
                                        value={toUnitId}
                                        onChange={(next) => {
                                            setToUnitId(next);
                                            markTouched('to_unit_id');
                                        }}
                                        options={unitSelectOptions}
                                        placeholder="Select unit"
                                        searchPlaceholder="Search units..."
                                        emptyText="No active units available."
                                        ariaInvalid={
                                            !!visibleError(
                                                'to_unit_id',
                                                errors.to_unit_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="factor"
                                    label="Conversion Factor"
                                    required
                                    error={visibleError(
                                        'factor',
                                        errors.factor as string | undefined,
                                    )}
                                    hint="Must be greater than zero. Up to 4 decimal places are stored."
                                >
                                    <Input
                                        id="factor"
                                        name="factor"
                                        type="number"
                                        min="0.0001"
                                        step="0.0001"
                                        value={factor}
                                        placeholder="e.g. 12"
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'factor',
                                                errors.factor as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setFactor(event.target.value)
                                        }
                                        onBlur={() => markTouched('factor')}
                                        className="h-9"
                                    />
                                </FormField>
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
                                    <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                                        Conversion Preview
                                    </p>
                                    {showPreview ? (
                                        <p className="mt-1.5 text-sm font-semibold text-slate-900">
                                            1 {fromUnit?.name} ={' '}
                                            {previewAmount.toLocaleString(
                                                'en-US',
                                                { maximumFractionDigits: 4 },
                                            )}{' '}
                                            {toUnit?.name}
                                        </p>
                                    ) : (
                                        <p className="mt-1.5 text-sm text-slate-400">
                                            Select both units and a factor to
                                            preview.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Conversion Scope"
                            description="Company-wide rules apply everywhere; product-specific rules override them for one product."
                        >
                            <div
                                role="radiogroup"
                                aria-label="Conversion scope"
                                className="grid gap-2 sm:grid-cols-2"
                            >
                                {(
                                    [
                                        [
                                            'company',
                                            'Company-wide',
                                            'Applies to all products.',
                                        ],
                                        [
                                            'product',
                                            'Product-specific',
                                            'Overrides company rules for one product.',
                                        ],
                                    ] as const
                                ).map(([value, title, hint]) => (
                                    <button
                                        key={value}
                                        type="button"
                                        role="radio"
                                        aria-checked={scope === value}
                                        onClick={() => setScope(value)}
                                        className={cn(
                                            'rounded-lg border px-4 py-3 text-left transition',
                                            scope === value
                                                ? 'border-[#1e3a5f] bg-[#1e3a5f]/5'
                                                : 'border-slate-200 bg-white hover:border-slate-300',
                                        )}
                                    >
                                        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                            <span
                                                aria-hidden="true"
                                                className={cn(
                                                    'flex size-4 items-center justify-center rounded-full border',
                                                    scope === value
                                                        ? 'border-[#1e3a5f]'
                                                        : 'border-slate-300',
                                                )}
                                            >
                                                {scope === value && (
                                                    <span className="size-2 rounded-full bg-[#1e3a5f]" />
                                                )}
                                            </span>
                                            {title}
                                        </span>
                                        <span className="mt-0.5 block text-xs text-slate-500">
                                            {hint}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            {scope === 'product' && (
                                <FormField
                                    id="product_id"
                                    label="Product"
                                    required
                                    error={visibleError(
                                        'product_id',
                                        errors.product_id as string | undefined,
                                    )}
                                    hint="Only products from your company are listed."
                                >
                                    <SearchableCombobox
                                        id="product_id"
                                        name="product_id"
                                        value={productId}
                                        onChange={(next) => {
                                            setProductId(next);
                                            markTouched('product_id');
                                        }}
                                        options={productSelectOptions}
                                        placeholder="Select product"
                                        searchPlaceholder="Search products..."
                                        emptyText="No products available."
                                        ariaInvalid={
                                            !!visibleError(
                                                'product_id',
                                                errors.product_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            )}
                            {scope === 'company' && (
                                <input
                                    type="hidden"
                                    name="product_id"
                                    value=""
                                />
                            )}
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
                                        : 'Creating Conversion...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Conversion'}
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
