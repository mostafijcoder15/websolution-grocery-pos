import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    CalendarDays,
    LoaderCircle,
    Receipt,
    Repeat,
    Trash2,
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
    type DragEvent as ReactDragEvent,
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

const RECEIPT_ACCEPT = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
];
const RECEIPT_MAX_SIZE = 5 * 1024 * 1024;

function formatFileSize(bytes: number): string {
    if (bytes < 1024) {
        return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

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
    const [receiptError, setReceiptError] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);

    const fileRef = useRef<HTMLInputElement | null>(null);
    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);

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
        router.visit(isEdit ? `/expenses/${expense?.id}` : '/expenses');
    };

    const handleReceiptSelect = (file: File | undefined): void => {
        if (!file) {
            return;
        }

        if (!RECEIPT_ACCEPT.includes(file.type)) {
            setReceiptError('Receipt must be a JPG, PNG, WebP or PDF file.');
            if (fileRef.current) {
                fileRef.current.value = '';
            }
            markTouched('receipt');
            return;
        }

        if (file.size > RECEIPT_MAX_SIZE) {
            setReceiptError('Receipt must not exceed 5 MB.');
            if (fileRef.current) {
                fileRef.current.value = '';
            }
            markTouched('receipt');
            return;
        }

        setReceiptFile(file);
        setReceiptError(null);
        setRemoveReceipt(false);
        markTouched('receipt');
    };

    const handleReceiptDrop = (event: ReactDragEvent<HTMLDivElement>): void => {
        event.preventDefault();
        setIsDragging(false);
        handleReceiptSelect(event.dataTransfer.files?.[0]);
    };

    const handleReceiptRemove = (): void => {
        setReceiptFile(null);
        setReceiptError(null);
        if (fileRef.current) {
            fileRef.current.value = '';
        }

        if (receiptFile && isEdit && expense?.receipt_url) {
            setRemoveReceipt(false);
            setReceiptPreview(expense.receipt_url);
            return;
        }

        if (isEdit && expense?.receipt_url) {
            setRemoveReceipt(true);
            setReceiptPreview(null);
            return;
        }

        setRemoveReceipt(false);
        setReceiptPreview(null);
    };

    const showSessionField = paymentMethod === 'cash';
    const receiptDisplayName =
        receiptFile?.name ??
        expense?.receipt_image?.split('/').pop() ??
        'Receipt attachment';
    const receiptIsImage = receiptFile
        ? receiptFile.type.startsWith('image/')
        : Boolean(
              expense?.receipt_image &&
              !expense.receipt_image.toLowerCase().endsWith('.pdf'),
          );
    const receiptSize = receiptFile ? formatFileSize(receiptFile.size) : null;
    const receiptStatus = receiptFile
        ? 'Ready to upload'
        : isEdit && expense?.receipt_url
          ? 'Current receipt'
          : 'No file selected';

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
                                label="Receipt attachment"
                                error={
                                    receiptFile
                                        ? (receiptError ?? undefined)
                                        : ((errors.receipt as
                                              | string
                                              | undefined) ??
                                          receiptError ??
                                          undefined)
                                }
                                hint="JPG, PNG, WebP or PDF · maximum file size 5 MB."
                            >
                                <div className="grid gap-3">
                                    {receiptPreview ? (
                                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                            <div className="flex flex-col gap-4 bg-slate-50/80 p-4 sm:flex-row sm:items-center">
                                                <div className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                                                    {receiptIsImage ? (
                                                        <img
                                                            src={receiptPreview}
                                                            alt="Receipt preview"
                                                            className="size-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="flex flex-col items-center gap-1 text-red-500">
                                                            <Receipt className="size-7" />
                                                            <span className="text-[10px] font-bold tracking-wider uppercase">
                                                                PDF
                                                            </span>
                                                        </div>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={
                                                            handleReceiptRemove
                                                        }
                                                        aria-label="Remove receipt"
                                                        className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-slate-900/85 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-red-600"
                                                    >
                                                        <X className="size-3.5" />
                                                    </button>
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="truncate text-sm font-semibold text-slate-900">
                                                            {receiptDisplayName}
                                                        </p>
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                                receiptFile
                                                                    ? 'bg-emerald-50 text-emerald-700'
                                                                    : 'bg-blue-50 text-blue-700'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`size-1.5 rounded-full ${
                                                                    receiptFile
                                                                        ? 'bg-emerald-500'
                                                                        : 'bg-blue-500'
                                                                }`}
                                                            />
                                                            {receiptStatus}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        {receiptFile
                                                            ? receiptFile.type.replace(
                                                                  'application/',
                                                                  '',
                                                              )
                                                            : 'Stored securely with this expense'}
                                                        {receiptSize
                                                            ? ` · ${receiptSize}`
                                                            : ''}
                                                    </p>
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-8"
                                                            onClick={() =>
                                                                fileRef.current?.click()
                                                            }
                                                        >
                                                            <Upload className="size-3.5" />
                                                            Replace
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                                                            onClick={
                                                                handleReceiptRemove
                                                            }
                                                        >
                                                            <Trash2 className="size-3.5" />
                                                            Remove
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div
                                            role="button"
                                            tabIndex={0}
                                            onClick={() =>
                                                fileRef.current?.click()
                                            }
                                            onKeyDown={(event) => {
                                                if (
                                                    event.key === 'Enter' ||
                                                    event.key === ' '
                                                ) {
                                                    event.preventDefault();
                                                    fileRef.current?.click();
                                                }
                                            }}
                                            onDragEnter={(event) => {
                                                event.preventDefault();
                                                setIsDragging(true);
                                            }}
                                            onDragOver={(event) => {
                                                event.preventDefault();
                                                setIsDragging(true);
                                            }}
                                            onDragLeave={() =>
                                                setIsDragging(false)
                                            }
                                            onDrop={handleReceiptDrop}
                                            className={`group cursor-pointer rounded-xl border-2 border-dashed px-5 py-8 text-center transition-all focus-visible:ring-2 focus-visible:ring-[#1b5bb5]/40 focus-visible:outline-none ${
                                                isDragging
                                                    ? 'border-[#1b5bb5] bg-blue-50/80 shadow-sm'
                                                    : 'border-slate-300 bg-slate-50/60 hover:border-[#1b5bb5] hover:bg-blue-50/40'
                                            }`}
                                        >
                                            <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-[#1b5bb5]/10 text-[#1b5bb5] transition-transform group-hover:-translate-y-0.5">
                                                <Upload className="size-6" />
                                            </span>
                                            <p className="mt-3 text-sm font-semibold text-slate-800">
                                                Drag and drop your receipt here
                                            </p>
                                            <p className="mt-1 text-xs text-slate-500">
                                                or{' '}
                                                <span className="font-semibold text-[#1b5bb5]">
                                                    browse files
                                                </span>{' '}
                                                from your device
                                            </p>
                                            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                                                {[
                                                    'JPG',
                                                    'PNG',
                                                    'WEBP',
                                                    'PDF',
                                                ].map((format) => (
                                                    <span
                                                        key={format}
                                                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold tracking-wider text-slate-500 shadow-xs"
                                                    >
                                                        {format}
                                                    </span>
                                                ))}
                                            </div>
                                            <p className="mt-3 text-[11px] text-slate-400">
                                                Maximum file size 5 MB
                                            </p>
                                        </div>
                                    )}

                                    <input
                                        ref={fileRef}
                                        id="receipt"
                                        type="file"
                                        name="receipt"
                                        accept="image/jpeg,image/png,image/webp,application/pdf"
                                        className="sr-only"
                                        aria-invalid={Boolean(
                                            errors.receipt || receiptError,
                                        )}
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
                                </div>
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
                                className="h-9 min-w-36 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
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
