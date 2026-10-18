import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Boxes,
    Building2,
    LoaderCircle,
    MapPin,
    Package,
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
import type {
    Warehouse,
    WarehouseBranch,
    WarehouseCompany,
    WarehouseManager,
} from '@/types/warehouse';

const TYPES = [
    { value: 'store', label: 'Store' },
    { value: 'cold', label: 'Cold Storage' },
    { value: 'central', label: 'Central Warehouse' },
];

const TEMPERATURE_ZONES = [
    { value: 'ambient', label: 'Ambient' },
    { value: 'refrigerated', label: 'Refrigerated' },
    { value: 'frozen', label: 'Frozen' },
];

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Warehouse name is required.';
    }
    if (name.length < 2) {
        return 'Warehouse name must be at least 2 characters.';
    }
    if (name.length > 150) {
        return 'Warehouse name must not exceed 150 characters.';
    }
    return undefined;
}

function validateCode(value: string): string | undefined {
    const code = value.trim();
    if (code === '') {
        return 'Warehouse code is required.';
    }
    if (code.length > 50) {
        return 'Warehouse code must not exceed 50 characters.';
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
    if (phone.length > 50) {
        return 'Phone number must not exceed 50 characters.';
    }
    return undefined;
}

function validateCapacity(value: string): string | undefined {
    const capacity = value.trim();
    if (capacity === '') {
        return undefined;
    }
    const amount = Number(capacity);
    if (!Number.isFinite(amount)) {
        return 'Enter a valid storage capacity.';
    }
    if (amount < 0) {
        return 'Storage capacity cannot be negative.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'name',
    'code',
    'company_id',
    'type',
    'temperature_zone',
    'branch_id',
    'manager_id',
    'capacity',
    'phone',
    'address',
    'is_default',
    'is_active',
];

export function WarehouseForm({
    warehouse,
    branches,
    managers,
    companies,
    companyName,
    hasDefaultWarehouse = false,
}: {
    warehouse?: Warehouse;
    branches: WarehouseBranch[];
    managers: WarehouseManager[];
    companies: WarehouseCompany[];
    companyName: string | null;
    hasDefaultWarehouse?: boolean;
}) {
    const isEdit = warehouse !== undefined;
    const action = isEdit ? `/warehouses/${warehouse.id}` : '/warehouses';

    const [name, setName] = useState(warehouse?.name ?? '');
    const [code, setCode] = useState(warehouse?.code ?? '');
    const [type, setType] = useState<string>(warehouse?.type ?? 'store');
    const [temperatureZone, setTemperatureZone] = useState<string>(
        warehouse?.temperature_zone ?? 'ambient',
    );
    const [branchId, setBranchId] = useState(
        warehouse?.branch_id ? String(warehouse.branch_id) : '',
    );
    const [managerId, setManagerId] = useState(
        warehouse?.manager_id ? String(warehouse.manager_id) : '',
    );
    const [capacity, setCapacity] = useState(warehouse?.capacity ?? '');
    const [phone, setPhone] = useState(warehouse?.phone ?? '');
    const [address, setAddress] = useState(warehouse?.address ?? '');
    const [isDefault, setIsDefault] = useState(warehouse?.is_default ?? false);
    const [isActive, setIsActive] = useState(warehouse?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);
    const [showDefaultNotice, setShowDefaultNotice] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: warehouse?.name ?? '',
            code: warehouse?.code ?? '',
            type: warehouse?.type ?? 'store',
            temperatureZone: warehouse?.temperature_zone ?? 'ambient',
            branchId: warehouse?.branch_id ? String(warehouse.branch_id) : '',
            managerId: warehouse?.manager_id
                ? String(warehouse.manager_id)
                : '',
            capacity: warehouse?.capacity ?? '',
            phone: warehouse?.phone ?? '',
            address: warehouse?.address ?? '',
            isDefault: warehouse?.is_default ?? false,
            isActive: warehouse?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                code,
                type,
                temperatureZone,
                branchId,
                managerId,
                capacity,
                phone,
                address,
                isDefault,
                isActive,
            }),
        [
            name,
            code,
            type,
            temperatureZone,
            branchId,
            managerId,
            capacity,
            phone,
            address,
            isDefault,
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
        const codeError = validateCode(code);
        if (codeError) {
            result.code = codeError;
        }
        const phoneError = validatePhone(phone);
        if (phoneError) {
            result.phone = phoneError;
        }
        const capacityError = validateCapacity(capacity);
        if (capacityError) {
            result.capacity = capacityError;
        }
        if (type.trim() === '') {
            result.type = 'Please select a valid warehouse type.';
        }
        if (temperatureZone.trim() === '') {
            result.temperature_zone =
                'Please select a valid temperature zone.';
        }
        if (isDefault && !isActive) {
            result.is_default = 'A default warehouse must be active.';
        }
        return result;
    }, [name, code, phone, capacity, type, temperatureZone, isDefault, isActive]);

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

    const branchOptions = useMemo(
        () =>
            branches.map((branch) => ({
                value: String(branch.id),
                label: branch.name,
            })),
        [branches],
    );

    const managerOptions = useMemo(
        () =>
            managers.map((manager) => ({
                value: String(manager.id),
                label: `${manager.name}${manager.email ? ` · ${manager.email}` : ''}`,
            })),
        [managers],
    );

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
            router.visit('/warehouses');
            return;
        }
        pendingUrlRef.current = '/warehouses';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/warehouses');
    };

    const handleDefaultToggle = (next: boolean): void => {
        setIsDefault(next);
        markTouched('is_default');
        if (next && hasDefaultWarehouse && (warehouse?.is_default ?? false) === false) {
            setShowDefaultNotice(true);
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
                                Warehouse Management
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Warehouse' : 'Create Warehouse'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update warehouse configuration and operational details.'
                                    : 'Create and configure a warehouse for inventory storage and operations.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/warehouses">
                                <ArrowLeft className="size-4" />
                                Back to Warehouses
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
                            description="Define the warehouse identity and operating status."
                            icon={<Boxes className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Warehouse Name"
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
                                        placeholder="e.g. Dhanmondi Storage"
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
                                    id="code"
                                    label="Warehouse Code"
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
                                        placeholder="e.g. DHK-WH-001"
                                        spellCheck={false}
                                        autoComplete="off"
                                        aria-invalid={!!visibleError('code', errors.code as string | undefined)}
                                        onChange={(event) =>
                                            setCode(
                                                event.target.value
                                                    .toUpperCase()
                                                    .replace(
                                                        /[^A-Z0-9_-]/g,
                                                        '',
                                                    )
                                                    .slice(0, 50),
                                            )
                                        }
                                        onBlur={() => markTouched('code')}
                                        className="h-9 font-mono uppercase"
                                    />
                                </FormField>
                                <FormField
                                    id="type"
                                    label="Warehouse Type"
                                    required
                                    error={visibleError(
                                        'type',
                                        errors.type as string | undefined,
                                    )}
                                >
                                    <select
                                        id="type"
                                        name="type"
                                        value={type}
                                        onChange={(event) => {
                                            setType(event.target.value);
                                            markTouched('type');
                                        }}
                                        aria-invalid={!!visibleError('type', errors.type as string | undefined)}
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        {TYPES.map((option) => (
                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <div>
                                    <ToggleSwitch
                                        id="is_active"
                                        label="Active Warehouse"
                                        description="Inactive warehouses cannot be used for normal inventory operations."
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
                            <div>
                                <ToggleSwitch
                                    id="is_default"
                                    label="Default Warehouse"
                                    description="The default warehouse is pre-selected across inventory operations."
                                    checked={isDefault}
                                    onChange={handleDefaultToggle}
                                />
                                <input
                                    type="hidden"
                                    name="is_default"
                                    value={isDefault ? '1' : '0'}
                                />
                                {visibleError(
                                    'is_default',
                                    errors.is_default as string | undefined,
                                ) && (
                                    <p className="mt-1 text-xs leading-4 text-red-600">
                                        {visibleError('is_default', errors.is_default as string | undefined)}
                                    </p>
                                )}
                            </div>
                        </FormSection>

                        <FormSection
                            title="Location & Assignment"
                            description="Attach this warehouse to a company and branch."
                            icon={<Building2 className="size-4" />}
                        >
                            {!isEdit && companies.length > 0 ? (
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
                            ) : (
                                companyName && (
                                    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                                            <Building2 className="size-4" />
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block text-xs text-slate-500">
                                                Company
                                            </span>
                                            <span className="block truncate text-sm font-medium text-slate-800">
                                                {companyName}
                                            </span>
                                        </span>
                                    </div>
                                )
                            )}
                            <FormField
                                id="branch_id"
                                label="Branch"
                                error={visibleError(
                                    'branch_id',
                                    errors.branch_id as string | undefined,
                                )}
                                hint="Only branches from your company are listed."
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
                                    placeholder="Select branch"
                                    searchPlaceholder="Search branches..."
                                    emptyText="No branches available for this company."
                                    clearLabel="No branch assigned"
                                    ariaInvalid={!!visibleError('branch_id', errors.branch_id as string | undefined)}
                                />
                            </FormField>
                        </FormSection>

                        <FormSection
                            title="Storage Configuration"
                            description="Temperature control and storage capacity."
                            icon={<Package className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="temperature_zone"
                                    label="Temperature Zone"
                                    required
                                    error={visibleError(
                                        'temperature_zone',
                                        errors.temperature_zone as string | undefined,
                                    )}
                                >
                                    <select
                                        id="temperature_zone"
                                        name="temperature_zone"
                                        value={temperatureZone}
                                        onChange={(event) => {
                                            setTemperatureZone(
                                                event.target.value,
                                            );
                                            markTouched('temperature_zone');
                                        }}
                                        aria-invalid={!!visibleError('temperature_zone', errors.temperature_zone as string | undefined)}
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                    >
                                        {TEMPERATURE_ZONES.map((option) => (
                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <FormField
                                    id="capacity"
                                    label="Storage Capacity"
                                    error={visibleError(
                                        'capacity',
                                        errors.capacity as string | undefined,
                                    )}
                                    hint="Optional · capacity has no assumed unit."
                                >
                                    <Input
                                        id="capacity"
                                        name="capacity"
                                        type="number"
                                        step="0.001"
                                        min="0"
                                        value={capacity}
                                        placeholder="e.g. 500"
                                        inputMode="decimal"
                                        aria-invalid={!!visibleError('capacity', errors.capacity as string | undefined)}
                                        onChange={(event) =>
                                            setCapacity(event.target.value)
                                        }
                                        onBlur={() => markTouched('capacity')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Management"
                            description="Assign an authorized manager and warehouse contact."
                            icon={<Users className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="manager_id"
                                    label="Warehouse Manager"
                                    error={visibleError(
                                        'manager_id',
                                        errors.manager_id as string | undefined,
                                    )}
                                    hint="Only active users from your company are listed."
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
                                        searchPlaceholder="Search warehouse manager..."
                                        emptyText="No eligible warehouse managers available."
                                        clearLabel="No manager assigned"
                                        ariaInvalid={!!visibleError('manager_id', errors.manager_id as string | undefined)}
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
                            </div>
                        </FormSection>

                        <FormSection
                            title="Address"
                            description="Physical location of this warehouse."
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
                                    placeholder="e.g. Plot 7, Industrial Area, Gazipur"
                                    autoComplete="street-address"
                                    aria-invalid={!!visibleError('address', errors.address as string | undefined)}
                                    onChange={(event) =>
                                        setAddress(event.target.value)
                                    }
                                    onBlur={() => markTouched('address')}
                                    className="h-9"
                                />
                            </FormField>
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
                                        : 'Creating Warehouse...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Warehouse'}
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
                        open={showDefaultNotice}
                        onOpenChange={setShowDefaultNotice}
                    >
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>
                                    Replace default warehouse?
                                </DialogTitle>
                                <DialogDescription>
                                    Another default warehouse already exists
                                    for this company. Saving this warehouse as
                                    default will replace it.
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setIsDefault(false);
                                        setShowDefaultNotice(false);
                                    }}
                                >
                                    Keep current
                                </Button>
                                <Button
                                    type="button"
                                    onClick={() => setShowDefaultNotice(false)}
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
