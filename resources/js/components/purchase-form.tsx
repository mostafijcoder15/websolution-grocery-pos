import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Barcode,
    FileText,
    LoaderCircle,
    Minus,
    Plus,
    Settings2,
    ShoppingCart,
    Trash2,
    TriangleAlert,
    Truck,
    UserPlus,
    Wallet,
} from 'lucide-react';
import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent as ReactKeyboardEvent,
    type MouseEvent as ReactMouseEvent,
} from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { FormField, FormSection } from '@/components/form-field';
import { FormSubmitWatcher, focusFirstError } from '@/components/form-controls';
import { currencySymbol, useFormatters } from '@/lib/format';
import { SupplierQuickCreateDialog } from '@/components/supplier-quick-create-dialog';
import { ProductQuickCreateDialog } from '@/components/product-quick-create-dialog';
import type {
    ProductCategoryOption,
    ProductOption,
    ProductTaxOption,
    ProductWarehouseOption,
} from '@/types/product';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
    BranchOption,
    CompanyOption,
    Purchase,
    PurchaseOrderOption,
    PurchaseUnitOption,
    PurchasableProduct,
    SupplierOption,
    PurchasePayment,
    SupplierProductPayments,
    WarehouseOption,
} from '@/types/purchase';
import { PAYMENT_METHOD_LABELS } from '@/types/purchase';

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

function todayIsoDate(): string {
    const now = new Date();

    return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10);
}

