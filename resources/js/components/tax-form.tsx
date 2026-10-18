import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    LoaderCircle,
    Receipt,
    Settings2,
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
import type { Tax } from '@/types/tax';

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Tax name is required.';
    }
    if (name.length < 2) {
        return 'Tax name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Tax name must not exceed 255 characters.';
    }
    return undefined;
}

function validateCode(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (value.length > 50) {
        return 'Tax code must not exceed 50 characters.';
    }
    return undefined;
}

function validateRate(value: string): string | undefined {
    if (value.trim() === '') {
        return 'Tax rate is required.';
    }
    if (!/^\d{1,11}(\.\d{1,4})?$/.test(value.trim())) {
        return 'Enter a valid rate up to 11 digits with max 4 decimals.';
    }
    if (Number(value) < 0) {
        return 'Tax rate must be 0 or greater.';
    }
    return undefined;
}

const ERROR_ORDER = ['name', 'code', 'rate', 'type', 'is_compound', 'is_active'];

export function TaxForm({ tax }: { tax?: Tax }) {
    const isEdit = tax !== undefined;
    const action = isEdit ? `/taxes/${tax.id}` : '/taxes';

    const [name, setName] = useState(tax?.name ?? '');
    const [code, setCode] = useState(tax?.code ?? '');
    const [rate, setRate] = useState(
        tax?.rate !== null && tax?.rate !== undefined ? String(tax.rate) : '0',
    );
    const [type, setType] = useState<string>(tax?.type ?? 'percentage');
    const [isCompound, setIsCompound] = useState(tax?.is_compound ?? false);
    const [isActive, setIsActive] = useState(tax?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: tax?.name ?? '',
            code: tax?.code ?? '',
            rate:
                tax?.rate !== null && tax?.rate !== undefined
                    ? String(tax.rate)
                    : '0',
            type: tax?.type ?? 'percentage',
            isCompound: tax?.is_compound ?? false,
            isActive: tax?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                code,
                rate,
                type,
                isCompound,
                isActive,
            }),
        [name, code, rate, type, isCompound, isActive],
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
        const codeError = validateCode(code);
        if (codeError) {
            result.code = codeError;
        }
        const rateError = validateRate(rate);
        if (rateError) {
            result.rate = rateError;
        }
        return result;
    }, [name, code, rate]);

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
            router.visit(isEdit ? `/taxes/${tax?.id}` : '/taxes');
            return;
        }
        pendingUrlRef.current = isEdit ? `/taxes/${tax?.id}` : '/taxes';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/taxes');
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
                                Products · Taxes
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Tax' : 'Add Tax'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update tax rate, calculation type and availability.'
                                    : 'Create a new tax rate for your grocery catalog.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/taxes">
                                <ArrowLeft className="size-4" />
                                Back to Taxes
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
                            title="Tax Information"
                            description="Name, code, rate and how this tax is calculated."
                            icon={<Receipt className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Tax Name"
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
                                        placeholder="e.g. VAT"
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
                                    id="code"
                                    label="Tax Code"
                                    error={visibleError(
                                        'code',
                                        errors.code as string | undefined,
                                    )}
                                    hint="Short identifier, e.g. VAT15."
                                >
                                    <Input
                                        id="code"
                                        name="code"
                                        value={code}
                                        maxLength={50}
                                        placeholder="e.g. VAT15"
                                        spellCheck={false}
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
                                    id="rate"
                                    label={
                                        type === 'percentage'
                                            ? 'Rate (%)'
                                            : 'Rate (Amount)'
                                    }
                                    required
                                    error={visibleError(
                                        'rate',
                                        errors.rate as string | undefined,
                                    )}
                                    hint={
                                        type === 'percentage'
                                            ? 'Percentage applied to the taxable amount.'
                                            : 'Fixed amount applied per taxable line.'
                                    }
                                >
                                    <Input
                                        id="rate"
                                        name="rate"
                                        type="number"
                                        min="0"
                                        step="0.0001"
                                        value={rate}
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'rate',
                                                errors.rate as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setRate(event.target.value)
                                        }
                                        onBlur={() => markTouched('rate')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="type"
                                    label="Calculation Type"
                                    required
                                    error={visibleError(
                                        'type',
                                        errors.type as string | undefined,
                                    )}
                                    hint={
                                        type === 'percentage'
                                            ? 'Calculated as a percentage of the price.'
                                            : 'Charged as a fixed amount.'
                                    }
                                >
                                    <select
                                        id="type"
                                        name="type"
                                        value={type}
                                        onChange={(event) => {
                                            setType(event.target.value);
                                            markTouched('type');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'type',
                                                errors.type as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        <option value="percentage">
                                            Percentage
                                        </option>
                                        <option value="fixed">Fixed</option>
                                    </select>
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Tax Behaviour"
                            description="How this tax compounds and whether it can be assigned to products."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div>
                                <ToggleSwitch
                                    id="is_compound"
                                    label="Compound Tax"
                                    description="When enabled, this tax is calculated on top of other taxes instead of the base price."
                                    checked={isCompound}
                                    onChange={(next) => {
                                        setIsCompound(next);
                                        markTouched('is_compound');
                                    }}
                                />
                                <input
                                    type="hidden"
                                    name="is_compound"
                                    value={isCompound ? '1' : '0'}
                                />
                            </div>
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Tax"
                                    description="Inactive taxes stay in history but are hidden from new product assignments."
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
                                        : 'Creating Tax...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Tax'}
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
