import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Coins,
    LoaderCircle,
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
import type { Currency } from '@/types/currency';

const DECIMAL_OPTIONS = ['0', '1', '2', '3', '4'];

function validateCode(value: string): string | undefined {
    const code = value.trim();
    if (code === '') {
        return 'Currency code is required.';
    }
    if (!/^[A-Za-z]{3}$/.test(code)) {
        return 'Currency code must be exactly 3 letters (e.g. BDT).';
    }
    return undefined;
}

function validateName(value: string): string | undefined {
    const name = value.trim();
    if (name === '') {
        return 'Currency name is required.';
    }
    if (name.length < 2) {
        return 'Currency name must be at least 2 characters.';
    }
    if (name.length > 100) {
        return 'Currency name must not exceed 100 characters.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'code',
    'name',
    'symbol',
    'decimal_places',
    'is_base',
    'is_active',
];

export function CurrencyForm({
    currency,
    existingBase,
}: {
    currency?: Currency;
    existingBase: string | null;
}) {
    const isEdit = currency !== undefined;
    const action = isEdit
        ? `/admin/currencies/${currency.id}`
        : '/admin/currencies';

    const [code, setCode] = useState(currency?.code ?? '');
    const [name, setName] = useState(currency?.name ?? '');
    const [symbol, setSymbol] = useState(currency?.symbol ?? '');
    const [decimals, setDecimals] = useState(
        currency ? String(currency.decimal_places) : '2',
    );
    const [isBase, setIsBase] = useState(currency?.is_base ?? false);
    const [isActive, setIsActive] = useState(currency?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);
    const [showBaseNotice, setShowBaseNotice] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            code: currency?.code ?? '',
            name: currency?.name ?? '',
            symbol: currency?.symbol ?? '',
            decimals: currency ? String(currency.decimal_places) : '2',
            isBase: currency?.is_base ?? false,
            isActive: currency?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                code,
                name,
                symbol,
                decimals,
                isBase,
                isActive,
            }),
        [code, name, symbol, decimals, isBase, isActive],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const codeError = validateCode(code);
        if (codeError) {
            result.code = codeError;
        }
        const nameError = validateName(name);
        if (nameError) {
            result.name = nameError;
        }
        if (symbol.trim().length > 10) {
            result.symbol = 'Symbol must not exceed 10 characters.';
        }
        if (
            decimals.trim() === '' ||
            !/^[0-4]$/.test(decimals.trim())
        ) {
            result.decimal_places =
                'Decimal places must be a whole number from 0 to 4.';
        }
        if (isBase && !isActive) {
            result.is_base =
                'Only an active currency can be set as the base currency.';
        }
        return result;
    }, [code, name, symbol, decimals, isBase, isActive]);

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

    // Warn about unsaved changes on browser-level navigation.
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

    // Guard Inertia navigation while the form is dirty.
    useEffect(() => {
        const remove = router.on('before', (event) => {
            const visit = event.detail.visit;
            if (submittedRef.current || bypassLeaveRef.current) {
                return;
            }
            if (!dirtyRef.current) {
                return;
            }
            // Allow the form's own POST/PATCH/DELETE submission through.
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
            router.visit('/admin/currencies');
            return;
        }
        pendingUrlRef.current = '/admin/currencies';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/admin/currencies');
    };

    const handleBaseToggle = (next: boolean): void => {
        setIsBase(next);
        markTouched('is_base');
        if (next && existingBase && existingBase !== currency?.code) {
            setShowBaseNotice(true);
        }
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
                                Currency Management
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Currency' : 'Create Currency'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update currency information and operational settings.'
                                    : 'Add a global currency to the Grocery POS currency master.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/admin/currencies">
                                <ArrowLeft className="size-4" />
                                Back to Currencies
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
                            title="Currency Information"
                            description="ISO-style code, display name and formatting."
                            icon={<Coins className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="code"
                                    label="Currency Code"
                                    required
                                    error={visibleError(
                                        'code',
                                        errors.code as string | undefined,
                                    )}
                                    hint="Exactly 3 letters · globally unique."
                                >
                                    <Input
                                        id="code"
                                        name="code"
                                        value={code}
                                        maxLength={3}
                                        placeholder="e.g. BDT"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('code', errors.code as string | undefined)}
                                        onChange={(event) =>
                                            setCode(
                                                event.target.value
                                                    .toUpperCase()
                                                    .replace(/[^A-Z]/g, '')
                                                    .slice(0, 3),
                                            )
                                        }
                                        onBlur={() => markTouched('code')}
                                        className="h-9 font-mono uppercase"
                                    />
                                </FormField>
                                <FormField
                                    id="name"
                                    label="Currency Name"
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
                                        maxLength={100}
                                        placeholder="e.g. Bangladeshi Taka"
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('name', errors.name as string | undefined)}
                                        onChange={(event) =>
                                            setName(event.target.value)
                                        }
                                        onBlur={() => markTouched('name')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="symbol"
                                    label="Currency Symbol"
                                    error={visibleError(
                                        'symbol',
                                        errors.symbol as string | undefined,
                                    )}
                                    hint="Optional · e.g. ৳ $ €"
                                >
                                    <Input
                                        id="symbol"
                                        name="symbol"
                                        value={symbol}
                                        maxLength={10}
                                        placeholder="e.g. ৳"
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('symbol', errors.symbol as string | undefined)}
                                        onChange={(event) =>
                                            setSymbol(event.target.value)
                                        }
                                        onBlur={() => markTouched('symbol')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="decimal_places"
                                    label="Decimal Places"
                                    required
                                    error={visibleError(
                                        'decimal_places',
                                        errors.decimal_places as string | undefined,
                                    )}
                                    hint="Defines how many decimal digits are displayed."
                                >
                                    <select
                                        id="decimal_places"
                                        name="decimal_places"
                                        value={decimals}
                                        onChange={(event) => {
                                            setDecimals(event.target.value);
                                            markTouched('decimal_places');
                                        }}
                                        aria-invalid={!!visibleError('decimal_places', errors.decimal_places as string | undefined)}
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        {DECIMAL_OPTIONS.map((option) => (
                                            <option
                                                key={option}
                                                value={option}
                                            >
                                                {option}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Currency Settings"
                            description="Base currency and availability across the system."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <ToggleSwitch
                                        id="is_base"
                                        label="Set as Base Currency"
                                        description="Only one global base currency can be active at a time."
                                        checked={isBase}
                                        onChange={handleBaseToggle}
                                    />
                                    <input
                                        type="hidden"
                                        name="is_base"
                                        value={isBase ? '1' : '0'}
                                    />
                                    {visibleError(
                                        'is_base',
                                        errors.is_base as string | undefined,
                                    ) && (
                                        <p className="mt-1 text-xs leading-4 text-red-600">
                                            {visibleError('is_base', errors.is_base as string | undefined)}
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <ToggleSwitch
                                        id="is_active"
                                        label="Active Currency"
                                        description="Inactive currencies cannot be selected for normal business operations."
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
                                    {visibleError(
                                        'is_active',
                                        errors.is_active as string | undefined,
                                    ) && (
                                        <p className="mt-1 text-xs leading-4 text-red-600">
                                            {visibleError('is_active', errors.is_active as string | undefined)}
                                        </p>
                                    )}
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
                                        : 'Creating Currency...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Currency'}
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

                    <Dialog
                        open={showBaseNotice}
                        onOpenChange={setShowBaseNotice}
                    >
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Set base currency?</DialogTitle>
                                <DialogDescription>
                                    {existingBase
                                        ? `${existingBase} is currently the base currency. Saving this currency as base will replace it.`
                                        : 'Saving this currency as the global base currency.'}
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setIsBase(false);
                                        setShowBaseNotice(false);
                                    }}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    onClick={() => setShowBaseNotice(false)}
                                >
                                    Continue
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </>
            )}
        </Form>
    );
}
