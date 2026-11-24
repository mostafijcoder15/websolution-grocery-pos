import { Form, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Home,
    LoaderCircle,
    Plus,
    Star,
    Trash2,
    TriangleAlert,
    UserRound,
    Wallet,
} from 'lucide-react';
import { useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { FormField, FormSection } from '@/components/form-field';
import {
    FormSubmitWatcher,
    ToggleSwitch,
    focusFirstError,
} from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
    Customer,
    CustomerAddress,
    CustomerBranchOption,
    CustomerCompany,
    CustomerGroupOption,
} from '@/types/customer';

type AddressRow = {
    key: number;
    label: string;
    address_line1: string;
    address_line2: string;
    city: string;
    postal_code: string;
    phone: string;
    contact_name: string;
    is_default: boolean;
};

function addressRow(key: number, address?: CustomerAddress): AddressRow {
    return {
        key,
        label: address?.label ?? 'home',
        address_line1: address?.address_line1 ?? '',
        address_line2: address?.address_line2 ?? '',
        city: address?.city ?? '',
        postal_code: address?.postal_code ?? '',
        phone: address?.phone ?? '',
        contact_name: address?.contact_name ?? '',
        is_default: address?.is_default ?? key === 0,
    };
}

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Customer name is required.';
    }
    if (name.length < 2) {
        return 'Customer name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Customer name must not exceed 255 characters.';
    }
    return undefined;
}

function validatePhone(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (value.trim().length < 6) {
        return 'Please enter a valid phone number.';
    }
    return undefined;
}

function validateEmail(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
        return 'Please enter a valid email address.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'phone',
    'email',
    'company_id',
    'group_id',
    'credit_limit',
    'opening_balance',
    'addresses.0.address_line1',
];

