import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    CalendarDays,
    LoaderCircle,
    Receipt,
    Repeat,
    TriangleAlert,
    Upload,
    Wallet,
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
    Expense,
    ExpenseBranchOption,
    ExpenseCategoryOption,
    ExpenseCompanyOption,
    ExpenseSessionOption,
} from '@/types/expense';

function validateAmount(value: string): string | undefined {
    if (value.trim() === '') {
        return 'Amount is required.';
    }
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(value.trim())) {
        return 'Amount must be a valid number with max 2 decimals.';
    }
    if (Number(value) <= 0) {
        return 'The expense amount must be greater than zero.';
    }
    return undefined;
}

const ERROR_ORDER = [
    'company_id',
    'branch_id',
    'category_id',
    'expense_date',
    'amount',
    'payment_method',
    'register_session_id',
    'reference',
    'receipt',
    'note',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

const paymentLabels: Record<string, string> = {
    cash: 'Cash',
    bank: 'Bank',
    card: 'Card',
    mobile: 'Mobile Banking',
};

function formatPreview(amount: string, currency: string | null): string {
    const parsed = Number(amount);
    if (amount.trim() === '' || Number.isNaN(parsed)) {
        return '—';
    }
    const code = currency && currency.trim() !== '' ? currency : '';
    return `${code} ${parsed.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim();
}

export function ExpenseForm({
    expense,
    companies,
    companyName,
    companyCurrency,
    branchOptions,
    categoryOptions,
    sessionOptions,
    paymentMethods,
}: {
    expense?: Expense;
    companies: ExpenseCompanyOption[];
    companyName: string | null;
    companyCurrency: string | null;
    branchOptions: ExpenseBranchOption[];
    categoryOptions: ExpenseCategoryOption[];
    sessionOptions: ExpenseSessionOption[];
    paymentMethods: string[];
}) {
    const isEdit = expense !== undefined;
    const action = isEdit ? `/expenses/${expense.id}` : '/expenses';
    const isPlatform = companies.length > 0;
    const today = new Date().toISOString().slice(0, 10);

    const [companyId, setCompanyId] = useState(
        expense ? String(expense.company_id) : '',
    );
    const [branchId, setBranchId] = useState(
        expense?.branch_id ? String(expense.branch_id) : '',
    );
    const [categoryId, setCategoryId] = useState(
        expense?.category_id ? String(expense.category_id) : '',
    );
    const [expenseDate, setExpenseDate] = useState(
        typeof expense?.expense_date === 'string'
            ? expense.expense_date.slice(0, 10)
            : today,
    );
    const [amount, setAmount] = useState(
        expense?.amount !== null && expense?.amount !== undefined
            ? String(expense.amount)
            : '',
    );
    const [paymentMethod, setPaymentMethod] = useState(
        expense?.payment_method ?? 'cash',
    );
    const [sessionId, setSessionId] = useState(
        expense?.register_session_id ? String(expense.register_session_id) : '',
    );
    const [reference, setReference] = useState(expense?.reference ?? '');
    const [note, setNote] = useState(expense?.note ?? '');
    const [recurring, setRecurring] = useState(expense?.recurring ?? false);
    const [receiptFile, setReceiptFile] = useState<File | null>(null);
    const [receiptPreview, setReceiptPreview] = useState<string | null>(
        expense?.receipt_url ?? null,
    );
    const [removeReceipt, setRemoveReceipt] = useState(false);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const fileRef = useRef<HTMLInputElement | null>(null);
    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const availableCategories = useMemo(
        () =>
            categoryOptions.filter(
                (option) =>
                    option.branch_id === null ||
                    branchId === '' ||
                    String(option.branch_id) === branchId,
            ),
        [categoryOptions, branchId],
    );

    useEffect(() => {
        if (
            categoryId !== '' &&
            !availableCategories.some(
                (option) => String(option.id) === categoryId,
            )
        ) {
            setCategoryId('');
        }
    }, [availableCategories, categoryId]);

    useEffect(() => {
        if (!receiptFile) {
            return;
        }
        const url = URL.createObjectURL(receiptFile);
        setReceiptPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [receiptFile]);

    const initialSnapshot = useRef(
        JSON.stringify({
            companyId: expense ? String(expense.company_id) : '',
            branchId: expense?.branch_id ? String(expense.branch_id) : '',
            categoryId: expense?.category_id ? String(expense.category_id) : '',
            expenseDate:
                typeof expense?.expense_date === 'string'
                    ? expense.expense_date.slice(0, 10)
                    : today,
            amount:
                expense?.amount !== null && expense?.amount !== undefined
                    ? String(expense.amount)
                    : '',
            paymentMethod: expense?.payment_method ?? 'cash',
            sessionId: expense?.register_session_id
                ? String(expense.register_session_id)
                : '',
            reference: expense?.reference ?? '',
            note: expense?.note ?? '',
            recurring: expense?.recurring ?? false,
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                companyId,
                branchId,
                categoryId,
                expenseDate,
                amount,
                paymentMethod,
                sessionId,
                reference,
                note,
                recurring,
                receiptFile: receiptFile?.name ?? null,
                removeReceipt,
            }),
        [
            companyId,
            branchId,
            categoryId,
            expenseDate,
            amount,
            paymentMethod,
            sessionId,
            reference,
            note,
            recurring,
            receiptFile,
            removeReceipt,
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
        if (categoryId === '') {
            result.category_id = 'Select an expense category.';
        }
        if (expenseDate === '') {
            result.expense_date = 'Expense date is required.';
        } else if (expenseDate > today) {
            result.expense_date = 'The expense date cannot be in the future.';
        }
        const amountError = validateAmount(amount);
        if (amountError) {
            result.amount = amountError;
        }
        if (!paymentMethods.includes(paymentMethod)) {
            result.payment_method = 'Select a payment method.';
        }
        return result;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        isPlatform,
        companyId,
        branchId,
        categoryId,
        expenseDate,
        amount,
        paymentMethod,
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

    const handleCancel = (): void => {
        if (!isDirty) {
            router.visit(isEdit ? `/expenses/${expense?.id}` : '/expenses');
            return;
        }
        pendingUrlRef.current = isEdit
            ? `/expenses/${expense?.id}`
            : '/expenses';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/expenses');
    };

    const handleReceiptSelect = (file: File | undefined): void => {
        if (!file) {
            return;
        }
        setReceiptFile(file);
        setRemoveReceipt(false);
        markTouched('receipt');
    };

    const handleReceiptRemove = (): void => {
        setReceiptFile(null);
        if (fileRef.current) {
            fileRef.current.value = '';
        }
        if (isEdit && expense?.receipt_url) {
            setRemoveReceipt(true);
            setReceiptPreview(null);
        } else {
            setReceiptPreview(null);
        }
    };

    const showSessionField = paymentMethod === 'cash';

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
                                Expenses · {isEdit ? 'Edit' : 'New'}
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Expense' : 'Add Expense'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update a draft or rejected expense. Approved expenses cannot be edited.'
                                    : 'Record a new expense as a draft, then submit it for approval.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link
                                href={
                                    isEdit
                                        ? `/expenses/${expense?.id}`
                                        : '/expenses'
                                }
                            >
                                <ArrowLeft className="size-4" />
                                {isEdit
                                    ? 'Back to Expense'
                                    : 'Back to Expenses'}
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
                            title="Expense Details"
                            description="Branch, category, date and amount."
                            icon={<Wallet className="size-4" />}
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
                                        aria-invalid={
                                            !!visibleError(
                                                'company_id',
                                                errors.company_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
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
                                        aria-invalid={
                                            !!visibleError(
                                                'branch_id',
                                                errors.branch_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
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
                                    id="category_id"
                                    label="Expense Category"
                                    required
                                    error={visibleError(
                                        'category_id',
                                        errors.category_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint={
                                        branchId === ''
                                            ? 'Select a branch first to see branch-scoped categories.'
                                            : `${availableCategories.length} categories available for this branch.`
                                    }
                                >
                                    <select
                                        id="category_id"
                                        name="category_id"
                                        value={categoryId}
                                        onChange={(event) => {
                                            setCategoryId(event.target.value);
                                            markTouched('category_id');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'category_id',
                                                errors.category_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClassName}
                                    >
                                        <option value="">
                                            Select category
                                        </option>
                                        {availableCategories.map((option) => (
                                            <option
                                                key={option.id}
                                                value={String(option.id)}
                                            >
                                                {option.name}
                                                {option.type
                                                    ? ` · ${option.type}`
                                                    : ''}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="expense_date"
                                    label="Expense Date"
                                    required
                                    error={visibleError(
                                        'expense_date',
                                        errors.expense_date as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="expense_date"
                                        name="expense_date"
                                        value={expenseDate}
                                        max={today}
                                        onChange={setExpenseDate}
                                        onBlur={() =>
                                            markTouched('expense_date')
                                        }
                                        ariaInvalid={
                                            !!visibleError(
                                                'expense_date',
                                                errors.expense_date as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="amount"
                                    label="Amount"
                                    required
                                    error={visibleError(
                                        'amount',
                                        errors.amount as string | undefined,
                                    )}
                                    hint={`Live total: ${formatPreview(amount, companyCurrency)}`}
                                >
                                    <Input
                                        id="amount"
                                        name="amount"
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        value={amount}
                                        inputMode="decimal"
                                        placeholder="e.g. 1250.50"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'amount',
                                                errors.amount as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        onChange={(event) =>
                                            setAmount(event.target.value)
                                        }
                                        onBlur={() => markTouched('amount')}
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="payment_method"
                                    label="Payment Method"
                                    required
                                    error={visibleError(
                                        'payment_method',
                                        errors.payment_method as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <select
                                        id="payment_method"
                                        name="payment_method"
                                        value={paymentMethod}
                                        onChange={(event) => {
                                            setPaymentMethod(
                                                event.target.value,
                                            );
                                            markTouched('payment_method');
                                        }}
                                        className={selectClassName}
                                    >
                                        {paymentMethods.map((method) => (
                                            <option key={method} value={method}>
                                                {paymentLabels[method] ??
                                                    method}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                {showSessionField ? (
                                    <FormField
                                        id="register_session_id"
                                        label="Cash Register Session"
                                        error={visibleError(
                                            'register_session_id',
                                            errors.register_session_id as
                                                | string
                                                | undefined,
                                        )}
                                        hint="Optional. Links a cash expense to an open drawer session."
                                    >
                                        <select
                                            id="register_session_id"
                                            name="register_session_id"
                                            value={sessionId}
                                            onChange={(event) => {
                                                setSessionId(
                                                    event.target.value,
                                                );
                                                markTouched(
                                                    'register_session_id',
                                                );
                                            }}
                                            className={selectClassName}
                                        >
                                            <option value="">No session</option>
                                            {sessionOptions.map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.label}
                                                </option>
                                            ))}
                                        </select>
                                    </FormField>
                                ) : (
                                    <FormField
                                        id="reference"
                                        label="Reference / Invoice No."
                                        error={visibleError(
                                            'reference',
                                            errors.reference as
                                                | string
                                                | undefined,
                                        )}
                                    >
                                        <Input
                                            id="reference"
                                            name="reference"
                                            value={reference}
                                            maxLength={255}
                                            placeholder="e.g. INV-2024-118"
                                            autoComplete="off"
                                            onChange={(event) =>
                                                setReference(event.target.value)
                                            }
                                            onBlur={() =>
                                                markTouched('reference')
                                            }
                                            className="h-9 font-mono"
                                        />
                                    </FormField>
                                )}
                            </div>
                            {showSessionField && (
                                <FormField
                                    id="reference"
                                    label="Reference / Invoice No."
                                    error={visibleError(
                                        'reference',
                                        errors.reference as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="reference"
                                        name="reference"
                                        value={reference}
                                        maxLength={255}
                                        placeholder="e.g. INV-2024-118"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setReference(event.target.value)
                                        }
                                        onBlur={() => markTouched('reference')}
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            )}
                        </FormSection>

                        <FormSection
                            title="Receipt & Notes"
                            description="Proof of purchase and internal notes."
                            icon={<Receipt className="size-4" />}
                        >
                            <FormField
                                id="receipt"
                                label="Receipt"
                                error={visibleError(
                                    'receipt',
                                    errors.receipt as string | undefined,
                                )}
                                hint="JPG, PNG, WebP or PDF · max 5 MB."
                            >
                                <div className="flex items-start gap-3">
                                    {receiptPreview ? (
                                        <div className="relative">
                                            {receiptFile?.type.startsWith(
                                                'image/',
                                            ) ||
                                            (!receiptFile &&
                                                expense?.receipt_image &&
                                                !expense.receipt_image.endsWith(
                                                    '.pdf',
                                                )) ? (
                                                <img
                                                    src={receiptPreview}
                                                    alt="Receipt preview"
                                                    className="size-20 rounded-lg border border-slate-200 object-cover"
                                                />
                                            ) : (
                                                <div className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                                                    <Receipt className="size-5" />
                                                    <span className="text-[11px] font-medium">
                                                        PDF
                                                    </span>
                                                </div>
                                            )}
                                            <button
                                                type="button"
                                                onClick={handleReceiptRemove}
                                                aria-label="Remove receipt"
                                                className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-slate-900 text-white shadow hover:bg-slate-700"
                                            >
                                                <X className="size-3.5" />
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                fileRef.current?.click()
                                            }
                                            className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-slate-400 hover:text-slate-500"
                                        >
                                            <Upload className="size-5" />
                                            <span className="text-[11px] font-medium">
                                                Upload
                                            </span>
                                        </button>
                                    )}
                                    <div className="grid gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                fileRef.current?.click()
                                            }
                                        >
                                            {receiptPreview
                                                ? 'Replace receipt'
                                                : 'Choose file'}
                                        </Button>
                                        {receiptPreview && (
                                            <p className="max-w-44 truncate text-xs text-slate-500">
                                                {receiptFile?.name ??
                                                    'Current receipt'}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <input
                                    ref={fileRef}
                                    id="receipt"
                                    type="file"
                                    name="receipt"
                                    accept="image/jpeg,image/png,image/webp,application/pdf"
                                    className="sr-only"
                                    aria-invalid={
                                        !!visibleError(
                                            'receipt',
                                            errors.receipt as
                                                | string
                                                | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        handleReceiptSelect(
                                            event.target.files?.[0],
                                        )
                                    }
                                />
                                {isEdit && (
                                    <input
                                        type="hidden"
                                        name="remove_receipt"
                                        value={removeReceipt ? '1' : '0'}
                                    />
                                )}
                            </FormField>
                            <FormField
                                id="note"
                                label="Notes"
                                error={visibleError(
                                    'note',
                                    errors.note as string | undefined,
                                )}
                            >
                                <textarea
                                    id="note"
                                    name="note"
                                    value={note}
                                    maxLength={2000}
                                    rows={3}
                                    placeholder="What was this expense for?"
                                    onChange={(event) =>
                                        setNote(event.target.value)
                                    }
                                    onBlur={() => markTouched('note')}
                                    className="border-input focus-visible:ring-ring min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2"
                                />
                            </FormField>
                            <div>
                                <ToggleSwitch
                                    id="recurring"
                                    label="Recurring Expense"
                                    description="Flags this as a repeating cost (rent, utilities). It does not auto-create future expenses."
                                    checked={recurring}
                                    onChange={(next) => {
                                        setRecurring(next);
                                        markTouched('recurring');
                                    }}
                                />
                                <input
                                    type="hidden"
                                    name="recurring"
                                    value={recurring ? '1' : '0'}
                                />
                            </div>
                        </FormSection>
                    </div>

                    <div className="mt-4 flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-center gap-1.5 text-xs text-slate-500">
                            <CalendarDays className="size-3.5" />
                            {isEdit
                                ? 'Saving keeps the expense in its current approval status.'
                                : 'New expenses are saved as drafts.'}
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
                                        : 'Creating Expense...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Expense'}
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

export function RecurringBadge() {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
            <Repeat className="size-3" />
            Recurring
        </span>
    );
}
