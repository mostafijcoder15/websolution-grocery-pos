import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Clock3,
    LoaderCircle,
    MapPin,
    ReceiptText,
    Store,
    TriangleAlert,
    Users,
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
import { DatePicker } from '@/components/date-picker';
import { cn } from '@/lib/utils';
import type { Branch, BranchCompany, BranchManager } from '@/types/branch';

const DAYS = [
    { key: 'monday', label: 'Monday' },
    { key: 'tuesday', label: 'Tuesday' },
    { key: 'wednesday', label: 'Wednesday' },
    { key: 'thursday', label: 'Thursday' },
    { key: 'friday', label: 'Friday' },
    { key: 'saturday', label: 'Saturday' },
    { key: 'sunday', label: 'Sunday' },
] as const;

type DayKey = (typeof DAYS)[number]['key'];

type DayState = { is_open: boolean; open: string; close: string };

type HoursState = Record<DayKey, DayState>;

function initialHours(branch?: Branch): HoursState {
    const source = (branch?.opening_hours ?? {}) as Record<
        string,
        | { is_open?: boolean; open?: string | null; close?: string | null }
        | undefined
    >;
    return Object.fromEntries(
        DAYS.map(({ key }) => {
            const day = source[key];
            return [
                key,
                {
                    is_open: day?.is_open ?? false,
                    open: day?.open ?? '',
                    close: day?.close ?? '',
                } satisfies DayState,
            ];
        }),
    ) as HoursState;
}

function validateName(value: string): string | undefined {
    const name = value.trim();
    if (name === '') {
        return 'Branch name is required.';
    }
    if (name.length < 2) {
        return 'Branch name must be at least 2 characters.';
    }
    if (name.length > 150) {
        return 'Branch name must not exceed 150 characters.';
    }
    return undefined;
}

function validateCode(value: string): string | undefined {
    const code = value.trim();
    if (code === '') {
        return 'Branch code is required.';
    }
    if (code.length > 50) {
        return 'Branch code must not exceed 50 characters.';
    }
    if (!/^[A-Z0-9_-]+$/i.test(code)) {
        return 'Use only letters, numbers, hyphens and underscores.';
    }
    return undefined;
}

