import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    BadgePercent,
    LoaderCircle,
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
import { DatePicker } from '@/components/date-picker';
import { FormField, FormSection } from '@/components/form-field';
import { FormSubmitWatcher, focusFirstError } from '@/components/form-controls';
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
    CommissionEmployeeOption,
    EmployeeCommission,
} from '@/types/commission';

const ERROR_ORDER = [
    'company_id',
    'branch_id',
    'employee_id',
    'sale_id',
    'commission_type',
    'sale_amount',
    'commission_rate',
    'commission_amount',
    'period_start',
    'period_end',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

function computePreview(
    type: string,
    saleAmount: string,
    rate: string,
    flat: string,
    currency: string | null,
): string {
    const code = currency && currency.trim() !== '' ? `${currency} ` : '';
    if (type === 'fixed') {
        const parsed = Number(flat);
        if (flat.trim() === '' || Number.isNaN(parsed)) {
            return '—';
        }
        return `${code}${parsed.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    const sale = Number(saleAmount);
    const pct = Number(rate);
    if (
        saleAmount.trim() === '' ||
        rate.trim() === '' ||
        Number.isNaN(sale) ||
        Number.isNaN(pct)
    ) {
        return '—';
    }
    return `${code}${((sale * pct) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function CommissionForm({
    commission,
    companies,
    companyName,
    companyCurrency,
    branchOptions,
    employeeOptions,
}: {
    commission?: EmployeeCommission;
    companies: CommissionCompanyOption[];
    companyName: string | null;
    companyCurrency: string | null;
    branchOptions: CommissionBranchOption[];
    employeeOptions: CommissionEmployeeOption[];
}) {
    const isEdit = commission !== undefined;
    const action = isEdit
        ? `/expenses/commissions/${commission.id}`
        : '/expenses/commissions';
    const isPlatform = companies.length > 0;

    const [companyId, setCompanyId] = useState(
        commission ? String(commission.company_id) : '',
    );
    const [branchId, setBranchId] = useState(
        commission?.branch_id ? String(commission.branch_id) : '',
    );
    const [employeeId, setEmployeeId] = useState(
        commission?.employee_id ? String(commission.employee_id) : '',
    );
    const [saleId, setSaleId] = useState(
        commission?.sale_id ? String(commission.sale_id) : '',
    );
    const [type, setType] = useState<string>(
        commission?.commission_type ?? 'percentage',
    );
    const [saleAmount, setSaleAmount] = useState(
        commission?.sale_amount !== null &&
            commission?.sale_amount !== undefined
            ? String(commission.sale_amount)
            : '',
    );
    const [rate, setRate] = useState(
        commission?.commission_rate !== null &&
            commission?.commission_rate !== undefined &&
            commission.commission_type === 'percentage'
            ? String(commission.commission_rate)
            : '',
    );
    const [flatAmount, setFlatAmount] = useState(
        commission?.commission_type === 'fixed' &&
            commission?.commission_amount !== null &&
            commission?.commission_amount !== undefined
            ? String(commission.commission_amount)
            : '',
    );
    const [periodStart, setPeriodStart] = useState(
        typeof commission?.period_start === 'string'
            ? commission.period_start.slice(0, 10)
            : '',
    );
    const [periodEnd, setPeriodEnd] = useState(
        typeof commission?.period_end === 'string'
            ? commission.period_end.slice(0, 10)
            : '',
    );

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const selectedEmployee = useMemo(
        () =>
            employeeOptions.find((option) => String(option.id) === employeeId),
        [employeeOptions, employeeId],
    );

    useEffect(() => {
        if (
            selectedEmployee?.commission_rate &&
            type === 'percentage' &&
            rate === '' &&
            !isEdit
        ) {
            setRate(selectedEmployee.commission_rate);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedEmployee, type]);

    const initialSnapshot = useRef(
        JSON.stringify({
            companyId: commission ? String(commission.company_id) : '',
            branchId: commission?.branch_id ? String(commission.branch_id) : '',
            employeeId: commission?.employee_id
                ? String(commission.employee_id)
                : '',
            saleId: commission?.sale_id ? String(commission.sale_id) : '',
            type: commission?.commission_type ?? 'percentage',
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                companyId,
                branchId,
                employeeId,
                saleId,
                type,
                saleAmount,
                rate,
                flatAmount,
                periodStart,
                periodEnd,
            }),
        [
            companyId,
            branchId,
            employeeId,
            saleId,
            type,
            saleAmount,
            rate,
            flatAmount,
            periodStart,
            periodEnd,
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
        if (employeeId === '') {
            result.employee_id = 'Select an employee.';
        }
        if (type === 'percentage') {
            if (
                saleAmount.trim() === '' ||
                !/^\d{1,10}(\.\d{1,2})?$/.test(saleAmount.trim()) ||
                Number(saleAmount) <= 0
            ) {
                result.sale_amount = 'Enter a sale amount greater than zero.';
            }
            if (
                rate.trim() === '' ||
                Number.isNaN(Number(rate)) ||
                Number(rate) <= 0 ||
                Number(rate) > 100
            ) {
                result.commission_rate = 'Enter a rate between 0 and 100%.';
            }
        } else {
            if (
                flatAmount.trim() === '' ||
                !/^\d{1,10}(\.\d{1,2})?$/.test(flatAmount.trim()) ||
                Number(flatAmount) <= 0
            ) {
                result.commission_amount =
                    'Enter a fixed amount greater than zero.';
            }
        }
        if (periodStart !== '' && periodEnd !== '' && periodEnd < periodStart) {
            result.period_end =
                'The period end must be on or after the period start.';
        }
        return result;
    }, [
        isPlatform,
        companyId,
        branchId,
        employeeId,
        type,
        saleAmount,
        rate,
        flatAmount,
        periodStart,
        periodEnd,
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

    const backHref = isEdit
        ? `/expenses/commissions/${commission?.id}`
        : '/expenses/commissions';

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
        router.visit(pendingUrlRef.current ?? '/expenses/commissions');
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
                                Expenses · Commissions
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit
                                    ? 'Edit Commission'
                                    : 'Record Commission'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update a pending commission. Approved and paid entries are locked.'
                                    : 'Record a commission as pending, then approve and pay it.'}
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
                            title="Commission Details"
                            description="Employee, sale reference and payout basis."
                            icon={<BadgePercent className="size-4" />}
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
                                    id="employee_id"
                                    label="Employee"
                                    required
                                    error={visibleError(
                                        'employee_id',
                                        errors.employee_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint={
                                        selectedEmployee?.designation
                                            ? `${selectedEmployee.designation} · default ${selectedEmployee.commission_rate ?? 0}%`
                                            : 'Only active employees are listed.'
                                    }
                                >
                                    <select
                                        id="employee_id"
                                        name="employee_id"
                                        value={employeeId}
                                        onChange={(event) => {
                                            setEmployeeId(event.target.value);
                                            markTouched('employee_id');
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="">
                                            Select employee
                                        </option>
                                        {employeeOptions.map((option) => (
                                            <option
                                                key={option.id}
                                                value={String(option.id)}
                                            >
                                                {option.employee_code}
                                                {option.designation
                                                    ? ` · ${option.designation}`
                                                    : ''}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="commission_type"
                                    label="Commission Type"
                                    required
                                    error={visibleError(
                                        'commission_type',
                                        errors.commission_type as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <select
                                        id="commission_type"
                                        name="commission_type"
                                        value={type}
                                        onChange={(event) => {
                                            setType(event.target.value);
                                            markTouched('commission_type');
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="percentage">
                                            Percentage of sale
                                        </option>
                                        <option value="fixed">
                                            Fixed amount
                                        </option>
                                    </select>
                                </FormField>
                                <FormField
                                    id="sale_id"
                                    label="Sale ID"
                                    error={visibleError(
                                        'sale_id',
                                        errors.sale_id as string | undefined,
                                    )}
                                    hint="Optional. Links the payout to a POS sale in this branch."
                                >
                                    <Input
                                        id="sale_id"
                                        name="sale_id"
                                        type="number"
                                        min="1"
                                        step="1"
                                        value={saleId}
                                        inputMode="numeric"
                                        placeholder="e.g. 1042"
                                        onChange={(event) =>
                                            setSaleId(event.target.value)
                                        }
                                        onBlur={() => markTouched('sale_id')}
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            </div>
                            {type === 'percentage' ? (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <FormField
                                        id="sale_amount"
                                        label="Sale Amount"
                                        required
                                        error={visibleError(
                                            'sale_amount',
                                            errors.sale_amount as
                                                | string
                                                | undefined,
                                        )}
                                    >
                                        <Input
                                            id="sale_amount"
                                            name="sale_amount"
                                            type="number"
                                            min="0.01"
                                            step="0.01"
                                            value={saleAmount}
                                            inputMode="decimal"
                                            placeholder="e.g. 2500.00"
                                            onChange={(event) =>
                                                setSaleAmount(
                                                    event.target.value,
                                                )
                                            }
                                            onBlur={() =>
                                                markTouched('sale_amount')
                                            }
                                            className="h-9 font-mono"
                                        />
                                    </FormField>
                                    <FormField
                                        id="commission_rate"
                                        label="Rate %"
                                        required
                                        error={visibleError(
                                            'commission_rate',
                                            errors.commission_rate as
                                                | string
                                                | undefined,
                                        )}
                                        hint={`Payout preview: ${computePreview(type, saleAmount, rate, flatAmount, companyCurrency)}`}
                                    >
                                        <Input
                                            id="commission_rate"
                                            name="commission_rate"
                                            type="number"
                                            min="0.01"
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
                            ) : (
                                <FormField
                                    id="commission_amount"
                                    label="Fixed Amount"
                                    required
                                    error={visibleError(
                                        'commission_amount',
                                        errors.commission_amount as
                                            | string
                                            | undefined,
                                    )}
                                    hint={`Payout preview: ${computePreview(type, saleAmount, rate, flatAmount, companyCurrency)}`}
                                >
                                    <Input
                                        id="commission_amount"
                                        name="commission_amount"
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        value={flatAmount}
                                        inputMode="decimal"
                                        placeholder="e.g. 500.00"
                                        onChange={(event) =>
                                            setFlatAmount(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('commission_amount')
                                        }
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            )}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="period_start"
                                    label="Period Start"
                                    error={visibleError(
                                        'period_start',
                                        errors.period_start as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="period_start"
                                        name="period_start"
                                        value={periodStart}
                                        onChange={setPeriodStart}
                                        onBlur={() =>
                                            markTouched('period_start')
                                        }
                                        ariaInvalid={
                                            !!visibleError(
                                                'period_start',
                                                errors.period_start as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="period_end"
                                    label="Period End"
                                    error={visibleError(
                                        'period_end',
                                        errors.period_end as string | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="period_end"
                                        name="period_end"
                                        value={periodEnd}
                                        min={periodStart}
                                        onChange={setPeriodEnd}
                                        onBlur={() => markTouched('period_end')}
                                        ariaInvalid={
                                            !!visibleError(
                                                'period_end',
                                                errors.period_end as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            </div>
                        </FormSection>
                    </div>

                    <div className="mt-4 flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-500">
                            Percentage payouts are computed on the server from
                            sale amount × rate.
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
                                        : 'Recording...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Record Commission'}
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