export function PurchaseForm({
    purchase,
    companies,
    companyName,
    supplierOptions,
    branchOptions,
    warehouseOptions,
    productOptions,
    unitOptions,
    canCreateSupplier = false,
    canCreateProduct = false,
    productCategoryOptions = [],
    productTaxOptions = [],
    productBrandOptions = [],
    productManufacturerOptions = [],
    productWarehouseOptions = [],
    nextPurchaseNo = null,
    defaultCompanyId = null,
    payments = [],
    canPay = false,
}: {
    purchase?: Purchase;
    companies: CompanyOption[];
    companyName: string | null;
    defaultCompanyId?: number | null;
    supplierOptions: SupplierOption[];
    branchOptions: BranchOption[];
    warehouseOptions: WarehouseOption[];
    productOptions: PurchasableProduct[];
    unitOptions: PurchaseUnitOption[];
    orderOptions: PurchaseOrderOption[];
    canCreateSupplier?: boolean;
    canCreateProduct?: boolean;
    productCategoryOptions?: ProductCategoryOption[];
    productTaxOptions?: ProductTaxOption[];
    productBrandOptions?: ProductOption[];
    productManufacturerOptions?: ProductOption[];
    productWarehouseOptions?: ProductWarehouseOption[];
    nextPurchaseNo?: string | null;
    payments?: PurchasePayment[];
    canPay?: boolean;
}) {
    const isEdit = purchase !== undefined;
    const action = isEdit ? `/purchases/${purchase.id}` : '/purchases';

    const recordMakePayment = (): void => {
        if (!purchase) {
            return;
        }

        const amount = Number(makePaymentAmount);

        if (makePaymentAmount.trim() === '' || amount <= 0) {
            toast.error('Enter a payment amount greater than zero.');
            return;
        }

        if (amount > Number(purchase.due_amount ?? 0)) {
            toast.error('Payment cannot exceed the due amount.');
            return;
        }

        setMakePaymentBusy(true);
        router.post(
            `/purchases/${purchase.id}/payments`,
            {
                amount: makePaymentAmount,
                payment_method:
                    makePaymentMethod === '' ? undefined : makePaymentMethod,
                note: makePaymentNote === '' ? undefined : makePaymentNote,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setMakePaymentAmount('');
                    setMakePaymentMethod('');
                    setMakePaymentNote('');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Payment could not be recorded.',
                    ),
                onFinish: () => setMakePaymentBusy(false),
            },
        );
    };
    const isPlatform = companies.length > 0;
    const { context: currencyContext, date: formatDisplayDate } =
        useFormatters();
    const currencyIcon = currencySymbol(currencyContext.currency);

    const [companyId, setCompanyId] = useState(
        purchase
            ? String(purchase.company_id)
            : defaultCompanyId
              ? String(defaultCompanyId)
              : '',
    );
    const defaultBranch =
        branchOptions.length === 1
            ? branchOptions[0]
            : branchOptions.find((option) => option.is_main);
    const [branchId, setBranchId] = useState(
        purchase ? String(purchase.branch_id) : String(defaultBranch?.id ?? ''),
    );
    const [warehouseId, setWarehouseId] = useState(
        purchase ? String(purchase.warehouse_id) : '',
    );
    const [supplierId, setSupplierId] = useState(
        purchase ? String(purchase.supplier_id) : '',
    );
    const [purchaseNo, setPurchaseNo] = useState(
        purchase?.purchase_no ?? nextPurchaseNo ?? '',
    );
    const [referenceNo, setReferenceNo] = useState(
        purchase?.reference_no ?? '',
    );
    const [purchaseDate, setPurchaseDate] = useState(
        purchase?.purchase_date ?? todayIsoDate(),
    );
    const [dueDate, setDueDate] = useState(purchase?.due_date ?? '');

    const changeBranch = (value: string): void => {
        setBranchId(value);
        markTouched('branch_id');

        if (!isEdit) {
            router.reload({
                data: { branch_id: value, company_id: companyId },
                only: ['nextPurchaseNo'],
            });
        }
    };

    useEffect(() => {
        if (!isEdit) {
            setPurchaseNo(nextPurchaseNo ?? '');
        }
    }, [isEdit, nextPurchaseNo]);
    const [discount, setDiscount] = useState(
        purchase?.discount !== null && purchase?.discount !== undefined
            ? String(purchase.discount)
            : '',
    );
    const [discountType, setDiscountType] = useState<'amount' | 'percent'>(
        'amount',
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
    const [makePaymentAmount, setMakePaymentAmount] = useState('');
    const [makePaymentMethod, setMakePaymentMethod] = useState('');
    const [makePaymentNote, setMakePaymentNote] = useState('');
    const [makePaymentBusy, setMakePaymentBusy] = useState(false);
    const [productSearch, setProductSearch] = useState('');
    const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
    const [productList, setProductList] =
        useState<PurchasableProduct[]>(productOptions);
    const [productDialogOpen, setProductDialogOpen] = useState(false);
    const [productDialogName, setProductDialogName] = useState('');
    useEffect(() => {
        setProductList(productOptions);
    }, [productOptions]);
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
    const selectedProductKey = useMemo(
        () =>
            [
                ...new Set(
                    items
                        .filter((row) => row.product_id !== '')
                        .map((row) => row.product_id),
                ),
            ]
                .sort()
                .join(','),
        [items],
    );
    const [supplierProductPayments, setSupplierProductPayments] =
        useState<SupplierProductPayments | null>(null);
    const previousPaymentRows = isEdit
        ? payments
        : (supplierProductPayments?.payments ?? []);

    useEffect(() => {
        if (isEdit || supplierId === '' || selectedProductKey === '') {
            setSupplierProductPayments(null);

            return;
        }

        const controller = new AbortController();
        const params = new URLSearchParams({ supplier_id: supplierId });
        selectedProductKey
            .split(',')
            .forEach((productId) => params.append('product_ids[]', productId));

        fetch(`/purchases/supplier-product-payments?${params.toString()}`, {
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
            signal: controller.signal,
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error('Supplier payments request failed.');
                }

                return response.json() as Promise<SupplierProductPayments>;
            })
            .then(setSupplierProductPayments)
            .catch(() => {
                if (!controller.signal.aborted) {
                    setSupplierProductPayments(null);
                }
            });

        return () => controller.abort();
    }, [isEdit, supplierId, selectedProductKey]);

    const keyRef = useRef(items.length);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);

    const filteredWarehouses = useMemo(
        () =>
            branchId === ''
                ? warehouseOptions
                : warehouseOptions.filter(
                      (option) => String(option.branch_id) === branchId,
                  ),
        [branchId, warehouseOptions],
    );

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
        router.visit(isEdit ? `/purchases/${purchase?.id}` : '/purchases');
    };

    const updateRow = (key: number, patch: Partial<ItemRow>): void => {
        setItems((previous) =>
            previous.map((row) =>
                row.key === key ? { ...row, ...patch } : row,
            ),
        );
    };

    const selectProduct = (key: number, productId: string): void => {
        const option = productList.find(
            (item) => String(item.id) === productId,
        );
        updateRow(key, {
            product_id: productId,
            unit_id: option ? String(option.unit_id) : '',
            quantity: items.find((row) => row.key === key)?.quantity || '1',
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

    const lineBreakdown = (
        row: ItemRow,
    ): { tax: number; total: number; unitCost: number } => {
        const quantity = Number(row.quantity);
        const cost = Number(row.unit_cost);
        if (row.product_id === '' || !(quantity > 0) || !(cost >= 0)) {
            return { tax: 0, total: 0, unitCost: 0 };
        }
        const gross = quantity * cost;
        const taxable = Math.max(0, gross - Number(row.discount || 0));
        const tax = (taxable * Number(row.tax_rate || 0)) / 100;
        const total = taxable + tax;
        return { tax, total, unitCost: total / quantity };
    };

    const lineTotal = (row: ItemRow): number => lineBreakdown(row).total;

    const stepQuantity = (row: ItemRow, delta: number): void => {
        updateRow(row.key, {
            quantity: String(Math.max(0, (Number(row.quantity) || 0) + delta)),
        });
    };

    const addProductFromSearch = (option: PurchasableProduct): void => {
        setProductSearch('');
        const productId = String(option.id);
        const existing = items.find((row) => row.product_id === productId);

        if (existing) {
            stepQuantity(existing, 1);
            return;
        }

        const cost =
            option.cost_price !== null && option.cost_price !== undefined
                ? String(option.cost_price)
                : '';
        const emptyRow = items.find((row) => row.product_id === '');

        if (emptyRow) {
            updateRow(emptyRow.key, {
                product_id: productId,
                unit_id: String(option.unit_id),
                quantity: '1',
                unit_cost: cost,
            });
            return;
        }

        keyRef.current += 1;
        setItems((previous) => [
            ...previous,
            {
                key: keyRef.current,
                product_id: productId,
                unit_id: String(option.unit_id),
                quantity: '1',
                unit_cost: cost,
                discount: '',
                tax_rate: '',
            },
        ]);
    };

    const handleSearchKeyDown = (
        event: ReactKeyboardEvent<HTMLInputElement>,
    ): void => {
        if (event.key !== 'Enter') {
            return;
        }
        event.preventDefault();
        if (searchResults[0]) {
            addProductFromSearch(searchResults[0]);
        }
    };

    const normalizedSearch = productSearch.trim().toLowerCase();
    const searchResults =
        normalizedSearch === ''
            ? []
            : productList
                  .filter((option) =>
                      [option.name, option.code, option.sku ?? ''].some(
                          (value) =>
                              value.toLowerCase().includes(normalizedSearch),
                      ),
                  )
                  .slice(0, 8);

    const subtotal = items.reduce((sum, row) => sum + lineTotal(row), 0);
    const discountAmount = Math.min(
        subtotal,
        Math.max(
            0,
            discountType === 'percent'
                ? (subtotal * Number(discount || 0)) / 100
                : Number(discount || 0),
        ),
    );
    const total = Math.max(
        0,
        subtotal -
            discountAmount +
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
                                Purchases · Purchase List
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
                            <div className="space-y-1">
                                <p>Please correct the highlighted fields before saving.</p>
                                <ul className="list-disc space-y-0.5 pl-5">
                                    {Object.entries(errors).map(([field, message]) => (
                                        <li key={field}>
                                            <span className="font-mono">{field}</span>: {String(message)}
                                        </li>
                                    ))}
                                </ul>
                            </div>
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
                                    id="warehouse_id"
                                    label="Warehouse"
                                    required
                                    error={visibleError(
                                        'warehouse_id',
                                        errors.warehouse_id as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Selecting a warehouse sets its branch."
                                >
                                    <select
                                        id="warehouse_id"
                                        name="warehouse_id"
                                        value={warehouseId}
                                        onChange={(event) => {
                                            const warehouse =
                                                warehouseOptions.find(
                                                    (option) =>
                                                        String(option.id) ===
                                                        event.target.value,
                                                );
                                            if (warehouse) {
                                                changeBranch(
                                                    String(warehouse.branch_id),
                                                );
                                            }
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
                                {branchOptions.length === 1 ? (
                                    <FormField
                                        id="branch_id"
                                        label="Branch"
                                        required
                                        error={visibleError(
                                            'branch_id',
                                            errors.branch_id as
                                                | string
                                                | undefined,
                                        )}
                                    >
                                        <Input
                                            value={branchOptions[0].name}
                                            readOnly
                                            className="bg-muted h-9"
                                        />
                                        <input
                                            type="hidden"
                                            name="branch_id"
                                            value={branchId}
                                        />
                                    </FormField>
                                ) : (
                                    <FormField
                                        id="branch_id"
                                        label="Branch"
                                        required
                                        error={visibleError(
                                            'branch_id',
                                            errors.branch_id as
                                                | string
                                                | undefined,
                                        )}
                                    >
                                        <select
                                            id="branch_id"
                                            name="branch_id"
                                            value={branchId}
                                            onChange={(event) => {
                                                setWarehouseId('');
                                                changeBranch(
                                                    event.target.value,
                                                );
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
                                                </option>
                                            ))}
                                        </select>
                                    </FormField>
                                )}
                            </div>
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
                                            disabled={isEdit}
                                            onChange={(event) => {
                                                setSupplierId(
                                                    event.target.value,
                                                );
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
                                        {isEdit && (
                                            <input
                                                type="hidden"
                                                name="supplier_id"
                                                value={supplierId}
                                            />
                                        )}
                                        {canCreateSupplier && !isEdit && (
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
                                    id="purchase_no"
                                    label="Purchase No"
                                    error={visibleError(
                                        'purchase_no',
                                        errors.purchase_no as
                                            | string
                                            | undefined,
                                    )}
                                    hint="Auto-generated for the branch. You can change it."
                                >
                                    <Input
                                        id="purchase_no"
                                        name="purchase_no"
                                        value={purchaseNo}
                                        maxLength={255}
                                        placeholder="Auto"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setPurchaseNo(event.target.value)
                                        }
                                        onBlur={() => markTouched('purchase_no')}
                                        className="h-9 font-mono"
                                    />
                                </FormField>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-3">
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
                            <div className="relative">
                                <div className="flex items-stretch overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs focus-within:ring-2 focus-within:ring-[#1b5bb5]/30">
                                    <span className="inline-flex w-11 shrink-0 items-center justify-center border-r border-slate-200 text-slate-500">
                                        <Barcode className="size-4" />
                                    </span>
                                    <input
                                        id="item-search"
                                        type="text"
                                        value={productSearch}
                                        onChange={(event) =>
                                            setProductSearch(event.target.value)
                                        }
                                        onKeyDown={handleSearchKeyDown}
                                        placeholder="Item name/Barcode/Itemcode"
                                        autoComplete="off"
                                        className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-slate-400"
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        disabled={!canCreateProduct}
                                        onClick={() => {
                                            if (isPlatform && companyId === '') {
                                                toast.error(
                                                    'Select a company before adding a product.',
                                                );
                                                return;
                                            }
                                            setProductDialogName(
                                                productSearch.trim(),
                                            );
                                            setProductDialogOpen(true);
                                        }}
                                        aria-label="Add product"
                                        title={
                                            canCreateProduct
                                                ? 'Add product'
                                                : 'You do not have permission to add products'
                                        }
                                        className="h-10 rounded-none border-l border-slate-200 px-3 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-40"
                                    >
                                        <Plus className="size-4" />
                                    </Button>
                                </div>
                                {searchResults.length > 0 && (
                                    <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                                        {searchResults.map((option) => (
                                            <li key={option.id}>
                                                <button
                                                    type="button"
                                                    onMouseDown={(event) => {
                                                        event.preventDefault();
                                                        addProductFromSearch(
                                                            option,
                                                        );
                                                    }}
                                                    className="flex w-full items-center justify-between gap-4 px-3 py-2 text-left text-sm hover:bg-slate-50"
                                                >
                                                    <span className="font-medium text-slate-900">
                                                        {option.name}
                                                    </span>
                                                    <span className="font-mono text-xs text-slate-500">
                                                        {option.code}
                                                        {option.sku
                                                            ? ` · ${option.sku}`
                                                            : ''}{' '}
                                                        ·{' '}
                                                        {money(
                                                            option.cost_price,
                                                        )}
                                                    </span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[980px] text-sm">
                                        <thead>
                                            <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white uppercase">
                                                <th className="px-3 py-2.5 font-semibold">
                                                    Item Name
                                                </th>
                                                <th className="w-40 px-3 py-2.5 text-center font-semibold">
                                                    Quantity
                                                </th>
                                                <th className="w-36 px-3 py-2.5 text-right font-semibold">
                                                    Purchase Price(
                                                    {currencyIcon})
                                                </th>
                                                <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                                    Discount({currencyIcon})
                                                </th>
                                                <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                                    Tax Amount
                                                </th>
                                                <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                                    Unit Cost
                                                </th>
                                                <th className="w-36 px-3 py-2.5 text-right font-semibold">
                                                    Total Amount
                                                </th>
                                                <th className="w-20 px-3 py-2.5 text-center font-semibold">
                                                    Action
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((row, index) => {
                                                const breakdown =
                                                    lineBreakdown(row);
                                                const selectedProduct =
                                                    productList.find(
                                                        (option) =>
                                                            String(
                                                                option.id,
                                                            ) ===
                                                            row.product_id,
                                                    );

                                                return (
                                                    <tr
                                                        key={row.key}
                                                        className="border-t border-slate-100 bg-white first:border-t-0 hover:bg-slate-50/70"
                                                    >
                                                        <td className="min-w-56 px-3 py-2">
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
                                                                aria-label={`Item for row ${index + 1}`}
                                                                className="focus-visible:ring-ring h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm shadow-xs outline-none focus-visible:ring-2"
                                                            >
                                                                <option value="">
                                                                    Select
                                                                    product
                                                                </option>
                                                                {productList.map(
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
                                                            <input
                                                                type="hidden"
                                                                name={`items[${index}][unit_id]`}
                                                                value={
                                                                    row.unit_id
                                                                }
                                                            />
                                                            {selectedProduct?.sku && (
                                                                <p className="mt-1 px-1 font-mono text-[11px] text-slate-400">
                                                                    {
                                                                        selectedProduct.sku
                                                                    }
                                                                </p>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <div className="flex items-center justify-center gap-1">
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="icon"
                                                                    onClick={() =>
                                                                        stepQuantity(
                                                                            row,
                                                                            -1,
                                                                        )
                                                                    }
                                                                    aria-label={`Decrease quantity for row ${index + 1}`}
                                                                    className="size-8 text-red-600"
                                                                >
                                                                    <Minus className="size-4" />
                                                                </Button>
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
                                                                    className="h-8 w-16 text-center font-mono"
                                                                />
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="icon"
                                                                    onClick={() =>
                                                                        stepQuantity(
                                                                            row,
                                                                            1,
                                                                        )
                                                                    }
                                                                    aria-label={`Increase quantity for row ${index + 1}`}
                                                                    className="size-8 text-emerald-600"
                                                                >
                                                                    <Plus className="size-4" />
                                                                </Button>
                                                            </div>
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
                                                                aria-label={`Purchase price for row ${index + 1}`}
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
                                                        <td className="px-3 py-2">
                                                            <Input
                                                                id={`item-discount-${row.key}`}
                                                                name={`items[${index}][discount]`}
                                                                type="number"
                                                                min="0"
                                                                step="0.01"
                                                                value={
                                                                    row.discount
                                                                }
                                                                inputMode="decimal"
                                                                placeholder="0.00"
                                                                aria-label={`Discount for row ${index + 1}`}
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    updateRow(
                                                                        row.key,
                                                                        {
                                                                            discount:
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
                                                            <input
                                                                type="hidden"
                                                                name={`items[${index}][tax_rate]`}
                                                                value={
                                                                    row.tax_rate
                                                                }
                                                            />
                                                            <span className="inline-block w-full rounded-md bg-slate-100 px-2.5 py-2 font-mono text-slate-700">
                                                                {money(
                                                                    breakdown.tax,
                                                                )}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2 text-right align-middle">
                                                            <span className="inline-block w-full rounded-md bg-slate-100 px-2.5 py-2 font-mono text-slate-700">
                                                                {money(
                                                                    breakdown.unitCost,
                                                                )}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2 text-right align-middle">
                                                            <span className="inline-block w-full rounded-md border border-amber-300 bg-white px-2.5 py-2 font-mono font-semibold text-slate-900">
                                                                {money(
                                                                    breakdown.total,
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
                                                                className="size-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                                                            >
                                                                <Trash2 className="size-4" />
                                                            </Button>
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
                            title="Totals"
                            description="Charges and the purchase total."
                            icon={<Settings2 className="size-4" />}
                        >
                            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="grid content-start gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                                        <FormField
                                            id="discount"
                                            label="Discount on All"
                                            error={visibleError(
                                                'discount',
                                                errors.discount as
                                                    | string
                                                    | undefined,
                                            )}
                                        >
                                            <div className="flex h-9 items-stretch">
                                                <Input
                                                    id="discount"
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={discount}
                                                    inputMode="decimal"
                                                    placeholder="0.00"
                                                    onChange={(event) =>
                                                        setDiscount(
                                                            event.target.value,
                                                        )
                                                    }
                                                    onBlur={() =>
                                                        markTouched('discount')
                                                    }
                                                    className="h-9 min-w-0 flex-1 rounded-r-none font-mono"
                                                />
                                                <select
                                                    id="discount_type"
                                                    aria-label="Discount type"
                                                    value={discountType}
                                                    onChange={(event) =>
                                                        setDiscountType(
                                                            event.target
                                                                .value as
                                                                | 'amount'
                                                                | 'percent',
                                                        )
                                                    }
                                                    className="border-input focus-visible:ring-ring h-9 w-20 shrink-0 rounded-l-none rounded-r-md border border-l-0 bg-slate-50 px-2 text-sm font-medium text-slate-700 shadow-xs outline-none focus-visible:ring-2"
                                                >
                                                    <option value="amount">
                                                        {currencyIcon}
                                                    </option>
                                                    <option value="percent">
                                                        %
                                                    </option>
                                                </select>
                                                <input
                                                    type="hidden"
                                                    name="discount"
                                                    value={discountAmount}
                                                />
                                            </div>
                                        </FormField>
                                        <FormField
                                            id="tax"
                                            label="Tax"
                                            error={visibleError(
                                                'tax',
                                                errors.tax as
                                                    | string
                                                    | undefined,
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
                                                placeholder="0.00"
                                                onChange={(event) =>
                                                    setTax(event.target.value)
                                                }
                                                onBlur={() =>
                                                    markTouched('tax')
                                                }
                                                className="h-9 font-mono"
                                            />
                                        </FormField>
                                    </div>
                                    <div className="grid content-start gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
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
                                                placeholder="0.00"
                                                onChange={(event) =>
                                                    setShipping(
                                                        event.target.value,
                                                    )
                                                }
                                                className="h-9 font-mono"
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
                                                placeholder="0.00"
                                                onChange={(event) =>
                                                    setOtherCharges(
                                                        event.target.value,
                                                    )
                                                }
                                                className="h-9 font-mono"
                                            />
                                        </FormField>
                                    </div>
                                </div>

                                <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                                    <dl className="space-y-2.5 text-sm">
                                        {[
                                            ['Subtotal', subtotal, false],
                                            [
                                                'Discount on All',
                                                discountAmount,
                                                true,
                                            ],
                                            ['Tax', Number(tax || 0), false],
                                            [
                                                'Shipping',
                                                Number(shipping || 0),
                                                false,
                                            ],
                                            [
                                                'Other Charges',
                                                Number(otherCharges || 0),
                                                false,
                                            ],
                                        ].map(([label, value, isDeduction]) => (
                                            <div
                                                key={label as string}
                                                className="flex items-center justify-between gap-4"
                                            >
                                                <dt className="text-slate-500">
                                                    {label as string}
                                                </dt>
                                                <dd className="font-mono font-medium text-slate-800">
                                                    {isDeduction &&
                                                    (value as number) > 0
                                                        ? '− '
                                                        : ''}
                                                    {currencyIcon}{' '}
                                                    {money(value as number)}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                    <div className="mt-4 flex items-center justify-between gap-4 border-t border-slate-200 pt-4">
                                        <dt className="text-base font-semibold text-slate-900">
                                            Grand Total
                                        </dt>
                                        <dd className="font-mono text-xl font-bold text-[#1b5bb5]">
                                            {currencyIcon} {money(total)}
                                        </dd>
                                    </div>
                                </div>
                            </div>
                        </FormSection>

                        {(isEdit ||
                            supplierProductPayments?.has_previous_purchase) && (
                        <FormSection
                            title="Previous Payments"
                            description={
                                isEdit
                                    ? 'Payments already recorded against this purchase.'
                                    : 'Payments on earlier purchases from this supplier for the selected products.'
                            }
                            icon={<Wallet className="size-4" />}
                        >
                            <div className="overflow-hidden rounded-lg border border-slate-200">
                                <table className="w-full text-sm">
                                    <thead className="bg-primary/10 text-left text-xs font-semibold tracking-wide text-primary uppercase">
                                        <tr>
                                            <th className="w-12 px-4 py-2.5">
                                                #
                                            </th>
                                            {!isEdit && (
                                                <th className="px-4 py-2.5">
                                                    Purchase
                                                </th>
                                            )}
                                            <th className="px-4 py-2.5">
                                                Date
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Payment Type
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Payment Note
                                            </th>
                                            <th className="px-4 py-2.5 text-right">
                                                Payment
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {previousPaymentRows.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={isEdit ? 5 : 6}
                                                    className="px-4 py-6 text-center text-slate-500"
                                                >
                                                    No payments recorded yet.
                                                </td>
                                            </tr>
                                        ) : (
                                            previousPaymentRows.map((payment, index) => (
                                                <tr key={payment.id}>
                                                    <td className="px-4 py-2.5 text-slate-500">
                                                        {index + 1}
                                                    </td>
                                                    {!isEdit && (
                                                        <td className="px-4 py-2.5 text-slate-700">
                                                            {payment.purchase_no ??
                                                                '—'}
                                                        </td>
                                                    )}
                                                    <td className="px-4 py-2.5 text-slate-700">
                                                        {formatDisplayDate(
                                                            payment.paid_at,
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-slate-700">
                                                        {payment.method
                                                            ? (PAYMENT_METHOD_LABELS[
                                                                  payment.method
                                                              ] ??
                                                              payment.method)
                                                            : '—'}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-slate-600">
                                                        {payment.note ?? '—'}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900">
                                                        {currencyIcon}{' '}
                                                        {money(payment.amount)}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                    {previousPaymentRows.length > 0 && (
                                        <tfoot className="border-t border-emerald-200 bg-emerald-50 font-semibold text-emerald-700">
                                            <tr>
                                                <td
                                                    colSpan={isEdit ? 4 : 5}
                                                    className="px-4 py-2.5 text-right"
                                                >
                                                    Total Payment
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono">
                                                    {currencyIcon}{' '}
                                                    {money(
                                                        previousPaymentRows.reduce(
                                                            (sum, payment) =>
                                                                sum +
                                                                Number(
                                                                    payment.amount,
                                                                ),
                                                            0,
                                                        ),
                                                    )}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </FormSection>
                        )}

                        {isEdit && canPay && purchase && (
                            <FormSection
                                title="Make Payment"
                                description={`Due ${currencyIcon} ${money(purchase.due_amount)}. Posted to the supplier ledger.`}
                                icon={<Wallet className="size-4" />}
                            >
                                <div className="grid gap-4 rounded-lg bg-slate-100 p-4 sm:grid-cols-2">
                                    <FormField
                                        id="make_payment_amount"
                                        label="Amount"
                                    >
                                        <Input
                                            id="make_payment_amount"
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            inputMode="decimal"
                                            placeholder="0.00"
                                            value={makePaymentAmount}
                                            onChange={(event) =>
                                                setMakePaymentAmount(
                                                    event.target.value,
                                                )
                                            }
                                            className="bg-white font-mono"
                                        />
                                    </FormField>
                                    <FormField
                                        id="make_payment_method"
                                        label="Payment Type"
                                    >
                                        <select
                                            id="make_payment_method"
                                            value={makePaymentMethod}
                                            onChange={(event) =>
                                                setMakePaymentMethod(
                                                    event.target.value,
                                                )
                                            }
                                            className={selectClassName}
                                        >
                                            <option value="">Not set</option>
                                            {Object.entries(
                                                PAYMENT_METHOD_LABELS,
                                            ).map(([value, label]) => (
                                                <option
                                                    key={value}
                                                    value={value}
                                                >
                                                    {label}
                                                </option>
                                            ))}
                                        </select>
                                    </FormField>
                                    <FormField
                                        id="make_payment_note"
                                        label="Payment Note"
                                        className="sm:col-span-2"
                                    >
                                        <Input
                                            id="make_payment_note"
                                            value={makePaymentNote}
                                            onChange={(event) =>
                                                setMakePaymentNote(
                                                    event.target.value,
                                                )
                                            }
                                            className="bg-white"
                                        />
                                    </FormField>
                                    <div className="flex justify-end sm:col-span-2">
                                        <Button
                                            type="button"
                                            onClick={recordMakePayment}
                                            disabled={makePaymentBusy}
                                        >
                                            Record Payment
                                        </Button>
                                    </div>
                                </div>
                            </FormSection>
                        )}

                        {!isEdit && (
                            <FormSection
                                title="Payment"
                                description="Optional amount paid when this purchase is saved."
                                icon={<Wallet className="size-4" />}
                            >
                                <div className="grid gap-4 rounded-lg bg-slate-100 p-4 sm:grid-cols-2">
                                    <FormField
                                        id="paid_amount"
                                        label="Amount"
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
                                            className="h-9 bg-white"
                                        />
                                    </FormField>
                                    <FormField
                                        id="payment_method"
                                        label="Payment Type"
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
                            </FormSection>
                        )}

                        <FormSection
                            title="Notes"
                            description="Internal notes about this purchase."
                            icon={<FileText className="size-4" />}
                        >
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
                                className="h-9 min-w-36 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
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
                    <ProductQuickCreateDialog
                        open={productDialogOpen}
                        onOpenChange={setProductDialogOpen}
                        companyId={companyId}
                        initialName={productDialogName}
                        categoryOptions={productCategoryOptions}
                        unitOptions={unitOptions}
                        taxOptions={productTaxOptions}
                        brandOptions={productBrandOptions}
                        manufacturerOptions={productManufacturerOptions}
                        warehouseOptions={productWarehouseOptions}
                        onCreated={(product) => {
                            setProductList((previous) =>
                                [...previous, product].sort((a, b) =>
                                    a.name.localeCompare(b.name),
                                ),
                            );
                            addProductFromSearch(product);
                        }}
                    />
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
