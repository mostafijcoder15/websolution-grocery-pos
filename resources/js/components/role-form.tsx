import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Check,
    ChevronDown,
    Cog,
    ListChecks,
    LoaderCircle,
    Lock,
    Search,
    Shield,
    TriangleAlert,
    X,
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
import { cn } from '@/lib/utils';
import type { ManagedRole, PermissionGroup, RoleCompany } from '@/types/role';

function validateName(value: string): string | undefined {
    const name = value.trim();
    if (name === '') {
        return 'Role name is required.';
    }
    if (name.length < 2) {
        return 'Role name must be at least 2 characters.';
    }
    if (name.length > 100) {
        return 'Role name must not exceed 100 characters.';
    }
    return undefined;
}

function validateSlug(value: string): string | undefined {
    const slug = value.trim().toLowerCase();
    if (slug === '') {
        return 'Role code is required.';
    }
    if (slug.length > 100) {
        return 'Role code must not exceed 100 characters.';
    }
    if (!/^[a-z0-9_-]+$/.test(slug)) {
        return 'Use only lowercase letters, numbers, hyphens and underscores.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'slug',
    'company_id',
    'description',
    'is_active',
    'permissions',
];

/**
 * Grouped permission selector: search, per-group select/clear,
 * expand/collapse, global select/clear and a live selected counter.
 * Shared by role create and edit — no duplicated selection logic.
 */
export function PermissionSelector({
    groups,
    selected,
    onChange,
    serverError,
}: {
    groups: PermissionGroup[];
    selected: string[];
    onChange: (next: string[]) => void;
    serverError?: string;
}) {
    const [query, setQuery] = useState('');
    const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

    const selectedSet = useMemo(() => new Set(selected), [selected]);

    const filtered = useMemo(
        () =>
            groups
                .map((group) => ({
                    ...group,
                    permissions: group.permissions.filter(
                        (permission) =>
                            query.trim() === '' ||
                            permission.name
                                .toLowerCase()
                                .includes(query.trim().toLowerCase()) ||
                            permission.slug
                                .toLowerCase()
                                .includes(query.trim().toLowerCase()) ||
                            group.label
                                .toLowerCase()
                                .includes(query.trim().toLowerCase()),
                    ),
                }))
                .filter((group) => group.permissions.length > 0),
        [groups, query],
    );

    const total = groups.reduce(
        (count, group) => count + group.permissions.length,
        0,
    );

    const toggle = (slug: string): void => {
        onChange(
            selectedSet.has(slug)
                ? selected.filter((item) => item !== slug)
                : [...selected, slug],
        );
    };

    const setGroup = (group: PermissionGroup, select: boolean): void => {
        const slugs = new Set(group.permissions.map((item) => item.slug));
        onChange(
            select
                ? [...selectedSet, ...slugs].filter(
                      (slug, index, all) => all.indexOf(slug) === index,
                  )
                : selected.filter((slug) => !slugs.has(slug)),
        );
    };

    const setAll = (select: boolean): void => {
        onChange(
            select
                ? groups.flatMap((group) =>
                      group.permissions.map((item) => item.slug),
                  )
                : [],
        );
    };

    return (
        <div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search permissions..."
                        aria-label="Search permissions"
                        className="h-9 pl-9"
                    />
                    {query && (
                        <button
                            type="button"
                            onClick={() => setQuery('')}
                            aria-label="Clear permission search"
                            className="absolute top-2 right-3 text-slate-400 hover:text-slate-600"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <span
                        aria-live="polite"
                        className="rounded-full bg-[#1e3a5f]/10 px-2.5 py-1 text-xs font-bold text-[#1e3a5f] tabular-nums"
                    >
                        {selected.length} / {total} selected
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => setAll(true)}
                    >
                        Select all
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8"
                        onClick={() => setAll(false)}
                    >
                        Clear
                    </Button>
                </div>
            </div>

            {serverError && (
                <p className="mt-2 text-xs leading-4 text-red-600">
                    {serverError}
                </p>
            )}

            <div className="mt-3 grid gap-3">
                {filtered.length === 0 && (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                        No permissions match your search.
                    </p>
                )}
                {filtered.map((group) => {
                    const groupSelected = group.permissions.filter((item) =>
                        selectedSet.has(item.slug),
                    ).length;
                    const isCollapsed = collapsed[group.group] ?? false;
                    return (
                        <div
                            key={group.group}
                            className="overflow-hidden rounded-lg border border-slate-200"
                        >
                            <div className="flex items-center gap-2 bg-slate-50/70 px-3 py-2">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setCollapsed((previous) => ({
                                            ...previous,
                                            [group.group]: !isCollapsed,
                                        }))
                                    }
                                    aria-expanded={!isCollapsed}
                                    aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${group.label}`}
                                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                    <ChevronDown
                                        className={cn(
                                            'size-4 shrink-0 text-slate-400 transition-transform',
                                            isCollapsed && '-rotate-90',
                                        )}
                                    />
                                    <span className="truncate text-sm font-semibold text-slate-800">
                                        {group.label}
                                    </span>
                                    <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums">
                                        {groupSelected} /{' '}
                                        {group.permissions.length}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setGroup(group, true)}
                                    className="shrink-0 text-xs font-semibold text-[#1e3a5f] hover:underline"
                                >
                                    Select all
                                </button>
                                <span
                                    aria-hidden="true"
                                    className="text-slate-300"
                                >
                                    ·
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setGroup(group, false)}
                                    className="shrink-0 text-xs font-semibold text-slate-500 hover:underline"
                                >
                                    Clear
                                </button>
                            </div>
                            {!isCollapsed && (
                                <ul className="grid gap-px bg-slate-100 sm:grid-cols-2">
                                    {group.permissions.map((permission) => {
                                        const checked = selectedSet.has(
                                            permission.slug,
                                        );
                                        return (
                                            <li key={permission.slug}>
                                                <button
                                                    type="button"
                                                    role="checkbox"
                                                    aria-checked={checked}
                                                    onClick={() =>
                                                        toggle(permission.slug)
                                                    }
                                                    className={cn(
                                                        'flex w-full items-start gap-2.5 bg-white px-3 py-2 text-left transition-colors hover:bg-slate-50',
                                                        checked &&
                                                            'bg-[#1e3a5f]/[0.04] hover:bg-[#1e3a5f]/[0.07]',
                                                    )}
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        className={cn(
                                                            'mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded border transition-colors',
                                                            checked
                                                                ? 'border-[#1e3a5f] bg-[#1e3a5f] text-white'
                                                                : 'border-slate-300 bg-white',
                                                        )}
                                                    >
                                                        {checked && (
                                                            <Check className="size-3.5" />
                                                        )}
                                                    </span>
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm font-medium text-slate-800">
                                                            {permission.name}
                                                        </span>
                                                        <span className="block truncate font-mono text-[11px] text-slate-400">
                                                            {permission.slug}
                                                        </span>
                                                    </span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function RoleForm({
    role,
    companies,
    defaultCompanyId,
    isPlatform,
    permissionGroups,
}: {
    role?: ManagedRole;
    companies: RoleCompany[];
    defaultCompanyId: number | null;
    isPlatform: boolean;
    permissionGroups: PermissionGroup[];
}) {
    const isEdit = role !== undefined;
    const action = isEdit ? `/admin/roles/${role.id}` : '/admin/roles';
    const isSystem = role?.is_system ?? false;

    const [name, setName] = useState(role?.name ?? '');
    const [slug, setSlug] = useState(role?.slug ?? '');
    const [slugTouched, setSlugTouched] = useState(false);
    const [description, setDescription] = useState(role?.description ?? '');
    const [companyId, setCompanyId] = useState(
        defaultCompanyId !== null ? String(defaultCompanyId) : '',
    );
    const [isActive, setIsActive] = useState(role?.is_active ?? true);
    const [isSystemFlag, setIsSystemFlag] = useState(false);
    const [selected, setSelected] = useState<string[]>(() =>
        permissionGroups.flatMap((group) =>
            group.permissions
                .filter((item) => item.selected)
                .map((item) => item.slug),
        ),
    );

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const nameError = validateName(name);
        if (nameError) {
            result.name = nameError;
        }
        const slugError = validateSlug(slug);
        if (slugError) {
            result.slug = slugError;
        }
        if (isPlatform && !isEdit && companyId === '') {
            result.company_id = 'Please select a company.';
        }
        if (description.trim().length > 2000) {
            result.description = 'Description must not exceed 2000 characters.';
        }
        return result;
    }, [name, slug, isPlatform, isEdit, companyId, description]);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: role?.name ?? '',
            slug: role?.slug ?? '',
            description: role?.description ?? '',
            companyId:
                defaultCompanyId !== null ? String(defaultCompanyId) : '',
            isActive: role?.is_active ?? true,
            selected: permissionGroups.flatMap((group) =>
                group.permissions
                    .filter((item) => item.selected)
                    .map((item) => item.slug),
            ),
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                slug,
                description,
                companyId,
                isActive,
                selected: [...selected].sort(),
            }),
        [name, slug, description, companyId, isActive, selected],
    );

    const isDirty = snapshot !== initialSnapshot.current;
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

    const handleNameChange = (value: string): void => {
        setName(value);
        if (!isEdit && !slugTouched) {
            setSlug(
                value
                    .toLowerCase()
                    .trim()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '')
                    .slice(0, 100),
            );
        }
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

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/admin/roles');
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
                                Role Management
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Role' : 'Create Role'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update role details and permission assignments.'
                                    : 'Define a company role and choose exactly what it can access.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/admin/roles">
                                <ArrowLeft className="size-4" />
                                Back to Roles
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

                    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.7fr)]">
                        <div className="grid gap-4">
                            <FormSection
                                title="Role Information"
                                description="Identity of this role within its company."
                                icon={<Shield className="size-4" />}
                            >
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <FormField
                                        id="name"
                                        label="Role Name"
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
                                            placeholder="e.g. Inventory Manager"
                                            readOnly={isSystem}
                                            aria-invalid={
                                                !!visibleError(
                                                    'name',
                                                    errors.name as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                            onChange={(event) =>
                                                handleNameChange(
                                                    event.target.value,
                                                )
                                            }
                                            onBlur={() => markTouched('name')}
                                            className="h-9"
                                        />
                                    </FormField>
                                    <FormField
                                        id="slug"
                                        label="Role Code"
                                        required
                                        error={visibleError(
                                            'slug',
                                            errors.slug as string | undefined,
                                        )}
                                        hint={
                                            isSystem
                                                ? 'Locked for system roles.'
                                                : 'Unique within the company. Lowercase, numbers, - and _ only.'
                                        }
                                    >
                                        <Input
                                            id="slug"
                                            name="slug"
                                            value={slug}
                                            maxLength={100}
                                            placeholder="e.g. inventory_manager"
                                            spellCheck={false}
                                            autoComplete="off"
                                            readOnly={isSystem}
                                            aria-invalid={
                                                !!visibleError(
                                                    'slug',
                                                    errors.slug as
                                                        | string
                                                        | undefined,
                                                )
                                            }
                                            onChange={(event) => {
                                                setSlugTouched(true);
                                                setSlug(
                                                    event.target.value.toLowerCase(),
                                                );
                                            }}
                                            onBlur={() => markTouched('slug')}
                                            className="h-9 font-mono"
                                        />
                                    </FormField>
                                </div>

                                {isSystem && (
                                    <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                                        <Lock className="mt-0.5 size-3.5 shrink-0" />
                                        This is a system role. Its name and code
                                        are protected and cannot be changed.
                                        Permission assignment remains available.
                                    </p>
                                )}

                                {!isEdit && isPlatform && (
                                    <FormField
                                        id="company_id"
                                        label="Company"
                                        required
                                        error={visibleError(
                                            'company_id',
                                            errors.company_id as
                                                | string
                                                | undefined,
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
                                                setCompanyId(
                                                    event.target.value,
                                                );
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
                                )}
                                {isEdit && (
                                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-600">
                                        Company:{' '}
                                        <span className="font-semibold text-slate-800">
                                            {role?.company?.name ??
                                                'Unknown company'}
                                        </span>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            Roles cannot be transferred between
                                            companies.
                                        </p>
                                    </div>
                                )}

                                <FormField
                                    id="description"
                                    label="Description"
                                    error={visibleError(
                                        'description',
                                        errors.description as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Optional · shown to administrators when assigning roles"
                                >
                                    <textarea
                                        id="description"
                                        name="description"
                                        value={description}
                                        maxLength={2000}
                                        rows={3}
                                        placeholder="What is this role responsible for?"
                                        aria-invalid={
                                            !!visibleError(
                                                'description',
                                                errors.description as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setDescription(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('description')
                                        }
                                        className="border-input focus-visible:ring-ring min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    />
                                </FormField>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div>
                                        <ToggleSwitch
                                            id="is_active"
                                            label="Active Role"
                                            description="Only active roles grant their permissions."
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
                                            errors.is_active as
                                                | string
                                                | undefined,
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
                                    {!isEdit && isPlatform && (
                                        <div>
                                            <ToggleSwitch
                                                id="is_system"
                                                label="System Role"
                                                description="Protected from deletion and renaming."
                                                checked={isSystemFlag}
                                                onChange={setIsSystemFlag}
                                            />
                                            <input
                                                type="hidden"
                                                name="is_system"
                                                value={isSystemFlag ? '1' : '0'}
                                            />
                                        </div>
                                    )}
                                </div>
                            </FormSection>

                            <FormSection
                                title="Permissions"
                                description="Choose exactly what holders of this role can access."
                                icon={<ListChecks className="size-4" />}
                            >
                                <PermissionSelector
                                    groups={permissionGroups}
                                    selected={selected}
                                    onChange={(next) => {
                                        setSelected(next);
                                        markTouched('permissions');
                                    }}
                                    serverError={
                                        (errors.permissions as
                                            | string
                                            | undefined) ??
                                        (errors['permissions.0'] as
                                            | string
                                            | undefined)
                                    }
                                />
                                {selected.map((slug) => (
                                    <input
                                        key={slug}
                                        type="hidden"
                                        name="permissions[]"
                                        value={slug}
                                    />
                                ))}
                            </FormSection>
                        </div>

                        <aside className="grid gap-4 xl:sticky xl:top-4">
                            <FormSection
                                title="Role Summary"
                                description="Live overview of this role."
                                icon={<Cog className="size-4" />}
                            >
                                <dl className="grid gap-2 text-sm">
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="text-slate-500">Type</dt>
                                        <dd className="font-semibold text-slate-800">
                                            {isSystem || isSystemFlag
                                                ? 'System Role'
                                                : 'Company Role'}
                                        </dd>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="text-slate-500">
                                            Permissions
                                        </dt>
                                        <dd className="font-semibold text-slate-800 tabular-nums">
                                            {selected.length}
                                        </dd>
                                    </div>
                                    {isEdit && (
                                        <>
                                            <div className="flex items-center justify-between gap-3">
                                                <dt className="text-slate-500">
                                                    Assigned users
                                                </dt>
                                                <dd className="font-semibold text-slate-800 tabular-nums">
                                                    {role?.users_count ?? 0}
                                                </dd>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                                <dt className="text-slate-500">
                                                    Company
                                                </dt>
                                                <dd className="max-w-40 truncate font-semibold text-slate-800">
                                                    {role?.company?.name ?? '—'}
                                                </dd>
                                            </div>
                                        </>
                                    )}
                                </dl>
                            </FormSection>

                            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                                <Button
                                    type="submit"
                                    disabled={processing}
                                    onClick={handleSubmitClick}
                                    className="w-full bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                                >
                                    {processing && (
                                        <LoaderCircle className="size-4 animate-spin" />
                                    )}
                                    {processing
                                        ? isEdit
                                            ? 'Updating...'
                                            : 'Saving...'
                                        : isEdit
                                          ? 'Update Role'
                                          : 'Save Role'}
                                </Button>
                                <Button
                                    variant="outline"
                                    asChild
                                    className="w-full"
                                >
                                    <Link href="/admin/roles">Cancel</Link>
                                </Button>
                            </div>
                        </aside>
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

export function RoleTypeBadge({ isSystem }: { isSystem: boolean }) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                isSystem
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-700',
            )}
        >
            {isSystem && <Lock className="size-3" />}
            {isSystem ? 'System Role' : 'Company Role'}
        </span>
    );
}

export function RoleStatusBadge({ isActive }: { isActive: boolean }) {
    return (
        <span className="flex items-center gap-1.5">
            <span
                className={cn(
                    'size-2 shrink-0 rounded-full',
                    isActive ? 'bg-emerald-500' : 'bg-slate-400',
                )}
            />
            <span
                className={cn(
                    'text-xs font-semibold',
                    isActive ? 'text-emerald-700' : 'text-slate-500',
                )}
            >
                {isActive ? 'Active' : 'Inactive'}
            </span>
        </span>
    );
}

export function RoleAvatar() {
    return (
        <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]"
        >
            <Shield className="size-4" />
        </span>
    );
}
