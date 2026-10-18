import { Form, Link, router } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Store, TriangleAlert } from 'lucide-react';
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
import type {
    CashRegister,
    CashRegisterBranchOption,
    CashRegisterCompanyOption,
    CashRegisterUserOption,
} from '@/types/cash-register';

const ERROR_ORDER = [
    'company_id',
    'branch_id',
    'name',
    'code',
    'location',
    'assigned_user_id',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export function CashRegisterForm({
    register,
    companies,
    companyName,
    branchOptions,
    userOptions,
}: {
    register?: CashRegister;
    companies: CashRegisterCompanyOption[];
    companyName: string | null;
    branchOptions: CashRegisterBranchOption[];
    userOptions: CashRegisterUserOption[];
}) {
    const isEdit = register !== undefined;
    const action = isEdit
        ? `/cash-registers/${register.id}`
        : '/cash-registers';
    const isPlatform = companies.length > 0;

    const [companyId, setCompanyId] = useState(
        register ? String(register.company_id) : '',
    );
    const [branchId, setBranchId] = useState(
        register?.branch_id ? String(register.branch_id) : '',
    );
    const [name, setName] = useState(register?.name ?? '');
    const [code, setCode] = useState(register?.code ?? '');
    const [location, setLocation] = useState(register?.location ?? '');
    const [assignedUserId, setAssignedUserId] = useState(
        register?.assigned_user_id ? String(register.assigned_user_id) : '',
    );
    const [isActive, setIsActive] = useState(register?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            companyId: register ? String(register.company_id) : '',
            branchId: register?.branch_id ? String(register.branch_id) : '',
            name: register?.name ?? '',
            code: register?.code ?? '',
            location: register?.location ?? '',
            assignedUserId: register?.assigned_user_id
                ? String(register.assigned_user_id)
                : '',
            isActive: register?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                companyId,
                branchId,
                name,
                code,
                location,
                assignedUserId,
                isActive,
            }),
        [companyId, branchId, name, code, location, assignedUserId, isActive],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        if (isPlatform && companyId === '') {
            result.company_id = 'Select a company.';
        }
        if (branchId === '') {
            result.branch_id = 'Select a branch.';
        }
        if (name.trim().replace(/\s+/g, ' ').length < 2) {
            result.name =
                name.trim() === ''
                    ? 'Register name is required.'
                    : 'Register name must be at least 2 characters.';
        }
        if (code.trim() === '') {
            result.code = 'Register code is required.';
        }
        return result;
    }, [isPlatform, companyId, branchId, name, code]);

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

    const backHref = isEdit
        ? `/cash-registers/${register?.id}`
        : '/cash-registers';

    const handleCancel = (): void => {
        if (!isDirty) {
            router.visit(backHref);
            return;
        }
        pendingUrlRef.current = backHref;
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/cash-registers');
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
                                Sales · Cash Registers
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Register' : 'Add Register'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update register details and cashier assignment.'
                                    : 'Add a till to a branch so sessions can be opened on it.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href={backHref}>
                                <ArrowLeft className="size-4" />
                                Back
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
                            title="Register Details"
                            description="Branch placement and cashier assignment."
                            icon={<Store className="size-4" />}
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
                                    label="Register Name"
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
                                        placeholder="e.g. Front Counter"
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
                                    label="Register Code"
                                    required
                                    error={visibleError(
                                        'code',
                                        errors.code as string | undefined,
                                    )}
                                    hint="Unique within the branch."
                                >
                                    <Input
                                        id="code"
                                        name="code"
                                        value={code}
                                        maxLength={100}
                                        placeholder="e.g. R1"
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
                                    id="branch_id"
                                    label="Branch"
                                    required
                                    error={visibleError(
                                        'branch_id',
                                        errors.branch_id as string | undefined,
                                    )}
                                >
                                    <select
                                        id="branch_id"
                                        name="branch_id"
                                        value={branchId}
                                        onChange={(event) => {
                                            setBranchId(event.target.value);
                                            markTouched('branch_id');
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="">Select branch</option>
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
                                <FormField
                                    id="assigned_user_id"
                                    label="Assigned Cashier"
                                    error={visibleError(
                                        'assigned_user_id',
                                        errors.assigned_user_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Optional default operator."
                                >
                                    <select
                                        id="assigned_user_id"
                                        name="assigned_user_id"
                                        value={assignedUserId}
                                        onChange={(event) => {
                                            setAssignedUserId(
                                                event.target.value,
                                            );
                                            markTouched('assigned_user_id');
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="">Unassigned</option>
                                        {userOptions.map((option) => (
                                            <option
                                                key={option.id}
                                                value={String(option.id)}
                                            >
                                                {option.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            </div>
                            <FormField
                                id="location"
                                label="Location"
                                error={visibleError(
                                    'location',
                                    errors.location as string | undefined,
                                )}
                            >
                                <Input
                                    id="location"
                                    name="location"
                                    value={location}
                                    maxLength={255}
                                    placeholder="e.g. Ground floor, left aisle"
                                    autoComplete="off"
                                    onChange={(event) =>
                                        setLocation(event.target.value)
                                    }
                                    onBlur={() => markTouched('location')}
                                    className="h-9"
                                />
                            </FormField>
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Register"
                                    description="Sessions can only be opened on active registers."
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
                                        : 'Creating Register...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Register'}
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
