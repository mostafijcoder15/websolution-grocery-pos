import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    KeyRound,
    LoaderCircle,
    Phone,
    Shield,
    TriangleAlert,
    UserRound,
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
    normalizeBdPhone,
    sanitizeBdPhoneInput,
    validateBdPhone,
} from '@/lib/bd-phone';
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
import type {
    ManagedUser,
    UserBranch,
    UserCompany,
    UserRole,
} from '@/types/user';

function validateName(value: string): string | undefined {
    const name = value.trim();
    if (name === '') {
        return 'Full name is required.';
    }
    if (name.length < 2) {
        return 'Name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Name must not exceed 255 characters.';
    }
    return undefined;
}

function validateEmail(value: string): string | undefined {
    const email = value.trim();
    if (email === '') {
        return 'Email address is required.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return 'Please enter a valid email address.';
    }
    return undefined;
}

function validatePhone(value: string): string | undefined {
    return validateBdPhone(value, { required: true });
}

function validatePassword(value: string): string | undefined {
    if (value === '') {
        return 'Password is required.';
    }
    if (value.length < 8) {
        return 'Password must be at least 8 characters.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'email',
    'phone',
    'avatar',
    'company_id',
    'role_id',
    'branch_id',
    'password',
    'password_confirmation',
    'is_active',
];

type OptionLists = { roles: UserRole[]; branches: UserBranch[] };

export function UserForm({
    user,
    companies,
    initialRoles,
    initialBranches,
    defaultCompanyId,
    canAssignAccess = true,
    passwordHint,
}: {
    user?: ManagedUser;
    companies: UserCompany[];
    initialRoles: UserRole[];
    initialBranches: UserBranch[];
    defaultCompanyId: number | null;
    canAssignAccess?: boolean;
    passwordHint: string;
}) {
    const isEdit = user !== undefined;
    const action = isEdit ? `/admin/users/${user.id}` : '/admin/users';
    const isPlatform = companies.length > 0;
    const currentRoleId = user?.roles?.[0]?.id ?? null;

    const [name, setName] = useState(user?.name ?? '');
    const [email, setEmail] = useState(user?.email ?? '');
    const [phone, setPhone] = useState(user?.phone ?? '');
    const [avatar, setAvatar] = useState(user?.avatar ?? '');
    const [password, setPassword] = useState('');
    const [passwordConfirm, setPasswordConfirm] = useState('');
    const [companyId, setCompanyId] = useState(
        defaultCompanyId !== null ? String(defaultCompanyId) : '',
    );
    const [roleId, setRoleId] = useState(
        currentRoleId !== null ? String(currentRoleId) : '',
    );
    const [branchId, setBranchId] = useState(
        user?.branch_id !== null && user?.branch_id !== undefined
            ? String(user.branch_id)
            : '',
    );
    const [isActive, setIsActive] = useState(user?.is_active ?? true);

    const [optionLists, setOptionLists] = useState<OptionLists>({
        roles: initialRoles,
        branches: initialBranches,
    });
    const [optionsLoading, setOptionsLoading] = useState(false);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);
    const optionsRequestRef = useRef(0);
    const phoneInputRef = useRef<HTMLInputElement>(null);

    const effectiveCompanyId = isEdit
        ? user.company_id !== null
            ? String(user.company_id)
            : ''
        : isPlatform
          ? companyId
          : defaultCompanyId !== null
            ? String(defaultCompanyId)
            : '';

    // Platform create: reload role/branch options when the company changes.
    useEffect(() => {
        if (isEdit || !isPlatform) {
            return;
        }
        if (companyId === '') {
            setOptionLists({ roles: [], branches: [] });
            setRoleId('');
            setBranchId('');
            return;
        }
        const requestId = ++optionsRequestRef.current;
        setOptionsLoading(true);
        fetch(`/admin/users/options?company_id=${companyId}`, {
            headers: { Accept: 'application/json' },
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error('Failed to load options');
                }
                return response.json() as Promise<OptionLists>;
            })
            .then((data) => {
                if (optionsRequestRef.current !== requestId) {
                    return;
                }
                setOptionLists({
                    roles: data.roles ?? [],
                    branches: data.branches ?? [],
                });
                setRoleId((previous) =>
                    (data.roles ?? []).some(
                        (role) => String(role.id) === previous,
                    )
                        ? previous
                        : '',
                );
                setBranchId((previous) =>
                    (data.branches ?? []).some(
                        (branch) => String(branch.id) === previous,
                    )
                        ? previous
                        : '',
                );
            })
            .catch(() => {
                toast.error('Could not load roles and branches.');
            })
            .finally(() => {
                if (optionsRequestRef.current === requestId) {
                    setOptionsLoading(false);
                }
            });
    }, [companyId, isEdit, isPlatform]);

    const roleRequired = effectiveCompanyId !== '';

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const nameError = validateName(name);
        if (nameError) {
            result.name = nameError;
        }
        const emailError = validateEmail(email);
        if (emailError) {
            result.email = emailError;
        }
        const phoneError = validatePhone(phone);
        if (phoneError) {
            result.phone = phoneError;
        }
        if (avatar.trim() !== '' && avatar.trim().length > 500) {
            result.avatar = 'Avatar URL must not exceed 500 characters.';
        }
        if (isPlatform && !isEdit && companyId === '') {
            result.company_id = 'Please select a company.';
        }
        if (roleRequired && canAssignAccess && roleId === '') {
            result.role_id = 'Please select a role.';
        }
        if (!isEdit) {
            const passwordError = validatePassword(password);
            if (passwordError) {
                result.password = passwordError;
            }
            if (passwordConfirm === '') {
                result.password_confirmation = 'Please confirm the password.';
            } else if (passwordConfirm !== password) {
                result.password_confirmation = 'Passwords do not match.';
            }
        }
        return result;
    }, [
        name,
        email,
        phone,
        avatar,
        isPlatform,
        isEdit,
        companyId,
        roleRequired,
        canAssignAccess,
        roleId,
        password,
        passwordConfirm,
    ]);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: user?.name ?? '',
            email: user?.email ?? '',
            phone: user?.phone ?? '',
            avatar: user?.avatar ?? '',
            companyId:
                defaultCompanyId !== null ? String(defaultCompanyId) : '',
            roleId: currentRoleId !== null ? String(currentRoleId) : '',
            branchId:
                user?.branch_id !== null && user?.branch_id !== undefined
                    ? String(user.branch_id)
                    : '',
            isActive: user?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                email,
                phone,
                avatar,
                companyId,
                roleId,
                branchId,
                isActive,
            }),
        [name, email, phone, avatar, companyId, roleId, branchId, isActive],
    );

    const isDirty =
        snapshot !== initialSnapshot.current ||
        (!isEdit && (password !== '' || passwordConfirm !== ''));
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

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

    const roleOptions = useMemo(
        () =>
            optionLists.roles.map((role) => ({
                value: String(role.id),
                label: role.name,
                sublabel: role.slug,
            })),
        [optionLists.roles],
    );

    const branchOptions = useMemo(
        () =>
            optionLists.branches.map((branch) => ({
                value: String(branch.id),
                label: branch.name,
            })),
        [optionLists.branches],
    );

    const handleSubmitClick = (
        event: ReactMouseEvent<HTMLButtonElement>,
    ): void => {
        // Normalize +880 international input before submission so the
        // server always receives the canonical 01XXXXXXXXX format.
        // The DOM value is synced directly because React state updates
        // would not flush before the form data is collected.
        const normalizedPhone =
            phone.trim() === '' ? phone : normalizeBdPhone(phone);
        if (normalizedPhone !== phone) {
            setPhone(normalizedPhone);
            if (phoneInputRef.current) {
                phoneInputRef.current.value = normalizedPhone;
            }
        }

        const errorsToCheck: Record<string, string> = { ...clientErrors };
        const phoneError = validatePhone(normalizedPhone);
        if (phoneError) {
            errorsToCheck.phone = phoneError;
        } else {
            delete errorsToCheck.phone;
        }

        if (Object.keys(errorsToCheck).length > 0) {
            event.preventDefault();
            event.stopPropagation();
            setShowAllErrors(true);
            toast.error('Please fix the highlighted fields.');
            focusFirstError(errorsToCheck, ERROR_ORDER);
            return;
        }
        submitAttemptedRef.current = true;
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/admin/users');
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
                                User Management
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit User' : 'Add User'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update profile details, role, branch assignment and account status.'
                                    : 'Create a staff login account with the right role, company and branch access.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/admin/users">
                                <ArrowLeft className="size-4" />
                                Back to Users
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
                            title="Personal Information"
                            description="Profile details shown across the POS and management screens."
                            icon={<UserRound className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Full Name"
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
                                        placeholder="e.g. John Doe"
                                        autoComplete="name"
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
                                    id="email"
                                    label="Email Address"
                                    required
                                    error={visibleError(
                                        'email',
                                        errors.email as string | undefined,
                                    )}
                                    hint="Used for sign-in. Unique within the company."
                                >
                                    <Input
                                        id="email"
                                        name="email"
                                        type="email"
                                        value={email}
                                        maxLength={255}
                                        placeholder="john@example.com"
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
                                        onBlur={() => markTouched('email')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="phone"
                                    label="Phone Number"
                                    required
                                    error={visibleError(
                                        'phone',
                                        errors.phone as string | undefined,
                                    )}
                                    hint="Example: 01712345678"
                                >
                                    <div className="relative">
                                        <Phone className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                                        <Input
                                            id="phone"
                                            ref={phoneInputRef}
                                            name="phone"
                                            type="tel"
                                            inputMode="tel"
                                            value={phone}
                                            maxLength={18}
                                            placeholder="01712345678"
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
                                                setPhone(
                                                    sanitizeBdPhoneInput(
                                                        event.target.value,
                                                    ),
                                                )
                                            }
                                            onBlur={() => {
                                                setPhone((value) =>
                                                    value.trim() === ''
                                                        ? value
                                                        : normalizeBdPhone(
                                                              value,
                                                          ),
                                                );
                                                markTouched('phone');
                                            }}
                                            className="h-9 pl-9"
                                        />
                                    </div>
                                </FormField>
                                <FormField
                                    id="avatar"
                                    label="Profile Image URL"
                                    error={visibleError(
                                        'avatar',
                                        errors.avatar as string | undefined,
                                    )}
                                    hint="Optional · initials are shown when empty"
                                >
                                    <Input
                                        id="avatar"
                                        name="avatar"
                                        type="url"
                                        value={avatar}
                                        maxLength={500}
                                        placeholder="https://…"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'avatar',
                                                errors.avatar as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setAvatar(event.target.value)
                                        }
                                        onBlur={() => markTouched('avatar')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        {!isEdit && (
                            <FormSection
                                title="Account Security"
                                description="Sign-in credentials for the new account."
                                icon={<KeyRound className="size-4" />}
                            >
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <FormField
                                        id="password"
                                        label="Password"
                                        required
                                        error={visibleError(
                                            'password',
                                            errors.password as
                                                | string
                                                | undefined,
                                        )}
                                        hint={
                                            visibleError(
                                                'password',
                                                errors.password as
                                                    | string
                                                    | undefined,
                                            )
                                                ? undefined
                                                : passwordHint
                                        }
                                    >
                                        <Input
                                            id="password"
                                            name="password"
                                            type="password"
                                            value={password}
                                            autoComplete="new-password"
                                            aria-invalid={
                                                !!visibleError(
                                                    'password',
                                                    errors.password as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                            onChange={(event) =>
                                                setPassword(event.target.value)
                                            }
                                            onBlur={() =>
                                                markTouched('password')
                                            }
                                            className="h-9"
                                        />
                                    </FormField>
                                    <FormField
                                        id="password_confirmation"
                                        label="Confirm Password"
                                        required
                                        error={visibleError(
                                            'password_confirmation',
                                            errors.password_confirmation as
                                                | string
                                                | undefined,
                                        )}
                                    >
                                        <Input
                                            id="password_confirmation"
                                            name="password_confirmation"
                                            type="password"
                                            value={passwordConfirm}
                                            autoComplete="new-password"
                                            aria-invalid={
                                                !!visibleError(
                                                    'password_confirmation',
                                                    errors.password_confirmation as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                            onChange={(event) =>
                                                setPasswordConfirm(
                                                    event.target.value,
                                                )
                                            }
                                            onBlur={() =>
                                                markTouched(
                                                    'password_confirmation',
                                                )
                                            }
                                            className="h-9"
                                        />
                                    </FormField>
                                </div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Account"
                                    description="Inactive users cannot sign in to the system."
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
                                    <p className="text-xs leading-4 text-red-600">
                                        {visibleError(
                                            'is_active',
                                            errors.is_active as
                                                | string
                                                | undefined,
                                        )}
                                    </p>
                                )}
                            </FormSection>
                        )}

                        <FormSection
                            title="Role Assignment"
                            description="Controls what this user can see and do in the POS."
                            icon={<Shield className="size-4" />}
                        >
                            {canAssignAccess ? (
                                <FormField
                                    id="role_id"
                                    label="Role"
                                    required={roleRequired}
                                    error={visibleError(
                                        'role_id',
                                        errors.role_id as string | undefined,
                                    )}
                                    hint={
                                        roleRequired
                                            ? 'Only roles from the user’s company are listed.'
                                            : undefined
                                    }
                                >
                                    <SearchableCombobox
                                        id="role_id"
                                        name="role_id"
                                        value={roleId}
                                        onChange={(next) => {
                                            setRoleId(next);
                                            markTouched('role_id');
                                        }}
                                        options={roleOptions}
                                        placeholder={
                                            optionsLoading
                                                ? 'Loading roles...'
                                                : 'Select role'
                                        }
                                        searchPlaceholder="Search roles..."
                                        emptyText="No roles found."
                                        ariaInvalid={
                                            !!visibleError(
                                                'role_id',
                                                errors.role_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            ) : (
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-600">
                                    Role:{' '}
                                    <span className="font-semibold text-slate-800">
                                        {user?.roles?.[0]?.name ??
                                            'No role assigned'}
                                    </span>
                                    <input
                                        type="hidden"
                                        name="role_id"
                                        value={roleId}
                                    />
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        You do not have permission to change
                                        role assignments.
                                    </p>
                                </div>
                            )}
                        </FormSection>

                        <FormSection
                            title="Company & Branch"
                            description="Tenant scope for this account. Users can only access their assigned company and branch."
                            icon={<Building2 className="size-4" />}
                        >
                            {isEdit ? (
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-600">
                                    Company:{' '}
                                    <span className="font-semibold text-slate-800">
                                        {user?.company?.name ??
                                            'Platform (no company)'}
                                    </span>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        Company association cannot be changed
                                        after creation.
                                    </p>
                                </div>
                            ) : isPlatform ? (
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
                                        aria-invalid={
                                            !!visibleError(
                                                'company_id',
                                                errors.company_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) => {
                                            setCompanyId(event.target.value);
                                            markTouched('company_id');
                                        }}
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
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
                            ) : (
                                <input
                                    type="hidden"
                                    name="company_id"
                                    value={effectiveCompanyId}
                                />
                            )}

                            {canAssignAccess ? (
                                <FormField
                                    id="branch_id"
                                    label="Branch"
                                    error={visibleError(
                                        'branch_id',
                                        errors.branch_id as string | undefined,
                                    )}
                                    hint="Only branches from the user’s company are listed."
                                >
                                    <SearchableCombobox
                                        id="branch_id"
                                        name="branch_id"
                                        value={branchId}
                                        onChange={(next) => {
                                            setBranchId(next);
                                            markTouched('branch_id');
                                        }}
                                        options={branchOptions}
                                        placeholder={
                                            optionsLoading
                                                ? 'Loading branches...'
                                                : 'No branch assigned'
                                        }
                                        searchPlaceholder="Search branches..."
                                        emptyText="No branches found."
                                        clearLabel="No branch assigned"
                                        ariaInvalid={
                                            !!visibleError(
                                                'branch_id',
                                                errors.branch_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            ) : (
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-600">
                                    Branch:{' '}
                                    <span className="font-semibold text-slate-800">
                                        {user?.branch?.name ??
                                            'No branch assigned'}
                                    </span>
                                    <input
                                        type="hidden"
                                        name="branch_id"
                                        value={branchId}
                                    />
                                </div>
                            )}

                            {isEdit && (
                                <>
                                    <ToggleSwitch
                                        id="is_active"
                                        label="Active Account"
                                        description="Inactive users cannot sign in to the system."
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
                                        <p className="text-xs leading-4 text-red-600">
                                            {visibleError(
                                                'is_active',
                                                errors.is_active as
                                                    | string
                                                    | undefined,
                                            )}
                                        </p>
                                    )}
                                </>
                            )}
                        </FormSection>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button variant="outline" asChild>
                                <Link href="/admin/users">Cancel</Link>
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing || optionsLoading}
                                onClick={handleSubmitClick}
                                className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            >
                                {processing && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {processing
                                    ? isEdit
                                        ? 'Updating...'
                                        : 'Saving...'
                                    : isEdit
                                      ? 'Update User'
                                      : 'Create User'}
                            </Button>
                        </div>
                    </div>

                    <Dialog
                        open={showLeaveDialog}
                        onOpenChange={setShowLeaveDialog}
                    >
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>
                                    Discard unsaved changes?
                                </DialogTitle>
                                <DialogDescription>
                                    You have unsaved changes on this form. They
                                    will be lost if you leave this page.
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <Button
                                    variant="outline"
                                    onClick={() => setShowLeaveDialog(false)}
                                >
                                    Stay
                                </Button>
                                <Button
                                    variant="destructive"
                                    onClick={confirmLeave}
                                >
                                    Discard changes
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </>
            )}
        </Form>
    );
}
