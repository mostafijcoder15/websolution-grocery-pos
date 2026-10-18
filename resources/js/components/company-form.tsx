import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    ImagePlus,
    LoaderCircle,
    Mail,
    MapPin,
    ReceiptText,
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
    Company,
    CompanyCurrencyOption,
} from '@/types/company';

const DATE_FORMATS = [
    'YYYY-MM-DD',
    'DD-MM-YYYY',
    'MM-DD-YYYY',
    'DD/MM/YYYY',
    'MM/DD/YYYY',
];

const MONTHS = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: new Date(2000, index).toLocaleString('en', { month: 'long' }),
}));

function slugify(value: string): string {
    return value
        .toLowerCase()
        .trim()
        .replace(/[\s_]+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 100);
}

function validateName(value: string): string | undefined {
    const name = value.trim();
    if (name === '') {
        return 'Company name is required.';
    }
    if (name.length < 2) {
        return 'Company name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Company name must not exceed 255 characters.';
    }
    return undefined;
}

function validateSlug(value: string): string | undefined {
    const slug = value.trim();
    if (slug === '') {
        return undefined;
    }
    if (slug.length > 100) {
        return 'Company code must not exceed 100 characters.';
    }
    if (!/^[A-Za-z0-9_-]+$/.test(slug)) {
        return 'Use only letters, numbers, dashes and underscores.';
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
    if (!/^\S+@\S+\.\S+$/.test(email)) {
        return 'Please enter a valid email address.';
    }
    return undefined;
}

function validateWebsite(value: string): string | undefined {
    const website = value.trim();
    if (website === '') {
        return undefined;
    }
    if (website.length > 500) {
        return 'Website must not exceed 500 characters.';
    }
    if (!/^https?:\/\/.+\..+/i.test(website)) {
        return 'Enter a valid URL, e.g. https://example.com.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'slug',
    'legal_name',
    'email',
    'phone',
    'phone_2',
    'website',
    'tax_id',
    'vat_number',
    'registration_number',
    'currency',
    'timezone',
    'date_format',
    'fiscal_year_start_month',
    'is_active',
    'logo',
    'address_line_1',
    'address_line_2',
    'city',
    'state',
    'postal_code',
    'country',
];

/** Map backend `address.*` error keys to the flat address input ids. */
function focusCompanyError(errorMap: Record<string, string | undefined>): void {
    const translated: Record<string, string | undefined> = {};
    for (const [key, message] of Object.entries(errorMap)) {
        translated[key.startsWith('address.') ? key.slice(8) : key] = message;
    }
    focusFirstError(translated, ERROR_ORDER);
}

export function CompanyForm({
    company,
    currencies,
    timezones,
}: {
    company?: Company;
    currencies: CompanyCurrencyOption[];
    timezones: string[];
}) {
    const isEdit = company !== undefined;
    const action = isEdit
        ? `/admin/company/${company.id}`
        : '/admin/company';
    const address = company?.address ?? {};

    const defaultCurrency =
        company?.currency ??
        currencies.find((currency) => currency.is_base)?.code ??
        'BDT';
    const defaultTimezone =
        company?.timezone ??
        (timezones.includes('Asia/Dhaka') ? 'Asia/Dhaka' : (timezones[0] ?? ''));

    const [name, setName] = useState(company?.name ?? '');
    const [slug, setSlug] = useState(company?.slug ?? '');
    const [slugTouched, setSlugTouched] = useState(isEdit);
    const [legalName, setLegalName] = useState(company?.legal_name ?? '');
    const [email, setEmail] = useState(company?.email ?? '');
    const [phone, setPhone] = useState(company?.phone ?? '');
    const [phone2, setPhone2] = useState(company?.phone_2 ?? '');
    const [website, setWebsite] = useState(company?.website ?? '');
    const [taxId, setTaxId] = useState(company?.tax_id ?? '');
    const [vatNumber, setVatNumber] = useState(company?.vat_number ?? '');
    const [regNumber, setRegNumber] = useState(
        company?.registration_number ?? '',
    );
    const [currency, setCurrency] = useState(defaultCurrency);
    const [timezone, setTimezone] = useState(defaultTimezone);
    const [dateFormat, setDateFormat] = useState(
        company?.date_format ?? 'YYYY-MM-DD',
    );
    const [fiscalMonth, setFiscalMonth] = useState(
        String(company?.fiscal_year_start_month ?? 1),
    );
    const [isActive, setIsActive] = useState(company?.is_active ?? true);
    const [line1, setLine1] = useState(address.address_line_1 ?? '');
    const [line2, setLine2] = useState(address.address_line_2 ?? '');
    const [city, setCity] = useState(address.city ?? '');
    const [stateName, setStateName] = useState(address.state ?? '');
    const [postal, setPostal] = useState(address.postal_code ?? '');
    const [country, setCountry] = useState(address.country ?? 'Bangladesh');
    const [logoPreview, setLogoPreview] = useState<string | null>(
        company?.logo ? `/storage/${company.logo}` : null,
    );
    const [logoName, setLogoName] = useState('');
    const [logoChanged, setLogoChanged] = useState(false);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: company?.name ?? '',
            slug: company?.slug ?? '',
            legalName: company?.legal_name ?? '',
            email: company?.email ?? '',
            phone: company?.phone ?? '',
            phone2: company?.phone_2 ?? '',
            website: company?.website ?? '',
            taxId: company?.tax_id ?? '',
            vatNumber: company?.vat_number ?? '',
            regNumber: company?.registration_number ?? '',
            currency: defaultCurrency,
            timezone: defaultTimezone,
            dateFormat: company?.date_format ?? 'YYYY-MM-DD',
            fiscalMonth: String(company?.fiscal_year_start_month ?? 1),
            isActive: company?.is_active ?? true,
            line1: address.address_line_1 ?? '',
            line2: address.address_line_2 ?? '',
            city: address.city ?? '',
            stateName: address.state ?? '',
            postal: address.postal_code ?? '',
            country: address.country ?? 'Bangladesh',
            logoChanged: false,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                slug,
                legalName,
                email,
                phone,
                phone2,
                website,
                taxId,
                vatNumber,
                regNumber,
                currency,
                timezone,
                dateFormat,
                fiscalMonth,
                isActive,
                line1,
                line2,
                city,
                stateName,
                postal,
                country,
                logoChanged,
            }),
        [
            name,
            slug,
            legalName,
            email,
            phone,
            phone2,
            website,
            taxId,
            vatNumber,
            regNumber,
            currency,
            timezone,
            dateFormat,
            fiscalMonth,
            isActive,
            line1,
            line2,
            city,
            stateName,
            postal,
            country,
            logoChanged,
        ],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const put = (key: string, message: string | undefined): void => {
            if (message) {
                result[key] = message;
            }
        };
        put('name', validateName(name));
        put('slug', validateSlug(slug));
        put('email', validateEmail(email));
        put('phone', validatePhone(phone));
        put('phone_2', validatePhone(phone2));
        put('website', validateWebsite(website));
        if (legalName.trim().length > 255) {
            result.legal_name = 'Legal name must not exceed 255 characters.';
        }
        if (taxId.trim().length > 100) {
            result.tax_id = 'Tax ID must not exceed 100 characters.';
        }
        if (vatNumber.trim().length > 100) {
            result.vat_number = 'VAT number must not exceed 100 characters.';
        }
        if (regNumber.trim().length > 100) {
            result.registration_number =
                'Registration number must not exceed 100 characters.';
        }
        if (currency.trim() === '') {
            result.currency = 'Currency is required.';
        }
        if (timezone.trim() === '') {
            result.timezone = 'Timezone is required.';
        }
        return result;
    }, [
        name,
        slug,
        email,
        phone,
        phone2,
        website,
        legalName,
        taxId,
        vatNumber,
        regNumber,
        currency,
        timezone,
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

    useEffect(
        () => () => {
            setLogoPreview((current) => {
                if (current?.startsWith('blob:')) {
                    URL.revokeObjectURL(current);
                }
                return current;
            });
        },
        [],
    );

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

    const currencyOptions = useMemo(
        () =>
            currencies.map((item) => ({
                value: item.code,
                label: `${item.code} — ${item.name}`,
            })),
        [currencies],
    );

    const timezoneOptions = useMemo(
        () => timezones.map((zone) => ({ value: zone, label: zone })),
        [timezones],
    );

    const previewLogo = (file: File | undefined): void => {
        if (!file) {
            return;
        }
        setLogoPreview((current) => {
            if (current?.startsWith('blob:')) {
                URL.revokeObjectURL(current);
            }
            return URL.createObjectURL(file);
        });
        setLogoName(file.name);
        setLogoChanged(true);
        markTouched('logo');
    };

    const validateLogo = (form: HTMLFormElement): string | undefined => {
        const logo = new FormData(form).get('logo');
        if (logo instanceof File && logo.size > 0) {
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(logo.type)) {
                return 'Logo must be JPG, PNG or WEBP.';
            }
            if (logo.size > 2 * 1024 * 1024) {
                return 'Logo must be 2MB or smaller.';
            }
        }
        return undefined;
    };

    const handleSubmitClick = (
        event: ReactMouseEvent<HTMLButtonElement>,
        form: HTMLFormElement | null,
    ): void => {
        const merged = { ...clientErrors };
        const logoError = form ? validateLogo(form) : undefined;
        if (logoError) {
            merged.logo = logoError;
        }
        if (Object.keys(merged).length > 0) {
            event.preventDefault();
            event.stopPropagation();
            setShowAllErrors(true);
            toast.error('Please fix the highlighted fields.');
            focusCompanyError(merged);
            return;
        }
        submitAttemptedRef.current = true;
    };

    const handleCancel = (): void => {
        if (!isDirty) {
            router.visit('/admin/company');
            return;
        }
        pendingUrlRef.current = '/admin/company';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/admin/company');
    };

    const suggestSlug = (): void => {
        if (!isEdit && !slugTouched && slug.trim() === '' && name.trim() !== '') {
            setSlug(slugify(name));
        }
        markTouched('name');
    };

    return (
        <Form
            action={action}
            method={isEdit ? 'patch' : 'post'}
            encType="multipart/form-data"
            noValidate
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
                                focusCompanyError(serverErrors);
                            }
                        }}
                    />

                    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                                Company Management
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Company' : 'Create Company'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update company information and operational settings.'
                                    : 'Create and configure a company for your Grocery POS operations.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/admin/company">
                                <ArrowLeft className="size-4" />
                                Back to Companies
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
                            title="Company Information"
                            description="Core identity, branding and operating status."
                            icon={<Building2 className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Company Name"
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
                                        placeholder="e.g. ABC Grocery Limited"
                                        autoComplete="organization"
                                        aria-invalid={!!visibleError('name', errors.name as string | undefined)}
                                        onChange={(event) =>
                                            setName(event.target.value)
                                        }
                                        onBlur={suggestSlug}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="slug"
                                    label="Company Code"
                                    error={visibleError(
                                        'slug',
                                        errors.slug as string | undefined,
                                    )}
                                    hint={
                                        isEdit
                                            ? 'Unique code · must stay unique across companies.'
                                            : 'Unique code · leave blank to generate from the name.'
                                    }
                                >
                                    <Input
                                        id="slug"
                                        name="slug"
                                        value={slug}
                                        maxLength={100}
                                        placeholder="e.g. abc-grocery"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('slug', errors.slug as string | undefined)}
                                        onChange={(event) => {
                                            setSlug(
                                                event.target.value
                                                    .toLowerCase()
                                                    .replace(/[^a-z0-9_-]/g, '')
                                                    .slice(0, 100),
                                            );
                                            setSlugTouched(true);
                                        }}
                                        onBlur={() => markTouched('slug')}
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            </div>
                            <FormField
                                id="legal_name"
                                label="Legal Name"
                                error={visibleError(
                                    'legal_name',
                                    errors.legal_name as string | undefined,
                                )}
                                hint="Registered legal name, if different from the display name."
                            >
                                <Input
                                    id="legal_name"
                                    name="legal_name"
                                    value={legalName}
                                    maxLength={255}
                                    placeholder="e.g. ABC Grocery Limited"
                                    autoComplete="organization"
                                    aria-invalid={!!visibleError('legal_name', errors.legal_name as string | undefined)}
                                    onChange={(event) =>
                                        setLegalName(event.target.value)
                                    }
                                    onBlur={() => markTouched('legal_name')}
                                    className="h-9"
                                />
                            </FormField>
                            <FormField
                                id="logo"
                                label="Company Logo"
                                error={visibleError(
                                    'logo',
                                    errors.logo as string | undefined,
                                )}
                                hint="PNG, JPG or WEBP · Maximum 2MB"
                            >
                                <label
                                    htmlFor="logo"
                                    className={cn(
                                        'group flex min-h-24 cursor-pointer items-center gap-3 rounded-lg border border-dashed bg-[#f8fafc] px-4 transition-colors hover:border-[#1e3a5f] hover:bg-[#f1f5f9]',
                                        visibleError('logo', errors.logo as string | undefined)
                                            ? 'border-red-400 bg-red-50/40'
                                            : 'border-[#b9c9da]',
                                    )}
                                >
                                    {logoPreview ? (
                                        <img
                                            src={logoPreview}
                                            alt="Company logo preview"
                                            className="size-14 rounded-lg border border-slate-200 object-cover"
                                        />
                                    ) : (
                                        <span className="flex size-14 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                                            <ImagePlus className="size-5" />
                                        </span>
                                    )}
                                    <span className="min-w-0">
                                        <span className="block text-sm font-medium text-slate-700">
                                            {logoName ||
                                                (logoPreview
                                                    ? 'Change company logo'
                                                    : 'Upload company logo')}
                                        </span>
                                        <span className="mt-1 block truncate text-xs text-slate-400">
                                            {logoName || 'Choose an image file'}
                                        </span>
                                    </span>
                                    <input
                                        id="logo"
                                        name="logo"
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        className="sr-only"
                                        onChange={(event) =>
                                            previewLogo(
                                                event.target.files?.[0],
                                            )
                                        }
                                    />
                                </label>
                            </FormField>
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active"
                                    description="Inactive companies cannot be used for normal POS operations."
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
                        </FormSection>

                        <FormSection
                            title="Contact Information"
                            description="Contact details used by customers and business partners."
                            icon={<Mail className="size-4" />}
                        >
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
                                        placeholder="company@example.com"
                                        autoComplete="email"
                                        aria-invalid={!!visibleError('email', errors.email as string | undefined)}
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
                                        maxLength={50}
                                        placeholder="+8801XXXXXXXXX"
                                        autoComplete="tel"
                                        aria-invalid={!!visibleError('phone', errors.phone as string | undefined)}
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
                                <FormField
                                    id="phone_2"
                                    label="Secondary Phone"
                                    error={visibleError(
                                        'phone_2',
                                        errors.phone_2 as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="phone_2"
                                        name="phone_2"
                                        type="tel"
                                        value={phone2}
                                        maxLength={50}
                                        placeholder="Optional"
                                        autoComplete="tel"
                                        aria-invalid={!!visibleError('phone_2', errors.phone_2 as string | undefined)}
                                        onChange={(event) =>
                                            setPhone2(event.target.value)
                                        }
                                        onBlur={() => {
                                            setPhone2((value) => value.trim());
                                            markTouched('phone_2');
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
                                >
                                    <Input
                                        id="website"
                                        name="website"
                                        type="url"
                                        value={website}
                                        maxLength={500}
                                        placeholder="https://example.com"
                                        autoComplete="url"
                                        spellCheck={false}
                                        aria-invalid={!!visibleError('website', errors.website as string | undefined)}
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
                            title="Business Address"
                            description="Registered business location, stored as structured address data."
                            icon={<MapPin className="size-4" />}
                        >
                            <FormField id="address_line_1" label="Address Line 1">
                                <Input
                                    id="address_line_1"
                                    name="address_line_1"
                                    value={line1}
                                    placeholder="e.g. House 12, Road 5, Dhanmondi"
                                    autoComplete="street-address"
                                    onChange={(event) =>
                                        setLine1(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </FormField>
                            <FormField id="address_line_2" label="Address Line 2">
                                <Input
                                    id="address_line_2"
                                    name="address_line_2"
                                    value={line2}
                                    placeholder="Optional"
                                    onChange={(event) =>
                                        setLine2(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </FormField>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField id="city" label="City">
                                    <Input
                                        id="city"
                                        name="city"
                                        value={city}
                                        placeholder="e.g. Dhaka"
                                        autoComplete="address-level2"
                                        onChange={(event) =>
                                            setCity(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField id="state" label="State / Division">
                                    <Input
                                        id="state"
                                        name="state"
                                        value={stateName}
                                        placeholder="e.g. Dhaka"
                                        autoComplete="address-level1"
                                        onChange={(event) =>
                                            setStateName(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField id="postal_code" label="Postal Code">
                                    <Input
                                        id="postal_code"
                                        name="postal_code"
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
                                <FormField id="country" label="Country">
                                    <Input
                                        id="country"
                                        name="country"
                                        value={country}
                                        placeholder="e.g. Bangladesh"
                                        autoComplete="country-name"
                                        onChange={(event) =>
                                            setCountry(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Business & Tax Information"
                            description="Legal identifiers and the base currency for this company."
                            icon={<ReceiptText className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="tax_id"
                                    label="Tax Registration Number"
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
                                        placeholder="e.g. TIN-123456789"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('tax_id', errors.tax_id as string | undefined)}
                                        onChange={(event) =>
                                            setTaxId(event.target.value)
                                        }
                                        onBlur={() => markTouched('tax_id')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="vat_number"
                                    label="VAT Number"
                                    error={visibleError(
                                        'vat_number',
                                        errors.vat_number as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="vat_number"
                                        name="vat_number"
                                        value={vatNumber}
                                        maxLength={100}
                                        placeholder="e.g. BIN-123456789"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('vat_number', errors.vat_number as string | undefined)}
                                        onChange={(event) =>
                                            setVatNumber(event.target.value)
                                        }
                                        onBlur={() => markTouched('vat_number')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="registration_number"
                                    label="Business Registration Number"
                                    error={visibleError(
                                        'registration_number',
                                        errors.registration_number as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="registration_number"
                                        name="registration_number"
                                        value={regNumber}
                                        maxLength={100}
                                        placeholder="e.g. RJSC-123456"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('registration_number', errors.registration_number as string | undefined)}
                                        onChange={(event) =>
                                            setRegNumber(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('registration_number')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="currency"
                                    label="Currency"
                                    required
                                    error={visibleError(
                                        'currency',
                                        errors.currency as string | undefined,
                                    )}
                                    hint="Loaded from the currency master."
                                >
                                    <SearchableCombobox
                                        id="currency"
                                        name="currency"
                                        value={currency}
                                        onChange={(next) => {
                                            setCurrency(next);
                                            markTouched('currency');
                                        }}
                                        options={currencyOptions}
                                        placeholder="Select currency"
                                        searchPlaceholder="Search currencies..."
                                        emptyText="No currencies found."
                                        ariaInvalid={!!visibleError('currency', errors.currency as string | undefined)}
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Regional Settings"
                            description="Timezone, date format and fiscal-year defaults."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="timezone"
                                    label="Timezone"
                                    required
                                    error={visibleError(
                                        'timezone',
                                        errors.timezone as string | undefined,
                                    )}
                                >
                                    <SearchableCombobox
                                        id="timezone"
                                        name="timezone"
                                        value={timezone}
                                        onChange={(next) => {
                                            setTimezone(next);
                                            markTouched('timezone');
                                        }}
                                        options={timezoneOptions}
                                        placeholder="Select timezone"
                                        searchPlaceholder="Search timezones..."
                                        emptyText="No timezones found."
                                        ariaInvalid={!!visibleError('timezone', errors.timezone as string | undefined)}
                                    />
                                </FormField>
                                <FormField
                                    id="date_format"
                                    label="Date Format"
                                    required
                                    error={
                                        errors.date_format as string | undefined
                                    }
                                >
                                    <select
                                        id="date_format"
                                        name="date_format"
                                        value={dateFormat}
                                        onChange={(event) =>
                                            setDateFormat(event.target.value)
                                        }
                                        aria-invalid={!!errors.date_format}
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        {DATE_FORMATS.map((format) => (
                                            <option key={format} value={format}>
                                                {format}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="fiscal_year_start_month"
                                    label="Fiscal Year Start Month"
                                    required
                                    error={
                                        errors.fiscal_year_start_month as
                                            | string
                                            | undefined
                                    }
                                >
                                    <select
                                        id="fiscal_year_start_month"
                                        name="fiscal_year_start_month"
                                        value={fiscalMonth}
                                        onChange={(event) =>
                                            setFiscalMonth(event.target.value)
                                        }
                                        aria-invalid={
                                            !!errors.fiscal_year_start_month
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        {MONTHS.map((month) => (
                                            <option
                                                key={month.value}
                                                value={month.value}
                                            >
                                                {month.label}
                                            </option>
                                        ))}
                                    </select>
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
                                onClick={(event) =>
                                    handleSubmitClick(
                                        event,
                                        event.currentTarget.closest(
                                            'form',
                                        ) as HTMLFormElement | null,
                                    )
                                }
                                className="h-9 min-w-36 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            >
                                {processing && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {processing
                                    ? isEdit
                                        ? 'Saving Changes...'
                                        : 'Creating Company...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Company'}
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