function validatePhone(value: string): string | undefined {
    const phone = value.trim();
    if (phone === '') {
        return undefined;
    }
    if (phone.length < 6) {
        return 'Please enter a valid phone number.';
    }
    if (phone.length > 30) {
        return 'Phone number must not exceed 30 characters.';
    }
    if (!/^[+\d][\d\s\-().]*$/.test(phone)) {
        return 'Please enter a valid phone number.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'code',
    'company_id',
    'manager_id',
    'phone',
    'tax_registration_number',
    'addr_line1',
    'addr_city',
    'addr_country',
    'is_main',
    'is_active',
    'latitude',
    'longitude',
    ...DAYS.flatMap(({ key }) => [
        `opening_hours.${key}.open`,
        `opening_hours.${key}.close`,
    ]),
];

export function BranchForm({
    branch,
    companies,
    managers,
    hasMainBranch = false,
}: {
    branch?: Branch;
    companies: BranchCompany[];
    managers: BranchManager[];
    hasMainBranch?: boolean;
}) {
    const isEdit = branch !== undefined;
    const action = isEdit ? `/admin/branches/${branch.id}` : '/admin/branches';

    const [name, setName] = useState(branch?.name ?? '');
    const [code, setCode] = useState(branch?.code ?? '');
    const [isMain, setIsMain] = useState(branch?.is_main ?? false);
    const [isActive, setIsActive] = useState(branch?.is_active ?? true);
    const [managerId, setManagerId] = useState(
        branch?.manager_id ? String(branch.manager_id) : '',
    );
    const [phone, setPhone] = useState(branch?.phone ?? '');
    const [taxNumber, setTaxNumber] = useState(
        branch?.tax_registration_number ?? '',
    );
    const [line1, setLine1] = useState(branch?.address ?? '');
    const [line2, setLine2] = useState('');
    const [city, setCity] = useState('');
    const [stateName, setStateName] = useState('');
    const [postal, setPostal] = useState('');
    const [country, setCountry] = useState('Bangladesh');
    const [latitude, setLatitude] = useState(branch?.latitude ?? '');
    const [longitude, setLongitude] = useState(branch?.longitude ?? '');
    const [hours, setHours] = useState<HoursState>(() => initialHours(branch));

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);
    const [showMainNotice, setShowMainNotice] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: branch?.name ?? '',
            code: branch?.code ?? '',
            isMain: branch?.is_main ?? false,
            isActive: branch?.is_active ?? true,
            managerId: branch?.manager_id ? String(branch.manager_id) : '',
            phone: branch?.phone ?? '',
            taxNumber: branch?.tax_registration_number ?? '',
            line1: branch?.address ?? '',
            line2: '',
            city: '',
            stateName: '',
            postal: '',
            country: 'Bangladesh',
            latitude: branch?.latitude ?? '',
            longitude: branch?.longitude ?? '',
            hours: initialHours(branch),
        }),
    );

    const composedAddress = useMemo(() => {
        const locality = [stateName.trim(), postal.trim()]
            .filter(Boolean)
            .join(' ');
        return [
            line1.trim(),
            line2.trim(),
            city.trim(),
            locality,
            country.trim(),
        ]
            .filter(Boolean)
            .join(', ');
    }, [line1, line2, city, stateName, postal, country]);

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                code,
                isMain,
                isActive,
                managerId,
                phone,
                taxNumber,
                line1,
                line2,
                city,
                stateName,
                postal,
                country,
                latitude,
                longitude,
                hours,
            }),
        [
            name,
            code,
            isMain,
            isActive,
            managerId,
            phone,
            taxNumber,
            line1,
            line2,
            city,
            stateName,
            postal,
            country,
            latitude,
            longitude,
            hours,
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
        const codeError = validateCode(code);
        if (codeError) {
            result.code = codeError;
        }
        const phoneError = validatePhone(phone);
        if (phoneError) {
            result.phone = phoneError;
        }
        if (taxNumber.trim().length > 100) {
            result.tax_registration_number =
                'Tax registration number must not exceed 100 characters.';
        }
        const addressStarted =
            line1.trim() !== '' ||
            line2.trim() !== '' ||
            city.trim() !== '' ||
            stateName.trim() !== '' ||
            postal.trim() !== '' ||
            country.trim() !== 'Bangladesh' ||
            country.trim() === '';
        if (addressStarted) {
            if (line1.trim() === '') {
                result.addr_line1 = 'Address line 1 is required.';
            }
            if (city.trim() === '') {
                result.addr_city = 'City is required.';
            }
            if (country.trim() === '') {
                result.addr_country = 'Country is required.';
            }
        }
        if (isMain && !isActive) {
            result.is_active = 'A main branch must be active.';
        }
        if (
            latitude.trim() !== '' &&
            (Number.isNaN(Number(latitude)) ||
                Number(latitude) < -90 ||
                Number(latitude) > 90)
        ) {
            result.latitude = 'Latitude must be between -90 and 90.';
        }
        if (
            longitude.trim() !== '' &&
            (Number.isNaN(Number(longitude)) ||
                Number(longitude) < -180 ||
                Number(longitude) > 180)
        ) {
            result.longitude = 'Longitude must be between -180 and 180.';
        }
        for (const { key } of DAYS) {
            const day = hours[key];
            if (!day.is_open) {
                continue;
            }
            if (day.open === '') {
                result[`opening_hours.${key}.open`] =
                    'Opening time is required.';
            }
            if (day.close === '') {
                result[`opening_hours.${key}.close`] =
                    'Closing time is required.';
            }
            if (day.open !== '' && day.close !== '' && day.close <= day.open) {
                result[`opening_hours.${key}.close`] =
                    'Closing time must be after opening time.';
            }
        }
        return result;
    }, [
        name,
        code,
        phone,
        taxNumber,
        line1,
        line2,
        city,
        stateName,
        postal,
        country,
        isMain,
        isActive,
        latitude,
        longitude,
        hours,
    ]);

    const markTouched = (key: string): void => {
        setTouched((previous) =>
            previous[key] ? previous : { ...previous, [key]: true },
        );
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
            // Allow the form's own POST/PATCH submission through.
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

    const managerOptions = useMemo(
        () =>
            managers.map((manager) => ({
                value: String(manager.id),
                label: `${manager.name}${manager.email ? ` · ${manager.email}` : ''}`,
            })),
        [managers],
    );

    const setDay = (key: DayKey, patch: Partial<DayState>): void => {
        setHours((previous) => ({
            ...previous,
            [key]: { ...previous[key], ...patch },
        }));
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
        if (!isDirty) {
            router.visit('/admin/branches');
            return;
        }
        pendingUrlRef.current = '/admin/branches';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/admin/branches');
    };

    const handleMainToggle = (next: boolean): void => {
        setIsMain(next);
        markTouched('is_main');
        if (next && hasMainBranch && (branch?.is_main ?? false) === false) {
            setShowMainNotice(true);
        }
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
                                Branch Management
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Branch' : 'Create Branch'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update branch details, management, location and operating hours.'
                                    : 'Add a new operating branch and configure its management, contact, location, and business details.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/admin/branches">
                                <ArrowLeft className="size-4" />
                                Back to Branches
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
                            description="Identify this branch and control its operating state."
                            icon={<Store className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Branch Name"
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
                                        maxLength={150}
                                        placeholder="e.g. Dhanmondi Branch"
                                        autoComplete="organization"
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
                                    label="Branch Code"
                                    required
                                    error={visibleError(
                                        'code',
                                        errors.code as string | undefined,
                                    )}
                                    hint="Unique within the company. Letters, numbers, - and _ only."
                                >
                                    <Input
                                        id="code"
                                        name="code"
                                        value={code}
                                        maxLength={50}
                                        placeholder="e.g. DHK-001"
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
                                            setCode(
                                                event.target.value
                                                    .toUpperCase()
                                                    .replace(/[^A-Z0-9_-]/g, '')
                                                    .slice(0, 50),
                                            )
                                        }
                                        onBlur={() => markTouched('code')}
                                        className="h-9 font-mono uppercase"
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

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <ToggleSwitch
                                        id="is_main"
                                        label="Main Branch"
                                        description="Set this as the primary branch for the company."
                                        checked={isMain}
                                        onChange={handleMainToggle}
                                    />
                                    <input
                                        type="hidden"
                                        name="is_main"
                                        value={isMain ? '1' : '0'}
                                    />
                                    {visibleError(
                                        'is_main',
                                        errors.is_main as string | undefined,
                                    ) && (
                                        <p className="mt-1 text-xs leading-4 text-red-600">
                                            {visibleError(
                                                'is_main',
                                                errors.is_main as
                                                    | string
                                                    | undefined,
                                            )}
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <ToggleSwitch
                                        id="is_active"
                                        label="Active Branch"
                                        description="Inactive branches cannot be used for normal POS operations."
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
                                            {visibleError(
                                                'is_active',
                                                errors.is_active as
                                                    | string
                                                    | undefined,
                                            )}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Management & Contact"
                            description="Assign an authorized manager and branch contact details."
                            icon={<Users className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="manager_id"
                                    label="Branch Manager"
                                    error={visibleError(
                                        'manager_id',
                                        errors.manager_id as string | undefined,
                                    )}
                                    hint="Only users from your company are listed."
                                >
                                    <SearchableCombobox
                                        id="manager_id"
                                        name="manager_id"
                                        value={managerId}
                                        onChange={(next) => {
                                            setManagerId(next);
                                            markTouched('manager_id');
                                        }}
                                        options={managerOptions}
                                        placeholder="No manager assigned"
                                        searchPlaceholder="Search manager..."
                                        emptyText="No managers found."
                                        clearLabel="No manager assigned"
                                        ariaInvalid={
                                            !!visibleError(
                                                'manager_id',
                                                errors.manager_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="phone"
                                    label="Phone"
                                    error={visibleError(
                                        'phone',
                                        errors.phone as string | undefined,
                                    )}
                                    hint="Optional · e.g. 017XXXXXXXX or +88017XXXXXXXX"
                                >
                                    <Input
                                        id="phone"
                                        name="phone"
                                        type="tel"
                                        value={phone}
                                        maxLength={30}
                                        placeholder="+8801XXXXXXXXX"
                                        autoComplete="tel"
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
                                        onBlur={() => {
                                            setPhone((value) => value.trim());
                                            markTouched('phone');
                                        }}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Address"
                            description="Used on receipts and for locating the branch."
                            icon={<MapPin className="size-4" />}
                        >
                            <FormField
                                id="addr_line1"
                                label="Address Line 1"
                                required
                                error={visibleError(
                                    'addr_line1',
                                    errors.address as string | undefined,
                                )}
                            >
                                <Input
                                    id="addr_line1"
                                    value={line1}
                                    placeholder="e.g. House 12, Road 5, Dhanmondi"
                                    autoComplete="street-address"
                                    aria-invalid={
                                        !!visibleError(
                                            'addr_line1',
                                            errors.address as
                                                | string
                                                | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        setLine1(event.target.value)
                                    }
                                    onBlur={() => markTouched('addr_line1')}
                                    className="h-9"
                                />
                            </FormField>
                            <FormField id="addr_line2" label="Address Line 2">
                                <Input
                                    id="addr_line2"
                                    value={line2}
                                    placeholder="Optional · e.g. Level 3, Block C"
                                    onChange={(event) =>
                                        setLine2(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </FormField>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="addr_city"
                                    label="City"
                                    required
                                    error={visibleError('addr_city')}
                                >
                                    <Input
                                        id="addr_city"
                                        value={city}
                                        placeholder="e.g. Dhaka"
                                        autoComplete="address-level2"
                                        aria-invalid={
                                            !!visibleError('addr_city')
                                        }
                                        onChange={(event) =>
                                            setCity(event.target.value)
                                        }
                                        onBlur={() => markTouched('addr_city')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="addr_state"
                                    label="State / Division"
                                >
                                    <Input
                                        id="addr_state"
                                        value={stateName}
                                        placeholder="e.g. Dhaka"
                                        autoComplete="address-level1"
                                        onChange={(event) =>
                                            setStateName(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField id="addr_postal" label="Postal Code">
                                    <Input
                                        id="addr_postal"
                                        value={postal}
                                        placeholder="e.g. 1205"
                                        autoComplete="postal-code"
                                        inputMode="numeric"
                                        onChange={(event) =>
                                            setPostal(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="addr_country"
                                    label="Country"
                                    required
                                    error={visibleError('addr_country')}
                                >
                                    <Input
                                        id="addr_country"
                                        value={country}
                                        placeholder="e.g. Bangladesh"
                                        autoComplete="country-name"
                                        aria-invalid={
                                            !!visibleError('addr_country')
                                        }
                                        onChange={(event) =>
                                            setCountry(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('addr_country')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="latitude"
                                    label="Latitude"
                                    error={visibleError(
                                        'latitude',
                                        errors.latitude as string | undefined,
                                    )}
                                    hint="Optional · -90 to 90"
                                >
                                    <Input
                                        id="latitude"
                                        name="latitude"
                                        type="number"
                                        step="0.0000001"
                                        min="-90"
                                        max="90"
                                        value={latitude}
                                        placeholder="e.g. 23.8103"
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'latitude',
                                                errors.latitude as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setLatitude(event.target.value)
                                        }
                                        onBlur={() => markTouched('latitude')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="longitude"
                                    label="Longitude"
                                    error={visibleError(
                                        'longitude',
                                        errors.longitude as string | undefined,
                                    )}
                                    hint="Optional · -180 to 180"
                                >
                                    <Input
                                        id="longitude"
                                        name="longitude"
                                        type="number"
                                        step="0.0000001"
                                        min="-180"
                                        max="180"
                                        value={longitude}
                                        placeholder="e.g. 90.4125"
                                        inputMode="decimal"
                                        aria-invalid={
                                            !!visibleError(
                                                'longitude',
                                                errors.longitude as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setLongitude(event.target.value)
                                        }
                                        onBlur={() => markTouched('longitude')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <input
                                type="hidden"
                                name="address"
                                value={composedAddress}
                            />
                        </FormSection>

                        <FormSection
                            title="Business Information"
                            description="Optional tax details used for invoices and compliance."
                            icon={<ReceiptText className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="tax_registration_number"
                                    label="Tax Registration Number"
                                    error={visibleError(
                                        'tax_registration_number',
                                        errors.tax_registration_number as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Optional · e.g. BIN-123456789"
                                >
                                    <Input
                                        id="tax_registration_number"
                                        name="tax_registration_number"
                                        value={taxNumber}
                                        maxLength={100}
                                        placeholder="e.g. BIN-123456789"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'tax_registration_number',
                                                errors.tax_registration_number as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setTaxNumber(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched(
                                                'tax_registration_number',
                                            )
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Operating Hours"
                            description="Weekly schedule in 24-hour format. Switch a day off for closed days."
                            icon={<Clock3 className="size-4" />}
                        >
                            <div className="grid gap-2.5">
                                {DAYS.map(({ key, label }) => {
                                    const day = hours[key];
                                    const openId = `opening_hours-${key}-open`;
                                    const closeId = `opening_hours-${key}-close`;
                                    const openError = visibleError(
                                        `opening_hours.${key}.open`,
                                        errors[`opening_hours.${key}.open`] as
                                            | string
                                            | undefined,
                                    );
                                    const closeError = visibleError(
                                        `opening_hours.${key}.close`,
                                        errors[`opening_hours.${key}.close`] as
                                            | string
                                            | undefined,
                                    );
                                    return (
                                        <div
                                            key={key}
                                            className={cn(
                                                'rounded-lg border p-3 transition-colors',
                                                day.is_open
                                                    ? 'border-slate-200 bg-white'
                                                    : 'border-slate-100 bg-slate-50/60',
                                            )}
                                        >
                                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                                <button
                                                    type="button"
                                                    aria-pressed={day.is_open}
                                                    aria-label={`${label} open`}
                                                    onClick={() => {
                                                        setDay(key, {
                                                            is_open:
                                                                !day.is_open,
                                                        });
                                                        markTouched(
                                                            `opening_hours.${key}.open`,
                                                        );
                                                    }}
                                                    className="flex shrink-0 items-center gap-2.5 sm:w-36"
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        className={cn(
                                                            'relative h-[20px] w-9 shrink-0 rounded-full transition-colors',
                                                            day.is_open
                                                                ? 'bg-[#1e3a5f]'
                                                                : 'bg-slate-300',
                                                        )}
                                                    >
                                                        <span
                                                            className={cn(
                                                                'absolute top-[2px] left-[2px] size-4 rounded-full bg-white shadow transition-transform',
                                                                day.is_open &&
                                                                    'translate-x-4',
                                                            )}
                                                        />
                                                    </span>
                                                    <span className="text-sm font-medium text-slate-700">
                                                        {label}
                                                    </span>
                                                </button>
                                                <div className="grid flex-1 grid-cols-2 gap-3">
                                                    <div>
                                                        <label
                                                            htmlFor={openId}
                                                            className="mb-1 block text-xs text-slate-500"
                                                        >
                                                            Opens
                                                        </label>
                                                        <DatePicker
                                                            id={openId}
                                                            name={`opening_hours[${key}][open]`}
                                                            mode="time"
                                                            value={day.open}
                                                            disabled={
                                                                !day.is_open
                                                            }
                                                            ariaInvalid={
                                                                !!openError
                                                            }
                                                            onChange={(value) =>
                                                                setDay(key, {
                                                                    open: value,
                                                                })
                                                            }
                                                            onBlur={() =>
                                                                markTouched(
                                                                    `opening_hours.${key}.open`,
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                    <div>
                                                        <label
                                                            htmlFor={closeId}
                                                            className="mb-1 block text-xs text-slate-500"
                                                        >
                                                            Closes
                                                        </label>
                                                        <DatePicker
                                                            id={closeId}
                                                            name={`opening_hours[${key}][close]`}
                                                            mode="time"
                                                            value={day.close}
                                                            disabled={
                                                                !day.is_open
                                                            }
                                                            ariaInvalid={
                                                                !!closeError
                                                            }
                                                            onChange={(value) =>
                                                                setDay(key, {
                                                                    close: value,
                                                                })
                                                            }
                                                            onBlur={() =>
                                                                markTouched(
                                                                    `opening_hours.${key}.close`,
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                                <input
                                                    type="hidden"
                                                    name={`opening_hours[${key}][is_open]`}
                                                    value={
                                                        day.is_open ? '1' : '0'
                                                    }
                                                />
                                            </div>
                                            {(openError || closeError) && (
                                                <p className="mt-2 text-xs leading-4 text-red-600">
                                                    {openError ?? closeError}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </FormSection>
                    </div>

                    <div className="mt-4 flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-500">
                            All required fields are marked with{' '}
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
                                        ? 'Updating Branch...'
                                        : 'Creating Branch...'
                                    : isEdit
                                      ? 'Update Branch'
                                      : 'Create Branch'}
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
                        open={showMainNotice}
                        onOpenChange={setShowMainNotice}
                    >
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Replace main branch?</DialogTitle>
                                <DialogDescription>
                                    Another main branch already exists for this
                                    company. Saving this branch as main will
                                    replace it as the primary branch.
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setIsMain(false);
                                        setShowMainNotice(false);
                                    }}
                                >
                                    Keep current
                                </Button>
                                <Button
                                    type="button"
                                    onClick={() => setShowMainNotice(false)}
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
