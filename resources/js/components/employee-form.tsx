import { Form, Link, router } from '@inertiajs/react';
import { ArrowLeft, IdCard, LoaderCircle, TriangleAlert } from 'lucide-react';
import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent as ReactMouseEvent,
} from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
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
    CommissionBranchOption,
    CommissionCompanyOption,
    CommissionUserOption,
    Employee,
} from '@/types/commission';

const ERROR_ORDER = [
    'company_id',
    'branch_id',
    'employee_code',
    'user_id',
    'designation',
    'hire_date',
    'commission_rate',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export function EmployeeForm({
    employee,
    companies,
    companyName,
    branchOptions,
    userOptions,
}: {
    employee?: Employee;
    companies: CommissionCompanyOption[];
    companyName: string | null;
    branchOptions: CommissionBranchOption[];
    userOptions: CommissionUserOption[];
}) {
    const isEdit = employee !== undefined;
    const action = isEdit ? `/employees/${employee.id}` : '/employees';
    const isPlatform = companies.length > 0;
    const today = new Date().toISOString().slice(0, 10);

    const [companyId, setCompanyId] = useState(
        employee ? String(employee.company_id) : '',
    );
    const [branchId, setBranchId] = useState(
        employee?.branch_id ? String(employee.branch_id) : '',
    );
    const [code, setCode] = useState(employee?.employee_code ?? '');
    const [userId, setUserId] = useState(
        employee?.user_id ? String(employee.user_id) : '',
    );
    const [designation, setDesignation] = useState(employee?.designation ?? '');
    const [department, setDepartment] = useState(employee?.department ?? '');
    const [hireDate, setHireDate] = useState(
        typeof employee?.hire_date === 'string'
            ? employee.hire_date.slice(0, 10)
            : '',
    );
    const [rate, setRate] = useState(
        employee?.commission_rate !== null &&
            employee?.commission_rate !== undefined
            ? String(employee.commission_rate)
            : '',
    );
    const [isActive, setIsActive] = useState(employee?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            companyId: employee ? String(employee.company_id) : '',
            branchId: employee?.branch_id ? String(employee.branch_id) : '',
            code: employee?.employee_code ?? '',
            userId: employee?.user_id ? String(employee.user_id) : '',
            designation: employee?.designation ?? '',
            department: employee?.department ?? '',
            hireDate:
                typeof employee?.hire_date === 'string'
                    ? employee.hire_date.slice(0, 10)
                    : '',
            rate:
                employee?.commission_rate !== null &&
                employee?.commission_rate !== undefined
                    ? String(employee.commission_rate)
                    : '',
            isActive: employee?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                companyId,
                branchId,
                code,
                userId,
                designation,
                department,
                hireDate,
                rate,
                isActive,
            }),
        [
            companyId,
            branchId,
            code,
            userId,
            designation,
            department,
            hireDate,
            rate,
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
        if (branchId === '') {
            result.branch_id = 'Select a branch.';
        }
        if (code.trim() === '') {
            result.employee_code = 'Employee code is required.';
        }
        if (hireDate !== '' && hireDate > today) {
            result.hire_date = 'The hire date cannot be in the future.';
        }
        if (rate.trim() !== '') {
            if (!/^\d{1,3}(\.\d{1,2})?$/.test(rate.trim())) {
                result.commission_rate =
                    'Rate must be a number with max 2 decimals.';
            } else if (Number(rate) > 100) {
                result.commission_rate =
                    'The commission rate must not exceed 100%.';
            }
        }
        return result;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isPlatform, companyId, branchId, code, hireDate, rate]);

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

    const backHref = isEdit ? `/employees/${employee?.id}` : '/employees';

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
        router.visit(pendingUrlRef.current ?? '/employees');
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
                                Management · Employees
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Employee' : 'Add Employee'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update profile, branch and default commission rate.'
                                    : 'Register an employee eligible for sales commissions.'}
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
                            title="Employee Details"
                            description="Identity, branch and login link."
                            icon={<IdCard className="size-4" />}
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
                                    id="employee_code"
                                    label="Employee Code"
                                    required
                                    error={visibleError(
                                        'employee_code',
                                        errors.employee_code as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Unique within your company."
                                >
                                    <Input
                                        id="employee_code"
                                        name="employee_code"
                                        value={code}
                                        maxLength={100}
                                        placeholder="e.g. EMP-001"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'employee_code',
                                                errors.employee_code as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setCode(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('employee_code')
                                        }
                                        className="h-9 font-mono"
                                    />
                                </FormField>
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
                            </div>
                            <FormField
                                id="user_id"
                                label="Linked Login"
                                error={visibleError(
                                    'user_id',
                                    errors.user_id as string | undefined,
                                )}
                                hint="Optional. Links the employee to a staff login account."
                            >
                                <select
                                    id="user_id"
                                    name="user_id"
                                    value={userId}
                                    onChange={(event) => {
                                        setUserId(event.target.value);
                                        markTouched('user_id');
                                    }}
                                    className={selectClassName}
                                >
                                    <option value="">No login linked</option>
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
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="designation"
                                    label="Designation"
                                    error={visibleError(
                                        'designation',
                                        errors.designation as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="designation"
                                        name="designation"
                                        value={designation}
                                        maxLength={255}
                                        placeholder="e.g. Sales Assistant"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setDesignation(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('designation')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="department"
                                    label="Department"
                                    error={visibleError(
                                        'department',
                                        errors.department as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="department"
                                        name="department"
                                        value={department}
                                        maxLength={255}
                                        placeholder="e.g. Retail"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setDepartment(event.target.value)
                                        }
                                        onBlur={() => markTouched('department')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="hire_date"
                                    label="Hire Date"
                                    error={visibleError(
                                        'hire_date',
                                        errors.hire_date as string | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="hire_date"
                                        name="hire_date"
                                        value={hireDate}
                                        max={today}
                                        onChange={setHireDate}
                                        onBlur={() => markTouched('hire_date')}
                                        ariaInvalid={
                                            !!visibleError(
                                                'hire_date',
                                                errors.hire_date as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="commission_rate"
                                    label="Default Commission Rate %"
                                    error={visibleError(
                                        'commission_rate',
                                        errors.commission_rate as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Suggested rate when recording commissions."
                                >
                                    <Input
                                        id="commission_rate"
                                        name="commission_rate"
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={rate}
                                        inputMode="decimal"
                                        placeholder="e.g. 5.00"
                                        onChange={(event) =>
                                            setRate(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('commission_rate')
                                        }
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            </div>
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Employee"
                                    description="Inactive employees cannot earn new commissions."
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
                                        : 'Creating Employee...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Employee'}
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