export function CustomerForm({
    customer,
    companies,
    companyName,
    groupOptions,
    branchOptions,
}: {
    customer?: Customer;
    companies: CustomerCompany[];
    companyName: string | null;
    groupOptions: CustomerGroupOption[];
    branchOptions: CustomerBranchOption[];
}) {
    const isEdit = customer !== undefined;
    const action = isEdit ? `/customers/${customer.id}` : '/customers';

    const [name, setName] = useState(customer?.name ?? '');
    const [phone, setPhone] = useState(customer?.phone ?? '');
    const [email, setEmail] = useState(customer?.email ?? '');
    const [groupId, setGroupId] = useState(
        customer?.group_id ? String(customer.group_id) : '',
    );
    const [branchId, setBranchId] = useState(
        customer?.branch_id ? String(customer.branch_id) : '',
    );
    const [creditLimit, setCreditLimit] = useState(
        customer?.credit_limit !== null && customer?.credit_limit !== undefined
            ? String(customer.credit_limit)
            : '',
    );
    const [openingBalance, setOpeningBalance] = useState(
        customer?.opening_balance !== null &&
            customer?.opening_balance !== undefined
            ? String(customer.opening_balance)
            : '',
    );
    const [openingDate, setOpeningDate] = useState(
        customer?.opening_balance_date
            ? String(customer.opening_balance_date).slice(0, 10)
            : '',
    );
    const [dateOfBirth, setDateOfBirth] = useState(
        customer?.date_of_birth
            ? String(customer.date_of_birth).slice(0, 10)
            : '',
    );
    const [gender, setGender] = useState(customer?.gender ?? '');
    const [taxNumber, setTaxNumber] = useState(customer?.tax_number ?? '');
    const [preferredBranchId, setPreferredBranchId] = useState(
        customer?.preferred_branch_id
            ? String(customer.preferred_branch_id)
            : '',
    );
    const [preferredPayment, setPreferredPayment] = useState(
        customer?.preferred_payment_method ?? '',
    );
    const [creditTerms, setCreditTerms] = useState(
        customer?.credit_terms_days !== null &&
            customer?.credit_terms_days !== undefined
            ? String(customer.credit_terms_days)
            : '',
    );
    const [notes, setNotes] = useState(customer?.notes ?? '');
    const [isActive, setIsActive] = useState(customer?.is_active ?? true);
    const [rows, setRows] = useState<AddressRow[]>(() =>
        customer?.addresses && customer.addresses.length > 0
            ? customer.addresses.map((address, index) =>
                  addressRow(index, address),
              )
            : [addressRow(0)],
    );

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);

    const markTouched = (field: string): void =>
        setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

    const updateRow = (key: number, patch: Partial<AddressRow>): void =>
        setRows((prev) =>
            prev.map((row) => {
                if (row.key !== key) {
                    return row;
                }
                const next = { ...row, ...patch };
                if (patch.is_default === true) {
                    return next;
                }
                return next;
            }),
        );

    const setDefaultRow = (key: number): void =>
        setRows((prev) =>
            prev.map((row) => ({ ...row, is_default: row.key === key })),
        );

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

    const visibleError = (
        field: string,
        serverError: string | undefined,
    ): string | undefined => {
        if (touched[field] || showAllErrors) {
            return clientErrors[field] ?? serverError;
        }
        return serverError;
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
                        onSubmitted={() => undefined}
                        onServerErrors={(serverErrors) => {
                            toast.error('Please fix the highlighted fields.');
                            focusFirstError(serverErrors, ERROR_ORDER);
                        }}
                    />

                    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                                Customers · All Customers
                            </p>
                            <h1 className="mt-1 text-2xl font-bold text-slate-900">
                                {isEdit
                                    ? `Edit ${customer.name}`
                                    : 'New Customer'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update details, terms and addresses.'
                                    : 'Add a customer with group, terms and addresses.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/customers">
                                <ArrowLeft className="size-4" />
                                Back to Customers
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
                            description="Name and contact details."
                            icon={<UserRound className="size-4" />}
                        >
                            <div className="grid gap-3 sm:grid-cols-3">
                                <FormField
                                    id="name"
                                    label="Customer Name"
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
                                        placeholder="e.g. Karim Uddin"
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
                                        placeholder="01XXXXXXXXX"
                                        autoComplete="off"
                                        inputMode="tel"
                                        onChange={(event) =>
                                            setPhone(event.target.value)
                                        }
                                        onBlur={() => markTouched('phone')}
                                        className="h-9 font-mono"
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
                                        placeholder="name@example.com"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setEmail(event.target.value)
                                        }
                                        onBlur={() => markTouched('email')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-3">
                                <FormField
                                    id="group_id"
                                    label="Customer Group"
                                    error={
                                        errors.group_id as string | undefined
                                    }
                                    hint="Defaults to the company default group."
                                >
                                    <select
                                        id="group_id"
                                        name="group_id"
                                        value={groupId}
                                        onChange={(event) =>
                                            setGroupId(event.target.value)
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        <option value="">Default group</option>
                                        {groupOptions.map((option) => (
                                            <option
                                                key={option.id}
                                                value={option.id}
                                            >
                                                {option.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <FormField
                                    id="branch_id"
                                    label="Branch"
                                    error={
                                        errors.branch_id as string | undefined
                                    }
                                >
                                    <select
                                        id="branch_id"
                                        name="branch_id"
                                        value={branchId}
                                        onChange={(event) =>
                                            setBranchId(event.target.value)
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        <option value="">No branch</option>
                                        {branchOptions.map((option) => (
                                            <option
                                                key={option.id}
                                                value={option.id}
                                            >
                                                {option.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <FormField
                                    id="date_of_birth"
                                    label="Date of Birth"
                                    error={
                                        errors.date_of_birth as
                                            | string
                                            | undefined
                                    }
                                >
                                    <DatePicker
                                        id="date_of_birth"
                                        name="date_of_birth"
                                        value={dateOfBirth}
                                        max={new Date()
                                            .toISOString()
                                            .slice(0, 10)}
                                        onChange={setDateOfBirth}
                                        onBlur={() =>
                                            markTouched('date_of_birth')
                                        }
                                        ariaInvalid={!!errors.date_of_birth}
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-3">
                                <FormField
                                    id="gender"
                                    label="Gender"
                                    error={errors.gender as string | undefined}
                                >
                                    <select
                                        id="gender"
                                        name="gender"
                                        value={gender}
                                        onChange={(event) =>
                                            setGender(event.target.value)
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        <option value="">Not set</option>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                        <option value="other">Other</option>
                                    </select>
                                </FormField>
                                <FormField
                                    id="tax_number"
                                    label="Tax Number"
                                    error={
                                        errors.tax_number as string | undefined
                                    }
                                >
                                    <Input
                                        id="tax_number"
                                        name="tax_number"
                                        value={taxNumber}
                                        maxLength={100}
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setTaxNumber(event.target.value)
                                        }
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                                <div>
                                    <ToggleSwitch
                                        id="is_active"
                                        label="Active Customer"
                                        description="Inactive customers stay in history."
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
                                    This customer will belong to{' '}
                                    <span className="font-semibold text-slate-700">
                                        {companyName}
                                    </span>
                                </p>
                            )}
                        </FormSection>

                        <FormSection
                            title="Credit & Terms"
                            description="Limits, opening balance and preferences."
                            icon={<Wallet className="size-4" />}
                        >
                            <div className="grid gap-3 sm:grid-cols-3">
                                <FormField
                                    id="credit_limit"
                                    label="Credit Limit"
                                    error={
                                        errors.credit_limit as
                                            | string
                                            | undefined
                                    }
                                >
                                    <Input
                                        id="credit_limit"
                                        name="credit_limit"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={creditLimit}
                                        inputMode="decimal"
                                        placeholder="0.00"
                                        onChange={(event) =>
                                            setCreditLimit(event.target.value)
                                        }
                                        className="h-9 text-right font-mono"
                                    />
                                </FormField>
                                <FormField
                                    id="opening_balance"
                                    label="Opening Balance"
                                    error={
                                        errors.opening_balance as
                                            | string
                                            | undefined
                                    }
                                    hint={
                                        isEdit
                                            ? 'Opening balance is set at creation and cannot be edited.'
                                            : undefined
                                    }
                                >
                                    <Input
                                        id="opening_balance"
                                        name="opening_balance"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={openingBalance}
                                        inputMode="decimal"
                                        placeholder="0.00"
                                        disabled={isEdit}
                                        onChange={(event) =>
                                            setOpeningBalance(
                                                event.target.value,
                                            )
                                        }
                                        className="h-9 text-right font-mono"
                                    />
                                </FormField>
                                <FormField
                                    id="opening_balance_date"
                                    label="Opening Date"
                                    error={
                                        errors.opening_balance_date as
                                            | string
                                            | undefined
                                    }
                                >
                                    <DatePicker
                                        id="opening_balance_date"
                                        name="opening_balance_date"
                                        value={openingDate}
                                        onChange={setOpeningDate}
                                        disabled={isEdit}
                                        ariaInvalid={
                                            !!errors.opening_balance_date
                                        }
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-3">
                                <FormField
                                    id="preferred_branch_id"
                                    label="Preferred Branch"
                                    error={
                                        errors.preferred_branch_id as
                                            | string
                                            | undefined
                                    }
                                >
                                    <select
                                        id="preferred_branch_id"
                                        name="preferred_branch_id"
                                        value={preferredBranchId}
                                        onChange={(event) =>
                                            setPreferredBranchId(
                                                event.target.value,
                                            )
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        <option value="">Not set</option>
                                        {branchOptions.map((option) => (
                                            <option
                                                key={option.id}
                                                value={option.id}
                                            >
                                                {option.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <FormField
                                    id="preferred_payment_method"
                                    label="Preferred Payment"
                                    error={
                                        errors.preferred_payment_method as
                                            | string
                                            | undefined
                                    }
                                >
                                    <select
                                        id="preferred_payment_method"
                                        name="preferred_payment_method"
                                        value={preferredPayment}
                                        onChange={(event) =>
                                            setPreferredPayment(
                                                event.target.value,
                                            )
                                        }
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        <option value="">Not set</option>
                                        <option value="cash">Cash</option>
                                        <option value="bank">Bank</option>
                                        <option value="mobile">Mobile</option>
                                        <option value="card">Card</option>
                                    </select>
                                </FormField>
                                <FormField
                                    id="credit_terms_days"
                                    label="Credit Terms (days)"
                                    error={
                                        errors.credit_terms_days as
                                            | string
                                            | undefined
                                    }
                                >
                                    <Input
                                        id="credit_terms_days"
                                        name="credit_terms_days"
                                        type="number"
                                        min="0"
                                        max="365"
                                        step="1"
                                        value={creditTerms}
                                        inputMode="numeric"
                                        placeholder="0"
                                        onChange={(event) =>
                                            setCreditTerms(event.target.value)
                                        }
                                        className="h-9 text-right font-mono"
                                    />
                                </FormField>
                            </div>
                            <FormField
                                id="notes"
                                label="Notes"
                                error={errors.notes as string | undefined}
                            >
                                <Input
                                    id="notes"
                                    name="notes"
                                    value={notes}
                                    maxLength={2000}
                                    placeholder="Optional note"
                                    onChange={(event) =>
                                        setNotes(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </FormField>
                        </FormSection>

                        <FormSection
                            title="Addresses"
                            description="Delivery and billing addresses. First one becomes default."
                            icon={<Home className="size-4" />}
                        >
                            <div className="grid gap-3">
                                {rows.map((row, index) => {
                                    const lineError = (
                                        errors as Record<string, string>
                                    )[`addresses.${index}.address_line1`];
                                    return (
                                        <div
                                            key={row.key}
                                            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
                                        >
                                            <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
                                                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#1e3a5f] text-xs font-bold text-white">
                                                    {index + 1}
                                                </span>
                                                <div
                                                    role="group"
                                                    aria-label={`Label for address ${index + 1}`}
                                                    className="flex rounded-lg border border-slate-200 bg-white p-0.5"
                                                >
                                                    {(
                                                        [
                                                            'home',
                                                            'office',
                                                            'other',
                                                        ] as const
                                                    ).map((option) => (
                                                        <button
                                                            key={option}
                                                            type="button"
                                                            onClick={() =>
                                                                updateRow(
                                                                    row.key,
                                                                    {
                                                                        label: option,
                                                                    },
                                                                )
                                                            }
                                                            className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${row.label === option ? 'bg-[#1b5bb5] text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                                                        >
                                                            {option}
                                                        </button>
                                                    ))}
                                                </div>
                                                <input
                                                    type="hidden"
                                                    name={`addresses[${index}][label]`}
                                                    value={row.label}
                                                />
                                                <span className="flex-1" />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setDefaultRow(row.key)
                                                    }
                                                    title="Set as default address"
                                                    aria-label={`Set address ${index + 1} as default`}
                                                    aria-pressed={
                                                        row.is_default
                                                    }
                                                    className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition-colors ${row.is_default ? 'bg-amber-100 text-amber-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'}`}
                                                >
                                                    <Star
                                                        className={`size-3.5 ${row.is_default ? 'fill-amber-400 text-amber-400' : ''}`}
                                                    />
                                                    {row.is_default
                                                        ? 'Default'
                                                        : 'Set default'}
                                                </button>
                                                <input
                                                    type="hidden"
                                                    name={`addresses[${index}][is_default]`}
                                                    value={
                                                        row.is_default
                                                            ? '1'
                                                            : '0'
                                                    }
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    disabled={rows.length === 1}
                                                    onClick={() =>
                                                        setRows((prev) =>
                                                            prev.filter(
                                                                (entry) =>
                                                                    entry.key !==
                                                                    row.key,
                                                            ),
                                                        )
                                                    }
                                                    aria-label={`Remove address ${index + 1}`}
                                                    className="size-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                                >
                                                    <Trash2 className="size-4" />
                                                </Button>
                                            </div>
                                            <div className="grid gap-2 p-3 sm:grid-cols-2">
                                                <Input
                                                    name={`addresses[${index}][address_line1]`}
                                                    value={row.address_line1}
                                                    maxLength={255}
                                                    placeholder="House, road, area *"
                                                    aria-label={`Address line 1 for address ${index + 1}`}
                                                    onChange={(event) =>
                                                        updateRow(row.key, {
                                                            address_line1:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9 sm:col-span-2"
                                                />
                                                <Input
                                                    name={`addresses[${index}][address_line2]`}
                                                    value={row.address_line2}
                                                    maxLength={255}
                                                    placeholder="Apartment, floor (optional)"
                                                    aria-label={`Address line 2 for address ${index + 1}`}
                                                    onChange={(event) =>
                                                        updateRow(row.key, {
                                                            address_line2:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9 sm:col-span-2"
                                                />
                                                <Input
                                                    name={`addresses[${index}][city]`}
                                                    value={row.city}
                                                    maxLength={100}
                                                    placeholder="City"
                                                    aria-label={`City for address ${index + 1}`}
                                                    onChange={(event) =>
                                                        updateRow(row.key, {
                                                            city: event.target
                                                                .value,
                                                        })
                                                    }
                                                    className="h-9"
                                                />
                                                <Input
                                                    name={`addresses[${index}][postal_code]`}
                                                    value={row.postal_code}
                                                    maxLength={20}
                                                    placeholder="Postal code"
                                                    aria-label={`Postal code for address ${index + 1}`}
                                                    onChange={(event) =>
                                                        updateRow(row.key, {
                                                            postal_code:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9 font-mono"
                                                />
                                                <Input
                                                    name={`addresses[${index}][contact_name]`}
                                                    value={row.contact_name}
                                                    maxLength={255}
                                                    placeholder="Contact name"
                                                    aria-label={`Contact name for address ${index + 1}`}
                                                    onChange={(event) =>
                                                        updateRow(row.key, {
                                                            contact_name:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9"
                                                />
                                                <Input
                                                    name={`addresses[${index}][phone]`}
                                                    value={row.phone}
                                                    maxLength={50}
                                                    placeholder="Phone"
                                                    inputMode="tel"
                                                    aria-label={`Phone for address ${index + 1}`}
                                                    onChange={(event) =>
                                                        updateRow(row.key, {
                                                            phone: event.target
                                                                .value,
                                                        })
                                                    }
                                                    className="h-9 font-mono"
                                                />
                                            </div>
                                            {lineError && (
                                                <p className="border-t border-slate-100 px-3 py-2 text-xs text-red-600">
                                                    {lineError}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-4 py-3">
                                    <Button
                                        type="button"
                                        onClick={() =>
                                            setRows((prev) => [
                                                ...prev,
                                                addressRow(
                                                    Math.max(
                                                        ...prev.map(
                                                            (entry) =>
                                                                entry.key,
                                                        ),
                                                    ) + 1,
                                                ),
                                            ])
                                        }
                                        className="h-9 bg-[#1b5bb5] text-white shadow-xs hover:bg-[#164e96]"
                                    >
                                        <Plus className="size-4" /> Add Address
                                    </Button>
                                    <p className="text-sm text-slate-500">
                                        {
                                            rows.filter(
                                                (row) =>
                                                    row.address_line1.trim() !==
                                                    '',
                                            ).length
                                        }{' '}
                                        of {rows.length} address
                                        {rows.length === 1 ? '' : 'es'} filled
                                    </p>
                                </div>
                            </div>
                        </FormSection>

                        <div className="flex justify-end gap-2">
                            <Button variant="outline" asChild>
                                <Link
                                    href={
                                        isEdit
                                            ? `/customers/${customer.id}`
                                            : '/customers'
                                    }
                                >
                                    Cancel
                                </Link>
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing}
                                onClick={handleSubmitClick}
                                className="min-w-28"
                            >
                                {processing && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {isEdit ? 'Save Changes' : 'Create Customer'}
                            </Button>
                        </div>
                    </div>
                </>
            )}
        </Form>
    );
}
