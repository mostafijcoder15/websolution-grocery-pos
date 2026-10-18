import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Landmark,
    LoaderCircle,
    MapPin,
    Settings2,
    TriangleAlert,
    Truck,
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
import type { BranchOption, CompanyOption, Supplier } from '@/types/supplier';

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Supplier name is required.';
    }
    if (name.length < 2) {
        return 'Supplier name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Supplier name must not exceed 255 characters.';
    }
    return undefined;
}

function validateMoney(value: string, label: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(value.trim())) {
        return `${label} must be a valid amount with max 2 decimals.`;
    }
    return undefined;
}

const ERROR_ORDER = [
    'company_id',
    'name',
    'contact_name',
    'phone',
    'email',
    'tax_id',
    'website',
    'branch_id',
    'opening_balance',
    'credit_limit',
    'payment_terms_days',
    'lead_time_days',
    'minimum_order_amount',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export function SupplierForm({
    supplier,
    companies,
    companyName,
    branchOptions,
}: {
    supplier?: Supplier;
    companies: CompanyOption[];
    companyName: string | null;
    branchOptions: BranchOption[];
}) {
    const isEdit = supplier !== undefined;
    const action = isEdit ? `/suppliers/${supplier.id}` : '/suppliers';
    const isPlatform = companies.length > 0;

    const [companyId, setCompanyId] = useState(
        supplier ? String(supplier.company_id) : '',
    );
    const [name, setName] = useState(supplier?.name ?? '');
    const [contactName, setContactName] = useState(
        supplier?.contact_name ?? '',
    );
    const [phone, setPhone] = useState(supplier?.phone ?? '');
    const [email, setEmail] = useState(supplier?.email ?? '');
    const [taxId, setTaxId] = useState(supplier?.tax_id ?? '');
    const [website, setWebsite] = useState(supplier?.website ?? '');
    const [branchId, setBranchId] = useState(
        supplier?.branch_id ? String(supplier.branch_id) : '',
    );
    const [addressLine, setAddressLine] = useState(
        supplier?.address?.line ?? '',
    );
    const [addressCity, setAddressCity] = useState(
        supplier?.address?.city ?? '',
    );
    const [addressState, setAddressState] = useState(
        supplier?.address?.state ?? '',
    );
    const [addressPostal, setAddressPostal] = useState(
        supplier?.address?.postal_code ?? '',
    );
    const [addressCountry, setAddressCountry] = useState(
        supplier?.address?.country ?? '',
    );
    const [openingBalance, setOpeningBalance] = useState(
        supplier?.opening_balance !== null &&
            supplier?.opening_balance !== undefined
            ? String(supplier.opening_balance)
            : '',
    );
    const [openingDate, setOpeningDate] = useState(
        supplier?.opening_balance_date ?? '',
    );
    const [creditLimit, setCreditLimit] = useState(
        supplier?.credit_limit !== null && supplier?.credit_limit !== undefined
            ? String(supplier.credit_limit)
            : '',
    );
    const [paymentTerms, setPaymentTerms] = useState(
        supplier?.payment_terms_days !== null &&
            supplier?.payment_terms_days !== undefined
            ? String(supplier.payment_terms_days)
            : '',
    );
    const [leadTime, setLeadTime] = useState(
        supplier?.lead_time_days !== null &&
            supplier?.lead_time_days !== undefined
            ? String(supplier.lead_time_days)
            : '',
    );
    const [minimumOrder, setMinimumOrder] = useState(
        supplier?.minimum_order_amount !== null &&
            supplier?.minimum_order_amount !== undefined
            ? String(supplier.minimum_order_amount)
            : '',
    );
    const [bankName, setBankName] = useState(supplier?.bank_name ?? '');
    const [bankAccount, setBankAccount] = useState(
        supplier?.bank_account_number ?? '',
    );
    const [bankRouting, setBankRouting] = useState(
        supplier?.bank_routing_number ?? '',
    );
    const [paymentMethod, setPaymentMethod] = useState(
        supplier?.payment_method_preference ?? '',
    );
    const [notes, setNotes] = useState(supplier?.notes ?? '');
    const [isActive, setIsActive] = useState(supplier?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            companyId: supplier ? String(supplier.company_id) : '',
            name: supplier?.name ?? '',
            contactName: supplier?.contact_name ?? '',
            phone: supplier?.phone ?? '',
            email: supplier?.email ?? '',
            taxId: supplier?.tax_id ?? '',
            website: supplier?.website ?? '',
            branchId: supplier?.branch_id ? String(supplier.branch_id) : '',
            addressLine: supplier?.address?.line ?? '',
            addressCity: supplier?.address?.city ?? '',
            addressState: supplier?.address?.state ?? '',
            addressPostal: supplier?.address?.postal_code ?? '',
            addressCountry: supplier?.address?.country ?? '',
            openingBalance: '',
            openingDate: supplier?.opening_balance_date ?? '',
            creditLimit: '',
            paymentTerms: '',
            leadTime: '',
            minimumOrder: '',
            bankName: supplier?.bank_name ?? '',
            bankAccount: supplier?.bank_account_number ?? '',
            bankRouting: supplier?.bank_routing_number ?? '',
            paymentMethod: supplier?.payment_method_preference ?? '',
            notes: supplier?.notes ?? '',
            isActive: supplier?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                companyId,
                name,
                contactName,
                phone,
                email,
                taxId,
                website,
                branchId,
                addressLine,
                addressCity,
                addressState,
                addressPostal,
                addressCountry,
                openingBalance,
                openingDate,
                creditLimit,
                paymentTerms,
                leadTime,
                minimumOrder,
                bankName,
                bankAccount,
                bankRouting,
                paymentMethod,
                notes,
                isActive,
            }),
        [
            companyId,
            name,
            contactName,
            phone,
            email,
            taxId,
            website,
            branchId,
            addressLine,
            addressCity,
            addressState,
            addressPostal,
            addressCountry,
            openingBalance,
            openingDate,
            creditLimit,
            paymentTerms,
            leadTime,
            minimumOrder,
            bankName,
            bankAccount,
            bankRouting,
            paymentMethod,
            notes,
            isActive,
        ],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        if (isPlatform && companyId === '') {
            result.company_id = 'Select a company.';
        }
        const nameError = validateName(name);
        if (nameError) {
            result.name = nameError;
        }
        if (contactName.trim() !== '' && contactName.trim().length < 2) {
            result.contact_name = 'Contact name must be at least 2 characters.';
        }
        if (phone.trim() !== '' && phone.trim().length < 6) {
            result.phone = 'Please enter a valid phone number.';
        }
        if (
            email.trim() !== '' &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ) {
            result.email = 'Please enter a valid email address.';
        }
        const openingError = validateMoney(openingBalance, 'Opening balance');
        if (openingError) {
            result.opening_balance = openingError;
        }
        const creditError = validateMoney(creditLimit, 'Credit limit');
        if (creditError) {
            result.credit_limit = creditError;
        }
        const minimumError = validateMoney(
            minimumOrder,
            'Minimum order amount',
        );
        if (minimumError) {
            result.minimum_order_amount = minimumError;
        }
        return result;
    }, [
        isPlatform,
        companyId,
        name,
        contactName,
        phone,
        email,
        openingBalance,
        creditLimit,
        minimumOrder,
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
            router.visit(isEdit ? `/suppliers/${supplier?.id}` : '/suppliers');
            return;
        }
        pendingUrlRef.current = isEdit
            ? `/suppliers/${supplier?.id}`
            : '/suppliers';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/suppliers');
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
                                Purchases · Suppliers
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Supplier' : 'Add Supplier'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update supplier details, contacts and commercial terms.'
                                    : 'Add a new supplier with contacts and opening balance.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/suppliers">
                                <ArrowLeft className="size-4" />
                                Back to Suppliers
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
                            title="Supplier Information"
                            description="Identity, contacts and branch assignment."
                            icon={<Truck className="size-4" />}
                        >
                            {isPlatform && (
                                <FormField
                                    id="company_id"
                                    label="Company"
                                    required
                                    error={visibleError(
                                        'company_id',
                                        errors.company_id as string | undefined,
                                    )}
                                >
                                    <select
                                        id="company_id"
                                        name="company_id"
                                        value={companyId}
                                        onChange={(event) => {
                                            setCompanyId(event.target.value);
                                            markTouched('company_id');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'company_id',
                                                errors.company_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClassName}
                                    >
                                        <option value="">Select company</option>
                                        {companies.map((option) => (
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
                            {!isPlatform && companyName && (
                                <p className="text-sm text-slate-500">
                                    Company:{' '}
                                    <span className="font-medium text-slate-800">
                                        {companyName}
                                    </span>
                                </p>
                            )}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Supplier Name"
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
                                        placeholder="e.g. Fresh Foods Ltd."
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
                                    id="contact_name"
                                    label="Contact Person"
                                    error={visibleError(
                                        'contact_name',
                                        errors.contact_name as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="contact_name"
                                        name="contact_name"
                                        value={contactName}
                                        maxLength={255}
                                        placeholder="e.g. Karim Uddin"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'contact_name',
                                                errors.contact_name as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setContactName(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('contact_name')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="phone"
                                    label="Phone"
                                    error={visibleError(
                                        'phone',
                                        errors.phone as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="phone"
                                        name="phone"
                                        value={phone}
                                        maxLength={50}
                                        placeholder="e.g. 01711-000000"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'phone',
                                                errors.phone as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setPhone(event.target.value)
                                        }
                                        onBlur={() => markTouched('phone')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="email"
                                    label="Email"
                                    error={visibleError(
                                        'email',
                                        errors.email as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="email"
                                        name="email"
                                        type="email"
                                        value={email}
                                        maxLength={255}
                                        placeholder="e.g. orders@supplier.com"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'email',
                                                errors.email as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setEmail(event.target.value)
                                        }
                                        onBlur={() => markTouched('email')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="tax_id"
                                    label="Tax ID"
                                    error={visibleError(
                                        'tax_id',
                                        errors.tax_id as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="tax_id"
                                        name="tax_id"
                                        value={taxId}
                                        maxLength={100}
                                        placeholder="e.g. BIN-123456"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setTaxId(event.target.value)
                                        }
                                        onBlur={() => markTouched('tax_id')}
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                                <FormField
                                    id="website"
                                    label="Website"
                                    error={visibleError(
                                        'website',
                                        errors.website as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="website"
                                        name="website"
                                        value={website}
                                        maxLength={500}
                                        placeholder="e.g. supplier.com"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setWebsite(event.target.value)
                                        }
                                        onBlur={() => markTouched('website')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <FormField
                                id="branch_id"
                                label="Branch"
                                error={visibleError(
                                    'branch_id',
                                    errors.branch_id as string | undefined,
                                )}
                                hint="Optional home branch for this supplier."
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
                                    <option value="">No branch</option>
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
                        </FormSection>

                        <FormSection
                            title="Address"
                            description="Physical location of the supplier."
                            icon={<MapPin className="size-4" />}
                        >
                            <FormField id="address_line" label="Street Address">
                                <Input
                                    id="address_line"
                                    name="address_line"
                                    value={addressLine}
                                    maxLength={500}
                                    placeholder="e.g. House 12, Road 5, Kawran Bazar"
                                    autoComplete="off"
                                    onChange={(event) =>
                                        setAddressLine(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </FormField>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField id="address_city" label="City">
                                    <Input
                                        id="address_city"
                                        name="address_city"
                                        value={addressCity}
                                        maxLength={100}
                                        placeholder="e.g. Dhaka"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setAddressCity(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="address_state"
                                    label="State / Division"
                                >
                                    <Input
                                        id="address_state"
                                        name="address_state"
                                        value={addressState}
                                        maxLength={100}
                                        placeholder="e.g. Dhaka"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setAddressState(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="address_postal_code"
                                    label="Postal Code"
                                >
                                    <Input
                                        id="address_postal_code"
                                        name="address_postal_code"
                                        value={addressPostal}
                                        maxLength={20}
                                        placeholder="e.g. 1215"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setAddressPostal(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField id="address_country" label="Country">
                                    <Input
                                        id="address_country"
                                        name="address_country"
                                        value={addressCountry}
                                        maxLength={100}
                                        placeholder="e.g. Bangladesh"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setAddressCountry(
                                                event.target.value,
                                            )
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Commercial Terms"
                            description="Balances, credit and ordering terms."
                            icon={<Building2 className="size-4" />}
                        >
                            {!isEdit && (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <FormField
                                        id="opening_balance"
                                        label="Opening Balance"
                                        error={visibleError(
                                            'opening_balance',
                                            errors.opening_balance as
                                                | string
                                                | undefined,
                                        )}
                                        hint="Payable carried into the system. Creates a ledger entry."
                                    >
                                        <Input
                                            id="opening_balance"
                                            name="opening_balance"
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={openingBalance}
                                            inputMode="decimal"
                                            aria-invalid={
                                                !!visibleError(
                                                    'opening_balance',
                                                    errors.opening_balance as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                            onChange={(event) =>
                                                setOpeningBalance(
                                                    event.target.value,
                                                )
                                            }
                                            onBlur={() =>
                                                markTouched('opening_balance')
                                            }
                                            className="h-9"
                                        />
                                    </FormField>
                                    <FormField
                                        id="opening_balance_date"
                                        label="Opening Balance Date"
                                        error={visibleError(
                                            'opening_balance_date',
                                            errors.opening_balance_date as
                                                | string
                                                | undefined,
                                        )}
                                    >
                                        <DatePicker
                                            id="opening_balance_date"
                                            name="opening_balance_date"
                                            value={openingDate}
                                            onChange={setOpeningDate}
                                            onBlur={() =>
                                                markTouched(
                                                    'opening_balance_date',
                                                )
                                            }
                                            ariaInvalid={
                                                !!visibleError(
                                                    'opening_balance_date',
                                                    errors.opening_balance_date as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                        />
                                    </FormField>
                                </div>
                            )}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="credit_limit"
                                    label="Credit Limit"
                                    error={visibleError(
                                        'credit_limit',
                                        errors.credit_limit as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="credit_limit"
                                        name="credit_limit"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={creditLimit}
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'credit_limit',
                                                errors.credit_limit as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setCreditLimit(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('credit_limit')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="minimum_order_amount"
                                    label="Minimum Order Amount"
                                    error={visibleError(
                                        'minimum_order_amount',
                                        errors.minimum_order_amount as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="minimum_order_amount"
                                        name="minimum_order_amount"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={minimumOrder}
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'minimum_order_amount',
                                                errors.minimum_order_amount as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setMinimumOrder(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('minimum_order_amount')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="payment_terms_days"
                                    label="Payment Terms (Days)"
                                    error={visibleError(
                                        'payment_terms_days',
                                        errors.payment_terms_days as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="payment_terms_days"
                                        name="payment_terms_days"
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={paymentTerms}
                                        inputMode="numeric"
                                        onChange={(event) =>
                                            setPaymentTerms(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('payment_terms_days')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="lead_time_days"
                                    label="Lead Time (Days)"
                                    error={visibleError(
                                        'lead_time_days',
                                        errors.lead_time_days as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="lead_time_days"
                                        name="lead_time_days"
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={leadTime}
                                        inputMode="numeric"
                                        onChange={(event) =>
                                            setLeadTime(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('lead_time_days')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Bank & Payment"
                            description="Payout details and preferred payment method."
                            icon={<Landmark className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField id="bank_name" label="Bank Name">
                                    <Input
                                        id="bank_name"
                                        name="bank_name"
                                        value={bankName}
                                        maxLength={255}
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setBankName(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="payment_method_preference"
                                    label="Preferred Payment Method"
                                    error={visibleError(
                                        'payment_method_preference',
                                        errors.payment_method_preference as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <select
                                        id="payment_method_preference"
                                        name="payment_method_preference"
                                        value={paymentMethod}
                                        onChange={(event) => {
                                            setPaymentMethod(
                                                event.target.value,
                                            );
                                            markTouched(
                                                'payment_method_preference',
                                            );
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="">Not set</option>
                                        <option value="cash">Cash</option>
                                        <option value="bank">
                                            Bank Transfer
                                        </option>
                                        <option value="mobile">
                                            Mobile Banking
                                        </option>
                                        <option value="card">Card</option>
                                        <option value="credit">Credit</option>
                                    </select>
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="bank_account_number"
                                    label="Account Number"
                                >
                                    <Input
                                        id="bank_account_number"
                                        name="bank_account_number"
                                        value={bankAccount}
                                        maxLength={100}
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setBankAccount(event.target.value)
                                        }
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                                <FormField
                                    id="bank_routing_number"
                                    label="Routing Number"
                                >
                                    <Input
                                        id="bank_routing_number"
                                        name="bank_routing_number"
                                        value={bankRouting}
                                        maxLength={100}
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setBankRouting(event.target.value)
                                        }
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Status & Notes"
                            description="Availability and internal notes."
                            icon={<Settings2 className="size-4" />}
                        >
                            <FormField id="notes" label="Notes">
                                <textarea
                                    id="notes"
                                    name="notes"
                                    value={notes}
                                    maxLength={2000}
                                    rows={3}
                                    placeholder="Internal notes about this supplier..."
                                    onChange={(event) =>
                                        setNotes(event.target.value)
                                    }
                                    className="border-input focus-visible:ring-ring min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2"
                                />
                            </FormField>
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Supplier"
                                    description="Inactive suppliers are hidden from new purchase assignments."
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
                                        : 'Creating Supplier...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Supplier'}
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
