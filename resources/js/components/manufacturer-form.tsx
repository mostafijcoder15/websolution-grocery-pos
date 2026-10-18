import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Factory,
    LoaderCircle,
    MapPin,
    Phone,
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
import type { Manufacturer, ManufacturerCompany } from '@/types/manufacturer';

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Manufacturer name is required.';
    }
    if (name.length < 2) {
        return 'Manufacturer name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Manufacturer name must not exceed 255 characters.';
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
    if (phone.length > 50) {
        return 'Phone number must not exceed 50 characters.';
    }
    return undefined;
}

function validateEmail(value: string): string | undefined {
    const email = value.trim();
    if (email === '') {
        return undefined;
    }
    if (email.length > 255) {
        return 'Email must not exceed 255 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return 'Please enter a valid email address.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'contact_person',
    'phone',
    'email',
    'website',
    'address',
    'city',
    'state',
    'postal_code',
    'country',
    'company_id',
    'is_active',
];

export function ManufacturerForm({
    manufacturer,
    companies,
    companyName,
}: {
    manufacturer?: Manufacturer;
    companies: ManufacturerCompany[];
    companyName: string | null;
}) {
    const isEdit = manufacturer !== undefined;
    const action = isEdit
        ? `/manufacturers/${manufacturer.id}`
        : '/manufacturers';

    const [name, setName] = useState(manufacturer?.name ?? '');
    const [contactPerson, setContactPerson] = useState(
        manufacturer?.contact_person ?? '',
    );
    const [phone, setPhone] = useState(manufacturer?.phone ?? '');
    const [email, setEmail] = useState(manufacturer?.email ?? '');
    const [website, setWebsite] = useState(manufacturer?.website ?? '');
    const [address, setAddress] = useState(manufacturer?.address ?? '');
    const [city, setCity] = useState(manufacturer?.city ?? '');
    const [state, setState] = useState(manufacturer?.state ?? '');
    const [postalCode, setPostalCode] = useState(
        manufacturer?.postal_code ?? '',
    );
    const [country, setCountry] = useState(manufacturer?.country ?? '');
    const [isActive, setIsActive] = useState(manufacturer?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: manufacturer?.name ?? '',
            contactPerson: manufacturer?.contact_person ?? '',
            phone: manufacturer?.phone ?? '',
            email: manufacturer?.email ?? '',
            website: manufacturer?.website ?? '',
            address: manufacturer?.address ?? '',
            city: manufacturer?.city ?? '',
            state: manufacturer?.state ?? '',
            postalCode: manufacturer?.postal_code ?? '',
            country: manufacturer?.country ?? '',
            isActive: manufacturer?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                contactPerson,
                phone,
                email,
                website,
                address,
                city,
                state,
                postalCode,
                country,
                isActive,
            }),
        [
            name,
            contactPerson,
            phone,
            email,
            website,
            address,
            city,
            state,
            postalCode,
            country,
            isActive,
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
        const phoneError = validatePhone(phone);
        if (phoneError) {
            result.phone = phoneError;
        }
        const emailError = validateEmail(email);
        if (emailError) {
            result.email = emailError;
        }
        return result;
    }, [name, phone, email]);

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
            router.visit('/manufacturers');
            return;
        }
        pendingUrlRef.current = '/manufacturers';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/manufacturers');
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
                                Products · Manufacturers
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit
                                    ? 'Edit Manufacturer'
                                    : 'Add Manufacturer'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update manufacturer details, contact information and address.'
                                    : 'Create a new manufacturer for your grocery products.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/manufacturers">
                                <ArrowLeft className="size-4" />
                                Back to Manufacturers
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
                            title="Manufacturer Information"
                            description="Name and availability of this manufacturer."
                            icon={<Factory className="size-4" />}
                        >
                            <FormField
                                id="name"
                                label="Manufacturer Name"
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
                                    placeholder="e.g. ABC Manufacturing"
                                    autoComplete="off"
                                    aria-invalid={
                                        !!visibleError(
                                            'name',
                                            errors.name as string | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        setName(event.target.value)
                                    }
                                    onBlur={() => markTouched('name')}
                                    className="h-9"
                                />
                            </FormField>
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Manufacturer"
                                    description="Inactive manufacturers stay in history but are hidden from new product assignments."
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
                                    This manufacturer will belong to{' '}
                                    <span className="font-semibold text-slate-700">
                                        {companyName}
                                    </span>
                                    .
                                </p>
                            )}
                        </FormSection>

                        <FormSection
                            title="Contact Information"
                            description="How to reach this manufacturer."
                            icon={<Phone className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="contact_person"
                                    label="Contact Person"
                                    error={visibleError(
                                        'contact_person',
                                        errors.contact_person as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="contact_person"
                                        name="contact_person"
                                        value={contactPerson}
                                        maxLength={255}
                                        placeholder="e.g. John Doe"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'contact_person',
                                                errors.contact_person as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setContactPerson(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('contact_person')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="phone"
                                    label="Phone"
                                    error={visibleError(
                                        'phone',
                                        errors.phone as string | undefined,
                                    )}
                                    hint="e.g. 017XXXXXXXX or +88017XXXXXXXX"
                                >
                                    <Input
                                        id="phone"
                                        name="phone"
                                        type="tel"
                                        value={phone}
                                        maxLength={50}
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
                            <div className="grid gap-4 sm:grid-cols-2">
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
                                        placeholder="e.g. info@example.com"
                                        autoComplete="email"
                                        spellCheck={false}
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
                                        onBlur={() => {
                                            setEmail((value) => value.trim());
                                            markTouched('email');
                                        }}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="website"
                                    label="Website"
                                    error={visibleError(
                                        'website',
                                        errors.website as string | undefined,
                                    )}
                                    hint="Scheme is added automatically if missing."
                                >
                                    <Input
                                        id="website"
                                        name="website"
                                        type="url"
                                        value={website}
                                        maxLength={500}
                                        placeholder="e.g. example.com"
                                        autoComplete="url"
                                        spellCheck={false}
                                        aria-invalid={
                                            !!visibleError(
                                                'website',
                                                errors.website as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setWebsite(event.target.value)
                                        }
                                        onBlur={() => {
                                            setWebsite((value) => value.trim());
                                            markTouched('website');
                                        }}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Address"
                            description="Physical location of this manufacturer."
                            icon={<MapPin className="size-4" />}
                        >
                            <FormField
                                id="address"
                                label="Address"
                                error={visibleError(
                                    'address',
                                    errors.address as string | undefined,
                                )}
                            >
                                <Input
                                    id="address"
                                    name="address"
                                    value={address}
                                    maxLength={500}
                                    placeholder="e.g. Plot 7, Industrial Area"
                                    autoComplete="street-address"
                                    aria-invalid={
                                        !!visibleError(
                                            'address',
                                            errors.address as
                                                | string
                                                | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        setAddress(event.target.value)
                                    }
                                    onBlur={() => markTouched('address')}
                                    className="h-9"
                                />
                            </FormField>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="city"
                                    label="City"
                                    error={visibleError(
                                        'city',
                                        errors.city as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="city"
                                        name="city"
                                        value={city}
                                        maxLength={100}
                                        placeholder="e.g. Gazipur"
                                        autoComplete="address-level2"
                                        aria-invalid={
                                            !!visibleError(
                                                'city',
                                                errors.city as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setCity(event.target.value)
                                        }
                                        onBlur={() => markTouched('city')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="state"
                                    label="State / Division"
                                    error={visibleError(
                                        'state',
                                        errors.state as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="state"
                                        name="state"
                                        value={state}
                                        maxLength={100}
                                        placeholder="e.g. Dhaka"
                                        autoComplete="address-level1"
                                        aria-invalid={
                                            !!visibleError(
                                                'state',
                                                errors.state as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setState(event.target.value)
                                        }
                                        onBlur={() => markTouched('state')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="postal_code"
                                    label="Postal Code"
                                    error={visibleError(
                                        'postal_code',
                                        errors.postal_code as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="postal_code"
                                        name="postal_code"
                                        value={postalCode}
                                        maxLength={20}
                                        placeholder="e.g. 1700"
                                        autoComplete="postal-code"
                                        inputMode="text"
                                        aria-invalid={
                                            !!visibleError(
                                                'postal_code',
                                                errors.postal_code as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setPostalCode(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('postal_code')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="country"
                                    label="Country"
                                    error={visibleError(
                                        'country',
                                        errors.country as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="country"
                                        name="country"
                                        value={country}
                                        maxLength={100}
                                        placeholder="e.g. Bangladesh"
                                        autoComplete="country-name"
                                        aria-invalid={
                                            !!visibleError(
                                                'country',
                                                errors.country as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setCountry(event.target.value)
                                        }
                                        onBlur={() => markTouched('country')}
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
                                        : 'Creating Manufacturer...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Manufacturer'}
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
