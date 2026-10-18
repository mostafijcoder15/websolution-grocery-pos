import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    LoaderCircle,
    Plus,
    Settings2,
    ShoppingCart,
    Trash2,
    TriangleAlert,
    Truck,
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
    BranchOption,
    CompanyOption,
    Purchase,
    PurchaseOrderOption,
    PurchaseUnitOption,
    PurchasableProduct,
    SupplierOption,
    WarehouseOption,
} from '@/types/purchase';

type ItemRow = {
    key: number;
    product_id: string;
    unit_id: string;
    quantity: string;
    unit_cost: string;
    discount: string;
    tax_rate: string;
};

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

const ERROR_ORDER = [
    'company_id',
    'branch_id',
    'warehouse_id',
    'supplier_id',
    'purchase_order_id',
    'purchase_no',
    'purchase_date',
    'due_date',
    'paid_amount',
    'items',
];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export function PurchaseForm({
    purchase,
    companies,
    companyName,
    supplierOptions,
    branchOptions,
    warehouseOptions,
    productOptions,
    unitOptions,
    orderOptions,
}: {
    purchase?: Purchase;
    companies: CompanyOption[];
    companyName: string | null;
    supplierOptions: SupplierOption[];
    branchOptions: BranchOption[];
    warehouseOptions: WarehouseOption[];
    productOptions: PurchasableProduct[];
    unitOptions: PurchaseUnitOption[];
    orderOptions: PurchaseOrderOption[];
}) {
    const isEdit = purchase !== undefined;
    const action = isEdit ? `/purchases/${purchase.id}` : '/purchases';
    const isPlatform = companies.length > 0;

    const [companyId, setCompanyId] = useState(
        purchase ? String(purchase.company_id) : '',
    );
    const [branchId, setBranchId] = useState(
        purchase ? String(purchase.branch_id) : '',
    );
    const [warehouseId, setWarehouseId] = useState(
        purchase ? String(purchase.warehouse_id) : '',
    );
    const [supplierId, setSupplierId] = useState(
        purchase ? String(purchase.supplier_id) : '',
    );
    const [orderId, setOrderId] = useState(
        purchase?.purchase_order_id ? String(purchase.purchase_order_id) : '',
    );
    const [purchaseNo, setPurchaseNo] = useState(purchase?.purchase_no ?? '');
    const [referenceNo, setReferenceNo] = useState(
        purchase?.reference_no ?? '',
    );
    const [purchaseDate, setPurchaseDate] = useState(
        purchase?.purchase_date ?? '',
    );
    const [dueDate, setDueDate] = useState(purchase?.due_date ?? '');
    const [discount, setDiscount] = useState(
        purchase?.discount !== null && purchase?.discount !== undefined
            ? String(purchase.discount)
            : '',
    );
    const [tax, setTax] = useState(
        purchase?.tax !== null && purchase?.tax !== undefined
            ? String(purchase.tax)
            : '',
    );
    const [shipping, setShipping] = useState(
        purchase?.shipping_cost !== null &&
            purchase?.shipping_cost !== undefined
            ? String(purchase.shipping_cost)
            : '',
    );
    const [otherCharges, setOtherCharges] = useState(
        purchase?.other_charges !== null &&
            purchase?.other_charges !== undefined
            ? String(purchase.other_charges)
            : '',
    );
    const [paidAmount, setPaidAmount] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('');
    const [note, setNote] = useState(purchase?.note ?? '');
    const [items, setItems] = useState<ItemRow[]>(
        purchase?.items && purchase.items.length > 0
            ? purchase.items.map((item, index) => ({
                  key: index,
                  product_id: String(item.product_id),
                  unit_id: String(item.unit_id),
                  quantity: String(item.quantity),
                  unit_cost:
                      item.unit_cost !== null && item.unit_cost !== undefined
                          ? String(item.unit_cost)
                          : '',
                  discount:
                      item.discount !== null && item.discount !== undefined
                          ? String(item.discount)
                          : '',
                  tax_rate:
                      item.tax_rate !== null && item.tax_rate !== undefined
                          ? String(item.tax_rate)
                          : '',
              }))
            : [
                  {
                      key: 0,
                      product_id: '',
                      unit_id: '',
                      quantity: '',
                      unit_cost: '',
                      discount: '',
                      tax_rate: '',
                  },
              ],
    );
    const keyRef = useRef(items.length);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const filteredWarehouses = useMemo(
        () =>
            branchId === ''
                ? warehouseOptions
                : warehouseOptions.filter(
                      (option) => String(option.branch_id) === branchId,
                  ),
        [branchId, warehouseOptions],
    );

    const filteredOrders = useMemo(
        () =>
            orderOptions.filter(
                (option) =>
                    (supplierId === '' ||
                        String(option.supplier_id) === supplierId) &&
                    (branchId === '' || String(option.branch_id) === branchId),
            ),
        [orderOptions, supplierId, branchId],
    );

    const initialSnapshot = useRef(
        JSON.stringify({
            companyId: purchase ? String(purchase.company_id) : '',
            branchId: purchase ? String(purchase.branch_id) : '',
            warehouseId: purchase ? String(purchase.warehouse_id) : '',
            supplierId: purchase ? String(purchase.supplier_id) : '',
            orderId: purchase?.purchase_order_id
                ? String(purchase.purchase_order_id)
                : '',
            purchaseNo: purchase?.purchase_no ?? '',
            referenceNo: purchase?.reference_no ?? '',
            purchaseDate: purchase?.purchase_date ?? '',
            dueDate: purchase?.due_date ?? '',
            discount: '',
            tax: '',
            shipping: '',
            otherCharges: '',
            paidAmount: '',
            paymentMethod: '',
            note: purchase?.note ?? '',
            items:
                purchase?.items && purchase.items.length > 0
                    ? purchase.items.map((item) => ({
                          product_id: String(item.product_id),
                          unit_id: String(item.unit_id),
                          quantity: String(item.quantity),
                          unit_cost: String(item.unit_cost ?? ''),
                          discount: String(item.discount ?? ''),
                          tax_rate: String(item.tax_rate ?? ''),
                      }))
                    : [
                          {
                              product_id: '',
                              unit_id: '',
                              quantity: '',
                              unit_cost: '',
                              discount: '',
                              tax_rate: '',
                          },
                      ],
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                companyId,
                branchId,
                warehouseId,
                supplierId,
                orderId,
                purchaseNo,
                referenceNo,
                purchaseDate,
                dueDate,
                discount,
                tax,
                shipping,
                otherCharges,
                paidAmount,
                paymentMethod,
                note,
                items: items.map(
                    ({
                        product_id,
                        unit_id,
                        quantity,
                        unit_cost,
                        discount,
                        tax_rate,
                    }) => ({
                        product_id,
                        unit_id,
                        quantity,
                        unit_cost,
                        discount,
                        tax_rate,
                    }),
                ),
            }),
        [
            companyId,
            branchId,
            warehouseId,
            supplierId,
            orderId,
            purchaseNo,
            referenceNo,
            purchaseDate,
            dueDate,
            discount,
            tax,
            shipping,
            otherCharges,
            paidAmount,
            paymentMethod,
            note,
            items,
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
        if (warehouseId === '') {
            result.warehouse_id = 'Select a warehouse.';
        }
        if (supplierId === '') {
            result.supplier_id = 'Select a supplier.';
        }
        if (purchaseDate === '') {
            result.purchase_date = 'Purchase date is required.';
        }
        if (purchaseDate !== '' && dueDate !== '' && dueDate < purchaseDate) {
            result.due_date = 'Due date must be on or after the purchase date.';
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
            if (row.unit_id === '') {
                result.items = 'Each item needs a unit.';
                break;
            }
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
        warehouseId,
        supplierId,
        purchaseDate,
        dueDate,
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
            router.visit(isEdit ? `/purchases/${purchase?.id}` : '/purchases');
            return;
        }
        pendingUrlRef.current = isEdit
            ? `/purchases/${purchase?.id}`
            : '/purchases';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/purchases');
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
            unit_id: option ? String(option.unit_id) : '',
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
                unit_id: '',
                quantity: '',
                unit_cost: '',
                discount: '',
                tax_rate: '',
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
                                unit_id: '',
                                quantity: '',
                                unit_cost: '',
                                discount: '',
                                tax_rate: '',
                            }
                          : row,
                  )
                : previous.filter((row) => row.key !== key),
        );
    };

    const lineTotal = (row: ItemRow): number => {
        const quantity = Number(row.quantity);
        const cost = Number(row.unit_cost);
        if (row.product_id === '' || !(quantity > 0) || !(cost >= 0)) {
            return 0;
        }
        const gross = quantity * cost;
        const discountValue = Number(row.discount || 0);
        const taxable = Math.max(0, gross - discountValue);
        return taxable + (taxable * Number(row.tax_rate || 0)) / 100;
    };

    const subtotal = items.reduce((sum, row) => sum + lineTotal(row), 0);
    const total = Math.max(
        0,
        subtotal -
            Number(discount || 0) +
            Number(tax || 0) +
            Number(shipping || 0) +
            Number(otherCharges || 0),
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
                                Purchases · All Purchases
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit
                                    ? `Edit ${purchase.purchase_no}`
                                    : 'New Purchase'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update an unpaid purchase. Totals recalculate automatically.'
                                    : 'Record a supplier invoice with items, payments and ledger posting.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/purchases">
                                <ArrowLeft className="size-4" />
                                Back to Purchases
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
                            title="Purchase Details"
                            description="Supplier, destination and linked order."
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
                                </FormField>
                                <FormField
                                    id="purchase_order_id"
                                    label="Purchase Order"
                                    error={visibleError(
                                        'purchase_order_id',
                                        errors.purchase_order_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Optional confirmed order to invoice against."
                                >
                                    <select
                                        id="purchase_order_id"
                                        name="purchase_order_id"
                                        value={orderId}
                                        onChange={(event) => {
                                            setOrderId(event.target.value);
                                            markTouched('purchase_order_id');
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="">
                                            No order (direct purchase)
                                        </option>
                                        {filteredOrders.map((option) => (
                                            <option
                                                key={option.id}
                                                value={String(option.id)}
                                            >
                                                {option.po_no}
                                            </option>
                                        ))}
                                    </select>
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
                                            setWarehouseId('');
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
                                    id="warehouse_id"
                                    label="Warehouse"
                                    required
                                    error={visibleError(
                                        'warehouse_id',
                                        errors.warehouse_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Must belong to the selected branch."
                                >
                                    <select
                                        id="warehouse_id"
                                        name="warehouse_id"
                                        value={warehouseId}
                                        onChange={(event) => {
                                            setWarehouseId(event.target.value);
                                            markTouched('warehouse_id');
                                        }}
                                        aria-invalid={
                                            !!visibleError(
                                                'warehouse_id',
                                                errors.warehouse_id as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                        className={selectClassName}
                                    >
                                        <option value="">
                                            Select warehouse
                                        </option>
                                        {filteredWarehouses.map((option) => (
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
                            <div className="grid gap-4 sm:grid-cols-3">
                                {!isEdit && (
                                    <FormField
                                        id="purchase_no"
                                        label="Purchase No"
                                        error={visibleError(
                                            'purchase_no',
                                            errors.purchase_no as
                                                | string
                                                | undefined,
                                        )}
                                        hint="Auto-generated when empty."
                                    >
                                        <Input
                                            id="purchase_no"
                                            name="purchase_no"
                                            value={purchaseNo}
                                            maxLength={255}
                                            placeholder="Auto"
                                            autoComplete="off"
                                            onChange={(event) =>
                                                setPurchaseNo(
                                                    event.target.value,
                                                )
                                            }
                                            onBlur={() =>
                                                markTouched('purchase_no')
                                            }
                                            className="h-9 font-mono"
                                        />
                                    </FormField>
                                )}
                                <FormField
                                    id="reference_no"
                                    label="Supplier Invoice No"
                                    error={visibleError(
                                        'reference_no',
                                        errors.reference_no as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="reference_no"
                                        name="reference_no"
                                        value={referenceNo}
                                        maxLength={255}
                                        placeholder="e.g. INV- supplier ref"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setReferenceNo(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('reference_no')
                                        }
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                                <FormField
                                    id="purchase_date"
                                    label="Purchase Date"
                                    required
                                    error={visibleError(
                                        'purchase_date',
                                        errors.purchase_date as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="purchase_date"
                                        name="purchase_date"
                                        value={purchaseDate}
                                        onChange={setPurchaseDate}
                                        onBlur={() =>
                                            markTouched('purchase_date')
                                        }
                                        ariaInvalid={
                                            !!visibleError(
                                                'purchase_date',
                                                errors.purchase_date as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="due_date"
                                    label="Due Date"
                                    error={visibleError(
                                        'due_date',
                                        errors.due_date as string | undefined,
                                    )}
                                >
                                    <DatePicker
                                        id="due_date"
                                        name="due_date"
                                        value={dueDate}
                                        min={
                                            purchaseDate === ''
                                                ? undefined
                                                : purchaseDate
                                        }
                                        onChange={setDueDate}
                                        onBlur={() => markTouched('due_date')}
                                        ariaInvalid={
                                            !!visibleError(
                                                'due_date',
                                                errors.due_date as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Purchase Items"
                            description="Products, units, quantities, costs and line taxes."
                            icon={<ShoppingCart className="size-4" />}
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
                                    <table className="w-full min-w-[760px] text-sm">
                                        <thead>
                                            <tr className="bg-[#1e3a5f] text-left text-[11px] font-semibold tracking-[0.08em] text-white uppercase">
                                                <th className="w-10 px-3 py-2.5 font-semibold">
                                                    #
                                                </th>
                                                <th className="px-3 py-2.5 font-semibold">
                                                    Product
                                                </th>
                                                <th className="w-28 px-3 py-2.5 font-semibold">
                                                    Unit
                                                </th>
                                                <th className="w-24 px-3 py-2.5 text-right font-semibold">
                                                    Qty
                                                </th>
                                                <th className="w-32 px-3 py-2.5 text-right font-semibold">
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
                                            {items.map((row, index) => (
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
                                                            onChange={(event) =>
                                                                selectProduct(
                                                                    row.key,
                                                                    event.target
                                                                        .value,
                                                                )
                                                            }
                                                            className="focus-visible:ring-ring h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm shadow-xs outline-none focus-visible:ring-2"
                                                        >
                                                            <option value="">
                                                                Select product
                                                            </option>
                                                            {productOptions.map(
                                                                (option) => (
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
                                                        <select
                                                            id={`item-unit-${row.key}`}
                                                            name={`items[${index}][unit_id]`}
                                                            value={row.unit_id}
                                                            onChange={(event) =>
                                                                updateRow(
                                                                    row.key,
                                                                    {
                                                                        unit_id:
                                                                            event
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                            aria-label={`Unit for row ${index + 1}`}
                                                            className="focus-visible:ring-ring h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm shadow-xs outline-none focus-visible:ring-2"
                                                        >
                                                            <option value="">
                                                                Unit
                                                            </option>
                                                            {unitOptions.map(
                                                                (option) => (
                                                                    <option
                                                                        key={
                                                                            option.id
                                                                        }
                                                                        value={String(
                                                                            option.id,
                                                                        )}
                                                                    >
                                                                        {option.short_code ??
                                                                            option.name}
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
                                                            value={row.quantity}
                                                            inputMode="decimal"
                                                            placeholder="0"
                                                            aria-label={`Quantity for row ${index + 1}`}
                                                            onChange={(event) =>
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
                                                            onChange={(event) =>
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
                                                        <input
                                                            type="hidden"
                                                            name={`items[${index}][discount]`}
                                                            value={row.discount}
                                                        />
                                                        <input
                                                            type="hidden"
                                                            name={`items[${index}][tax_rate]`}
                                                            value={row.tax_rate}
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 text-right align-middle">
                                                        <span className="font-mono text-sm font-semibold text-slate-900">
                                                            {lineTotal(
                                                                row,
                                                            ).toLocaleString(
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
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3">
                                    <Button
                                        type="button"
                                        onClick={addRow}
                                        className="h-9 bg-[#1e3a5f] text-white shadow-xs hover:bg-[#17304f]"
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
                            title="Totals, Payment & Notes"
                            description="Charges, opening payment and internal notes."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-4">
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
                                <FormField
                                    id="shipping_cost"
                                    label="Shipping"
                                    error={visibleError(
                                        'shipping_cost',
                                        errors.shipping_cost as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="shipping_cost"
                                        name="shipping_cost"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={shipping}
                                        inputMode="decimal"
                                        onChange={(event) =>
                                            setShipping(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="other_charges"
                                    label="Other Charges"
                                    error={visibleError(
                                        'other_charges',
                                        errors.other_charges as
                                            | string
                                            | undefined,
                                    )}
                                >
                                    <Input
                                        id="other_charges"
                                        name="other_charges"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={otherCharges}
                                        inputMode="decimal"
                                        onChange={(event) =>
                                            setOtherCharges(event.target.value)
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                            {!isEdit && (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <FormField
                                        id="paid_amount"
                                        label="Opening Payment"
                                        error={visibleError(
                                            'paid_amount',
                                            errors.paid_amount as
                                                | string
                                                | undefined,
                                        )}
                                        hint="Optional amount paid right now."
                                    >
                                        <Input
                                            id="paid_amount"
                                            name="paid_amount"
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={paidAmount}
                                            inputMode="decimal"
                                            onChange={(event) =>
                                                setPaidAmount(
                                                    event.target.value,
                                                )
                                            }
                                            onBlur={() =>
                                                markTouched('paid_amount')
                                            }
                                            className="h-9"
                                        />
                                    </FormField>
                                    <FormField
                                        id="payment_method"
                                        label="Payment Method"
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
                                            onChange={(event) =>
                                                setPaymentMethod(
                                                    event.target.value,
                                                )
                                            }
                                            className={selectClassName}
                                        >
                                            <option value="">Not set</option>
                                            <option value="cash">Cash</option>
                                            <option value="bank">
                                                Bank Transfer
                                            </option>
                                            <option value="mobile">
                                                Mobile Banking
                                            </option>
                                            <option value="card">Card</option>
                                            <option value="credit">
                                                Credit
                                            </option>
                                        </select>
                                    </FormField>
                                </div>
                            )}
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
                                    placeholder="Internal notes about this purchase..."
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
                                className="h-9 min-w-36 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            >
                                {processing && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {processing
                                    ? isEdit
                                        ? 'Saving Changes...'
                                        : 'Creating Purchase...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Purchase'}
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
