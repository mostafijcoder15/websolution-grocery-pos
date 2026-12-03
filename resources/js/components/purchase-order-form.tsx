import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    ClipboardList,
    LoaderCircle,
    Plus,
    Settings2,
    Trash2,
    TriangleAlert,
    Truck,
    UserPlus,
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
import { Input } from '@/components/ui/input';
import { SupplierQuickCreateDialog } from '@/components/supplier-quick-create-dialog';
import type {
    BranchOption,
    CompanyOption,
    OrderableProduct,
    PurchaseOrder,
    PurchaseOrderOption,
} from '@/types/purchase-order';

type ItemRow = {
    key: number;
    product_id: string;
    quantity: string;
    unit_cost: string;
    note: string;
};

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

const ERROR_ORDER = [
    'company_id',
    'branch_id',
    'supplier_id',
    'order_date',
    'expected_date',
    'discount',
    'tax',
    'items',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export function PurchaseOrderForm({
    order,
    companies,
    companyName,
    supplierOptions,
    branchOptions,
    productOptions,
    canCreateSupplier = false,
}: {
    order?: PurchaseOrder;
    companies: CompanyOption[];
    companyName: string | null;
    supplierOptions: PurchaseOrderOption[];
    branchOptions: BranchOption[];
    productOptions: OrderableProduct[];
    canCreateSupplier?: boolean;
}) {
    const isEdit = order !== undefined;
    const action = isEdit ? `/purchase-orders/${order.id}` : '/purchase-orders';
    const isPlatform = companies.length > 0;

    // A company with a single branch has nothing to choose from, so the
    // branch is displayed as a fixed, readable value instead of a dropdown.
    const onlyBranch =
        branchOptions.length === 1 &&
        (!isEdit || String(order?.branch_id) === String(branchOptions[0].id))
            ? branchOptions[0]
            : null;

    // With several branches the main branch is preselected; the user can
    // still pick another one.
    const mainBranch = branchOptions.find((option) => option.is_main) ?? null;

    const [companyId, setCompanyId] = useState(
        order ? String(order.company_id) : '',
    );
    const [branchId, setBranchId] = useState(
        order
            ? String(order.branch_id)
            : onlyBranch
              ? String(onlyBranch.id)
              : mainBranch
                ? String(mainBranch.id)
                : '',
    );
    const [supplierId, setSupplierId] = useState(
        order ? String(order.supplier_id) : '',
    );
    const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
    const [previewNo, setPreviewNo] = useState('');
    const [previewLoading, setPreviewLoading] = useState(false);
    const [orderDate, setOrderDate] = useState(order?.order_date ?? '');
    const [expectedDate, setExpectedDate] = useState(
        order?.expected_date ?? '',
    );
    const [discount, setDiscount] = useState(
        order?.discount !== null && order?.discount !== undefined
            ? String(order.discount)
            : '',
    );
    const [tax, setTax] = useState(
        order?.tax !== null && order?.tax !== undefined
            ? String(order.tax)
            : '',
    );
    const [note, setNote] = useState(order?.note ?? '');
    const [items, setItems] = useState<ItemRow[]>(
        order?.items && order.items.length > 0
            ? order.items.map((item, index) => ({
                  key: index,
                  product_id: String(item.product_id),
                  quantity: String(item.quantity),
                  unit_cost:
                      item.unit_cost !== null && item.unit_cost !== undefined
                          ? String(item.unit_cost)
                          : '',
                  note: item.note ?? '',
              }))
            : [
                  {
                      key: 0,
                      product_id: '',
                      quantity: '',
                      unit_cost: '',
                      note: '',
                  },
              ],
    );
    const keyRef = useRef(items.length);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        if (isPlatform && companyId === '') {
            result.company_id = 'Select a company.';
        }
        if (branchId === '') {
            result.branch_id = 'Select a branch.';
        }
        if (supplierId === '') {
            result.supplier_id = 'Select a supplier.';
        }
        if (orderDate === '') {
            result.order_date = 'Order date is required.';
        }
        if (
            orderDate !== '' &&
            expectedDate !== '' &&
            expectedDate < orderDate
        ) {
            result.expected_date =
                'Expected date must be on or after the order date.';
        }
        const filled = items.filter((row) => row.product_id !== '');
        if (filled.length === 0) {
            result.items = 'Add at least one product.';
        }
        const seen = new Set<string>();
        for (const row of filled) {
            if (seen.has(row.product_id)) {
                result.items = 'Each product may appear only once.';
                break;
            }
            seen.add(row.product_id);
            if (row.quantity.trim() === '' || Number(row.quantity) <= 0) {
                result.items = 'Each item needs a quantity greater than zero.';
                break;
            }
        }
        return result;
    }, [
        isPlatform,
        companyId,
        branchId,
        supplierId,
        orderDate,
        expectedDate,
        items,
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

    // Preview the auto-generated PO number (readonly). The final
    // number is still assigned server-side at save time.
    useEffect(() => {
        if (isEdit || branchId === '') {
            setPreviewNo('');
            setPreviewLoading(false);
            return;
        }
        let cancelled = false;
        setPreviewLoading(true);
        fetch(
            `/purchase-orders/next-number?branch_id=${encodeURIComponent(branchId)}`,
            {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            },
        )
            .then((response) => (response.ok ? response.json() : null))
            .then((data: unknown) => {
                if (!cancelled) {
                    setPreviewNo(
                        typeof data === 'object' &&
                            data !== null &&
                            typeof (data as { po_no?: unknown }).po_no ===
                                'string'
                            ? (data as { po_no: string }).po_no
                            : '',
                    );
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setPreviewNo('');
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setPreviewLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [isEdit, branchId]);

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
        router.visit(
            isEdit ? `/purchase-orders/${order?.id}` : '/purchase-orders',
        );
    };

    const updateRow = (key: number, patch: Partial<ItemRow>): void => {
        setItems((previous) =>
            previous.map((row) =>
                row.key === key ? { ...row, ...patch } : row,
            ),
        );
    };

    const selectProduct = (key: number, productId: string): void => {
        const option = productOptions.find(
            (item) => String(item.id) === productId,
        );
        updateRow(key, {
            product_id: productId,
            unit_cost:
                option?.cost_price !== null && option?.cost_price !== undefined
                    ? String(option.cost_price)
                    : '',
        });
    };

    const addRow = (): void => {
        keyRef.current += 1;
        setItems((previous) => [
            ...previous,
            {
                key: keyRef.current,
                product_id: '',
                quantity: '',
                unit_cost: '',
                note: '',
            },
        ]);
    };

    const removeRow = (key: number): void => {
        setItems((previous) =>
            previous.length <= 1
                ? previous.map((row) =>
                      row.key === key
                          ? {
                                ...row,
                                product_id: '',
                                quantity: '',
                                unit_cost: '',
                                note: '',
                            }
                          : row,
                  )
                : previous.filter((row) => row.key !== key),
        );
    };

    const subtotal = items.reduce((sum, row) => {
        const quantity = Number(row.quantity);
        const cost = Number(row.unit_cost);
        if (row.product_id === '' || !(quantity > 0) || !(cost >= 0)) {
            return sum;
        }
        return sum + quantity * cost;
    }, 0);
    const total = Math.max(
        0,
        subtotal - Number(discount || 0) + Number(tax || 0),
    );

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
                                Purchases · Purchase Orders
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit
                                    ? `Edit ${order.po_no}`
                                    : 'New Purchase Order'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update a draft order. Totals are recalculated automatically.'
                                    : 'Draft an order to a supplier. Send it when ready.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/purchase-orders">
                                <ArrowLeft className="size-4" />
                                Back to Orders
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
                            title="Order Details"
                            description="Supplier, destination branch and schedule."
                            icon={<Truck className="size-4" />}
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
                                    id="supplier_id"
                                    label="Supplier"
                                    required
                                    error={visibleError(
                                        'supplier_id',
                                        errors.supplier_id as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <div className="flex items-center gap-2">
                                    <select
                                        id="supplier_id"
                                        name="supplier_id"
                                        value={supplierId}
                                        onChange={(event) => {
                                            setSupplierId(event.target.value);
                                            markTouched('supplier_id');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'supplier_id',
                                                errors.supplier_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClassName}
                                    >
                                        <option value="">
                                            Select supplier
                                        </option>
                                        {supplierOptions.map((option) => (
                                            <option
                                                key={option.id}
                                                value={String(option.id)}
                                            >
                                                {option.name}
                                            </option>
                                        ))}
                                    </select>
                                    {canCreateSupplier && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            className="h-9 w-9 shrink-0"
                                            aria-label="Add supplier"
                                            title="Add supplier"
                                            onClick={() => {
                                                if (
                                                    isPlatform &&
                                                    companyId === ''
                                                ) {
                                                    toast.error(
                                                        'Select a company first.',
                                                    );

                                                    return;
                                                }
                                                setSupplierDialogOpen(true);
                                            }}
                                        >
                                            <UserPlus className="size-4" />
                                        </Button>
                                    )}
                                    </div>
                                </FormField>
                                <FormField
                                    id="branch_id"
                                    label="Branch"
                                    required
                                    error={visibleError(
                                        'branch_id',
                                        errors.branch_id as string | undefined,
                                    )}
                                    hint="Receiving destination."
                                >
                                    {onlyBranch ? (
                                        <>
                                            <Input
                                                id="branch_id"
                                                value={onlyBranch.name}
                                                readOnly
                                                autoComplete="off"
                                                tabIndex={-1}
                                                aria-readonly
                                                aria-invalid={
                                                    !!visibleError(
                                                        'branch_id',
                                                        errors.branch_id as
                                                            | string
                                                            | undefined,
                                                    )
                                                }
                                                className="h-9 bg-slate-50 font-medium text-slate-800"
                                            />
                                            <input
                                                type="hidden"
                                                name="branch_id"
                                                value={String(onlyBranch.id)}
                                            />
                                        </>
                                    ) : (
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
                                            <option value="">
                                                Select branch
                                            </option>
                                            {branchOptions.map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.name}
                                                    {option.is_main
                                                        ? ' (Main)'
                                                        : ''}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <FormField
                                    id="po_no"
                                    label="PO Number"
                                    hint={
                                        isEdit
                                            ? 'PO numbers cannot be changed.'
                                            : 'Auto-assigned on save.'
                                    }
                                >
                                    <Input
                                        id="po_no"
                                        value={
                                            isEdit
                                                ? (order?.po_no ?? '')
                                                : previewLoading
                                                  ? 'Generating…'
                                                  : previewNo
                                        }
                                        readOnly
                                        placeholder={
                                            isEdit
                                                ? ''
                                                : 'Select a branch first'
                                        }
                                        autoComplete="off"
                                        tabIndex={-1}
                                        aria-readonly
                                        className="h-9 bg-slate-50 font-mono"
                                    />
                                </FormField>
                                <FormField
                                    id="order_date"
                                    label="Order Date"
                                    required
                                    error={visibleError(
                                        'order_date',
                                        errors.order_date as string | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="order_date"
                                        name="order_date"
                                        value={orderDate}
                                        onChange={setOrderDate}
                                        onBlur={() => markTouched('order_date')}
                                        ariaInvalid={
                                            !!visibleError(
                                                'order_date',
                                                errors.order_date as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="expected_date"
                                    label="Expected Date"
                                    error={visibleError(
                                        'expected_date',
                                        errors.expected_date as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="expected_date"
                                        name="expected_date"
                                        value={expectedDate}
                                        min={
                                            orderDate === ''
                                                ? undefined
                                                : orderDate
                                        }
                                        onChange={setExpectedDate}
                                        onBlur={() =>
                                            markTouched('expected_date')
                                        }
                                        ariaInvalid={
                                            !!visibleError(
                                                'expected_date',
                                                errors.expected_date as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Order Items"
                            description="Products, quantities and unit costs."
                            icon={<ClipboardList className="size-4" />}
                        >
                            {visibleError(
                                'items',
                                errors.items as string | undefined,
                            ) && (
                                <p
                                    role="alert"
                                    className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                                >
                                    <TriangleAlert className="size-4 shrink-0" />
                                    {visibleError(
                                        'items',
                                        errors.items as string | undefined,
                                    )}
                                </p>
                            )}
                            <div className="overflow-hidden rounded-xl border border-slate-200">
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[640px] text-sm">
                                        <thead>
                                            <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white uppercase">
                                                <th className="w-10 px-3 py-2.5 font-semibold">
                                                    #
                                                </th>
                                                <th className="px-3 py-2.5 font-semibold">
                                                    Product
                                                </th>
                                                <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                                    Qty
                                                </th>
                                                <th className="w-36 px-3 py-2.5 text-right font-semibold">
                                                    Unit Cost
                                                </th>
                                                <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                                    Line Total
                                                </th>
                                                <th className="w-12 px-3 py-2.5">
                                                    <span className="sr-only">
                                                        Remove
                                                    </span>
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((row, index) => {
                                                const lineTotal =
                                                    row.product_id !== '' &&
                                                    Number(row.quantity) > 0 &&
                                                    Number(row.unit_cost) >= 0
                                                        ? Number(row.quantity) *
                                                          Number(row.unit_cost)
                                                        : 0;
                                                return (
                                                    <tr
                                                        key={row.key}
                                                        className="border-t border-slate-100 bg-white transition-colors first:border-t-0 hover:bg-slate-50/70"
                                                    >
                                                        <td className="px-3 py-2 align-top">
                                                            <span className="mt-1.5 inline-flex size-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                                                                {index + 1}
                                                            </span>
                                                        </td>
                                                        <td className="min-w-52 px-3 py-2">
                                                            <select
                                                                id={`item-product-${row.key}`}
                                                                name={`items[${index}][product_id]`}
                                                                value={
                                                                    row.product_id
                                                                }
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    selectProduct(
                                                                        row.key,
                                                                        event
                                                                            .target
                                                                            .value,
                                                                    )
                                                                }
                                                                className="focus-visible:ring-ring h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm shadow-xs outline-none focus-visible:ring-2"
                                                            >
                                                                <option value="">
                                                                    Select
                                                                    product
                                                                </option>
                                                                {productOptions.map(
                                                                    (
                                                                        option,
                                                                    ) => (
                                                                        <option
                                                                            key={
                                                                                option.id
                                                                            }
                                                                            value={String(
                                                                                option.id,
                                                                            )}
                                                                        >
                                                                            {
                                                                                option.name
                                                                            }{' '}
                                                                            (
                                                                            {
                                                                                option.code
                                                                            }
                                                                            )
                                                                        </option>
                                                                    ),
                                                                )}
                                                            </select>
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <Input
                                                                id={`item-qty-${row.key}`}
                                                                name={`items[${index}][quantity]`}
                                                                type="number"
                                                                min="0"
                                                                step="0.001"
                                                                value={
                                                                    row.quantity
                                                                }
                                                                inputMode="decimal"
                                                                placeholder="0"
                                                                aria-label={`Quantity for row ${index + 1}`}
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    updateRow(
                                                                        row.key,
                                                                        {
                                                                            quantity:
                                                                                event
                                                                                    .target
                                                                                    .value,
                                                                        },
                                                                    )
                                                                }
                                                                className="h-9 text-right font-mono"
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <Input
                                                                id={`item-cost-${row.key}`}
                                                                name={`items[${index}][unit_cost]`}
                                                                type="number"
                                                                min="0"
                                                                step="0.0001"
                                                                value={
                                                                    row.unit_cost
                                                                }
                                                                inputMode="decimal"
                                                                placeholder="0.00"
                                                                aria-label={`Unit cost for row ${index + 1}`}
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    updateRow(
                                                                        row.key,
                                                                        {
                                                                            unit_cost:
                                                                                event
                                                                                    .target
                                                                                    .value,
                                                                        },
                                                                    )
                                                                }
                                                                className="h-9 text-right font-mono"
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2 text-right align-middle">
                                                            <span className="font-mono text-sm font-semibold text-slate-900">
                                                                {lineTotal.toLocaleString(
                                                                    'en-US',
                                                                    {
                                                                        maximumFractionDigits: 2,
                                                                    },
                                                                )}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2 text-center align-middle">
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                onClick={() =>
                                                                    removeRow(
                                                                        row.key,
                                                                    )
                                                                }
                                                                aria-label={`Remove row ${index + 1}`}
                                                                className="size-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                                            >
                                                                <Trash2 className="size-4" />
                                                            </Button>
                                                            <input
                                                                type="hidden"
                                                                name={`items[${index}][note]`}
                                                                value={row.note}
                                                            />
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3">
                                    <Button
                                        type="button"
                                        onClick={addRow}
                                        className="h-9 bg-[#1b5bb5] text-white shadow-xs hover:bg-[#164e96]"
                                    >
                                        <Plus className="size-4" /> Add Item
                                    </Button>
                                    <p className="text-sm text-slate-500">
                                        {
                                            items.filter(
                                                (row) => row.product_id !== '',
                                            ).length
                                        }{' '}
                                        of {items.length} row
                                        {items.length === 1 ? '' : 's'} filled
                                        <span className="mx-2 text-slate-300">
                                            |
                                        </span>
                                        Subtotal{' '}
                                        <span className="font-mono font-bold text-slate-900">
                                            {money(subtotal)}
                                        </span>
                                    </p>
                                </div>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Totals & Notes"
                            description="Discount, tax and internal notes."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="discount"
                                    label="Discount"
                                    error={visibleError(
                                        'discount',
                                        errors.discount as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="discount"
                                        name="discount"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={discount}
                                        inputMode="decimal"
                                        onChange={(event) =>
                                            setDiscount(event.target.value)
                                        }
                                        onBlur={() => markTouched('discount')}
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="tax"
                                    label="Tax"
                                    error={visibleError(
                                        'tax',
                                        errors.tax as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="tax"
                                        name="tax"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={tax}
                                        inputMode="decimal"
                                        onChange={(event) =>
                                            setTax(event.target.value)
                                        }
                                        onBlur={() => markTouched('tax')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm">
                                <span className="text-slate-500">
                                    Subtotal{' '}
                                    <span className="font-mono font-semibold text-slate-900">
                                        {money(subtotal)}
                                    </span>
                                </span>
                                <span className="text-slate-500">
                                    Total{' '}
                                    <span className="font-mono text-base font-bold text-slate-900">
                                        {money(total)}
                                    </span>
                                </span>
                            </div>
                            <FormField id="note" label="Notes">
                                <textarea
                                    id="note"
                                    name="note"
                                    value={note}
                                    maxLength={2000}
                                    rows={3}
                                    placeholder="Internal notes about this order..."
                                    onChange={(event) =>
                                        setNote(event.target.value)
                                    }
                                    className="border-input focus-visible:ring-ring min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2"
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
                                className="h-9 min-w-36 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            >
                                {processing && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {processing
                                    ? isEdit
                                        ? 'Saving Changes...'
                                        : 'Creating Order...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Order'}
                            </Button>
                        </div>
                    </div>
                    <SupplierQuickCreateDialog
                        open={supplierDialogOpen}
                        onOpenChange={setSupplierDialogOpen}
                        companyId={companyId}
                        branchOptions={branchOptions}
                        onCreated={(supplier) => {
                            setSupplierId(String(supplier.id));
                            markTouched('supplier_id');
                            router.reload({ only: ['supplierOptions'] });
                        }}
                    />
                </>
            )}
        </Form>
    );
}
