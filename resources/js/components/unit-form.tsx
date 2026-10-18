import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    LoaderCircle,
    Ruler,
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
import { BASE_TYPE_LABELS, type Unit, type UnitCompany } from '@/types/unit';

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Unit name is required.';
    }
    if (name.length < 2) {
        return 'Unit name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Unit name must not exceed 255 characters.';
    }
    return undefined;
}

function validateShortCode(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (value.length > 50) {
        return 'Short code must not exceed 50 characters.';
    }
    if (!/^[A-Za-z0-9_-]+$/.test(value)) {
        return 'Use only letters, numbers, hyphens and underscores.';
    }
    return undefined;
}

function validateDecimalPlaces(value: string): string | undefined {
    if (value.trim() === '') {
        return 'Decimal places is required.';
    }
    const amount = Number(value);
    if (!Number.isInteger(amount)) {
        return 'Decimal places must be a whole number.';
    }
    if (amount < 0 || amount > 6) {
        return 'Decimal places must be between 0 and 6.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'short_code',
    'base_type',
    'decimal_places',
    'company_id',
    'is_active',
];

export function UnitForm({
    unit,
    companies,
    companyName,
    baseTypes,
}: {
    unit?: Unit;
    companies: UnitCompany[];
    companyName: string | null;
    baseTypes: string[];
}) {
    const isEdit = unit !== undefined;
    const action = isEdit ? `/units/${unit.id}` : '/units';

    const [name, setName] = useState(unit?.name ?? '');
    const [shortCode, setShortCode] = useState(unit?.short_code ?? '');
    const [baseType, setBaseType] = useState<string>(
        unit?.base_type ?? 'discrete',
    );
    const [decimalPlaces, setDecimalPlaces] = useState(
        unit?.decimal_places !== null && unit?.decimal_places !== undefined
            ? String(unit.decimal_places)
            : '0',
    );
    const [isActive, setIsActive] = useState(unit?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: unit?.name ?? '',
            shortCode: unit?.short_code ?? '',
            decimalPlaces:
                unit?.decimal_places !== null &&
                unit?.decimal_places !== undefined
                    ? String(unit.decimal_places)
                    : '0',
            isActive: unit?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () => JSON.stringify({ name, shortCode, decimalPlaces, isActive }),
        [name, shortCode, decimalPlaces, isActive],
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
        const codeError = validateShortCode(shortCode);
        if (codeError) {
            result.short_code = codeError;
        }
        const precisionError = validateDecimalPlaces(decimalPlaces);
        if (precisionError) {
            result.decimal_places = precisionError;
        }
        return result;
    }, [name, shortCode, decimalPlaces]);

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
            router.visit('/units');
            return;
        }
        pendingUrlRef.current = '/units';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/units');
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
                                Products · Units
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Unit' : 'Add Unit'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update unit details, precision and availability.'
                                    : 'Create a new measurement unit for product quantities.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/units">
                                <ArrowLeft className="size-4" />
                                Back to Units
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
                            title="Unit Information"
                            description="Name, code, measurement type and quantity precision."
                            icon={<Ruler className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Unit Name"
                                    required
                                    error={visibleError(
                                        'name',
                                        errors.name as string | undefined,
                                    )}
                                    hint="Unique within your company."
                                >
                                    <Input
                                        id="name"
                                        name="name"
                                        value={name}
                                        maxLength={255}
                                        placeholder="e.g. Kilogram"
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
                                            setName(event.target.value)
                                        }
                                        onBlur={() => markTouched('name')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="short_code"
                                    label="Short Code"
                                    error={visibleError(
                                        'short_code',
                                        errors.short_code as string | undefined,
                                    )}
                                    hint="e.g. kg, g, L, pcs. Unique within your company."
                                >
                                    <Input
                                        id="short_code"
                                        name="short_code"
                                        value={shortCode}
                                        maxLength={50}
                                        placeholder="e.g. kg"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'short_code',
                                                errors.short_code as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setShortCode(
                                                event.target.value.replace(
                                                    /[^A-Za-z0-9_-]/g,
                                                    '',
                                                ),
                                            )
                                        }
                                        onBlur={() => markTouched('short_code')}
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="base_type"
                                    label="Base Type"
                                    required={!isEdit}
                                    error={visibleError(
                                        'base_type',
                                        errors.base_type as string | undefined,
                                    )}
                                    hint={
                                        isEdit
                                            ? 'Base type cannot be changed after creation because conversions depend on it.'
                                            : undefined
                                    }
                                >
                                    {isEdit ? (
                                        <p className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700">
                                            {BASE_TYPE_LABELS[baseType] ??
                                                baseType}
                                        </p>
                                    ) : (
                                        <select
                                            id="base_type"
                                            name="base_type"
                                            value={baseType}
                                            onChange={(event) => {
                                                setBaseType(event.target.value);
                                                markTouched('base_type');
                                                if (
                                                    event.target.value ===
                                                        'discrete' &&
                                                    decimalPlaces !== '0'
                                                ) {
                                                    setDecimalPlaces('0');
                                                }
                                            }}
                                            aria-invalid={
                                                !!visibleError(
                                                    'base_type',
                                                    errors.base_type as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                            className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                        >
                                            {baseTypes.map((type) => (
                                                <option key={type} value={type}>
                                                    {BASE_TYPE_LABELS[type] ??
                                                        type}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </FormField>
                                <FormField
                                    id="decimal_places"
                                    label="Decimal Places"
                                    required
                                    error={visibleError(
                                        'decimal_places',
                                        errors.decimal_places as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Defines how many decimal places can be used when entering quantities for this unit."
                                >
                                    <Input
                                        id="decimal_places"
                                        name="decimal_places"
                                        type="number"
                                        min="0"
                                        max="6"
                                        step="1"
                                        value={decimalPlaces}
                                        inputMode="numeric"
                                        aria-invalid={
                                            !!visibleError(
                                                'decimal_places',
                                                errors.decimal_places as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setDecimalPlaces(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('decimal_places')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Unit"
                                    description="Inactive units stay in history but are hidden from new product and conversion setup."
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
                                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                                    <Building2 className="size-3.5" />
                                    This unit will belong to{' '}
                                    <span className="font-semibold text-slate-700">
                                        {companyName}
                                    </span>
                                    .
                                </p>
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
                                        : 'Creating Unit...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Unit'}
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
