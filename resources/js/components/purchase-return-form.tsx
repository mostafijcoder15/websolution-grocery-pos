import { Form, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    LoaderCircle,
    Minus,
    Package,
    Plus,
    TriangleAlert,
    Undo2,
    Wallet,
} from 'lucide-react';
import {
    useMemo,
    useRef,
    useState,
    type MouseEvent as ReactMouseEvent,
    type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { FormField, FormSection } from '@/components/form-field';
import { FormSubmitWatcher, focusFirstError } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFormatters } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Purchase } from '@/types/purchase';

type ReturnBatchOption = {
    id: number;
    batch_no: string;
    product_id: number;
    warehouse_id: number;
    remaining_qty: string | number;
    warehouse?: string | null;
};

type ReturnRow = {
    purchase_item_id: number;
    product_id: number;
    product_name: string;
    product_code: string;
    track_batch: boolean;
    received_quantity: number;
    returned_quantity: number;
    max_quantity: number;
    purchase_quantity: number;
    purchase_discount: number;
    selected: boolean;
    unit_cost: string;
    discount: string;
    tax_rate: string;
    batch_id: string;
    quantity: string;
};

const ERROR_ORDER = ['return_date', 'items', 'refund_amount'];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

function toNumber(value: string | number | null | undefined): number {
    const numeric = Number(value ?? 0);

    return Number.isFinite(numeric) ? numeric : 0;
}

function lineGross(row: ReturnRow): number {
    return toNumber(row.quantity) * toNumber(row.unit_cost);
}

// Default discount: the purchase line's discount scaled to the returned quantity.
function proportionalDiscount(row: ReturnRow): number {
    if (row.purchase_quantity <= 0) {
        return 0;
    }

    return Math.min(
        lineGross(row),
        (row.purchase_discount * toNumber(row.quantity)) /
            row.purchase_quantity,
    );
}

function lineDiscount(row: ReturnRow): number {
    return row.discount !== ''
        ? toNumber(row.discount)
        : proportionalDiscount(row);
}

function lineSubtotal(row: ReturnRow): number {
    return Math.max(0, lineGross(row) - lineDiscount(row));
}

function lineTax(row: ReturnRow): number {
    return lineSubtotal(row) * (toNumber(row.tax_rate) / 100);
}

function lineTotal(row: ReturnRow): number {
    return lineSubtotal(row) + lineTax(row);
}

function lineUnitCost(row: ReturnRow): number {
    const quantity = toNumber(row.quantity);

    return quantity > 0 ? lineTotal(row) / quantity : 0;
}

function clampQuantity(value: number, max: number): number {
    const bounded = Math.min(max, Math.max(0, value));

    return Math.round(bounded * 1000) / 1000;
}

export function PurchaseReturnForm({
    purchase,
    batchOptions,
    nextReturnNo,
}: {
    purchase: Purchase;
    batchOptions: ReturnBatchOption[];
    nextReturnNo: string | null;
}) {
    const action = `/purchases/${purchase.id}/returns`;
    const items = purchase.items ?? [];
    const formatters = useFormatters();

    const [returnDate, setReturnDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [reason, setReason] = useState('');
    const [status, setStatus] = useState<'completed' | 'cancelled'>(
        'completed',
    );
    const [refundAmount, setRefundAmount] = useState('');
    const [rows, setRows] = useState<ReturnRow[]>(() =>
        items.map((item) => {
            const received = toNumber(item.received_quantity);
            const returned = (
                item.return_items ??
                item.returnItems ??
                []
            ).reduce((sum, entry) => sum + toNumber(entry.quantity), 0);

            return {
                purchase_item_id: item.id,
                product_id: item.product_id,
                product_name: item.product?.name ?? `#${item.product_id}`,
                product_code: item.product?.code ?? '',
                track_batch: Boolean(item.product?.track_batch),
                received_quantity: received,
                returned_quantity: returned,
                max_quantity: Math.max(0, received - returned),
                purchase_quantity: toNumber(item.quantity),
                purchase_discount: toNumber(item.discount),
                selected: true,
                unit_cost: String(toNumber(item.unit_cost)),
                discount: '',
                tax_rate: String(toNumber(item.tax_rate)),
                batch_id: '',
                quantity: '',
            };
        }),
    );

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);

    const submitAttemptedRef = useRef(false);

    const batchesByProduct = useMemo(() => {
        const grouped = new Map<number, ReturnBatchOption[]>();

        for (const batch of batchOptions) {
            grouped.set(batch.product_id, [
                ...(grouped.get(batch.product_id) ?? []),
                batch,
            ]);
        }

        return grouped;
    }, [batchOptions]);

    const isReturnable = (row: ReturnRow): boolean =>
        row.max_quantity > 0 &&
        (!row.track_batch ||
            (batchesByProduct.get(row.product_id)?.length ?? 0) > 0);

    const returnableRows = rows.filter(isReturnable);

    // Only lines with a return quantity are submitted; the rest stay listed.
    const selectedRows = returnableRows.filter(
        (row) => row.selected && toNumber(row.quantity) > 0,
    );

    const totalQuantity = selectedRows.reduce(
        (sum, row) => sum + toNumber(row.quantity),
        0,
    );
    const subtotal = selectedRows.reduce(
        (sum, row) => sum + lineSubtotal(row),
        0,
    );
    const discountTotal = selectedRows.reduce(
        (sum, row) => sum + lineDiscount(row),
        0,
    );
    const tax = selectedRows.reduce((sum, row) => sum + lineTax(row), 0);
    const returnTotal = subtotal + tax;
    const refundValue = toNumber(refundAmount);
    const dueReduction = Math.max(0, returnTotal - refundValue);

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};

        if (returnDate === '') {
            result.return_date = 'Return date is required.';
        }

        if (selectedRows.length === 0) {
            result.items = 'Enter a return quantity for at least one item.';
        }

        for (const row of selectedRows) {
            const quantity = toNumber(row.quantity);

            if (!(quantity > 0)) {
                result.items = `Enter a return quantity for ${row.product_name}.`;
                break;
            }

            if (quantity > row.max_quantity) {
                result.items = `Cannot return more than ${row.max_quantity} of ${row.product_name}.`;
                break;
            }

            if (row.track_batch && row.batch_id === '') {
                result.items = `Select a batch to return ${row.product_name}.`;
                break;
            }
        }

        for (const row of selectedRows) {
            if (row.unit_cost.trim() === '' || toNumber(row.unit_cost) < 0) {
                result.items = `Enter a valid purchase price for ${row.product_name}.`;
                break;
            }

            if (toNumber(row.tax_rate) < 0 || toNumber(row.tax_rate) > 100) {
                result.items = `Tax for ${row.product_name} must be between 0% and 100%.`;
                break;
            }

            if (lineDiscount(row) < 0 || lineDiscount(row) > lineGross(row)) {
                result.items = `Discount for ${row.product_name} cannot exceed its line amount.`;
                break;
            }
        }

        if (
            refundAmount.trim() !== '' &&
            refundValue > toNumber(purchase.paid_amount)
        ) {
            result.refund_amount = 'Refund cannot exceed the paid amount.';
        }

        return result;
    }, [
        returnDate,
        selectedRows,
        refundAmount,
        refundValue,
        purchase.paid_amount,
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

    const updateRow = (
        purchaseItemId: number,
        patch: Partial<ReturnRow>,
    ): void => {
        setRows((previous) =>
            previous.map((row) =>
                row.purchase_item_id === purchaseItemId
                    ? { ...row, ...patch }
                    : row,
            ),
        );
    };

    const stepQuantity = (row: ReturnRow, delta: number): void => {
        const current = toNumber(row.quantity);

        updateRow(row.purchase_item_id, {
            quantity: String(clampQuantity(current + delta, row.max_quantity)),
        });
        markTouched('items');
    };

    const serverRowError = (
        index: number,
        field: string,
        errors: Record<string, string | undefined>,
    ): string | undefined => errors[`items.${index}.${field}`];

    const itemsServerError = (
        errors: Record<string, string | undefined>,
    ): string | undefined => {
        if (errors.items) {
            return errors.items;
        }

        return Object.entries(errors).find(([key]) =>
            key.startsWith('items.'),
        )?.[1];
    };

    return (
        <Form action={action} method="post" options={{ preserveScroll: true }}>
            {({ processing, errors, wasSuccessful }) => {
                const serverErrors = errors as Record<
                    string,
                    string | undefined
                >;
                const itemsError = visibleError(
                    'items',
                    itemsServerError(serverErrors),
                );

                return (
                    <>
                        <FormSubmitWatcher
                            wasSuccessful={wasSuccessful}
                            errors={errors as Record<string, string>}
                            onSubmitted={() => {
                                submitAttemptedRef.current = false;
                            }}
                            onServerErrors={(serverValidationErrors) => {
                                if (submitAttemptedRef.current) {
                                    submitAttemptedRef.current = false;
                                    toast.error(
                                        'Please fix the highlighted fields.',
                                    );
                                    focusFirstError(
                                        serverValidationErrors,
                                        ERROR_ORDER,
                                    );
                                }
                            }}
                        />

                        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                                    Purchases · Returns
                                </p>
                                <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                    New purchase return
                                </h1>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9"
                                asChild
                            >
                                <Link href={`/purchases/${purchase.id}`}>
                                    <ArrowLeft className="size-4" />
                                    Back to Purchase
                                </Link>
                            </Button>
                        </header>

                        {Object.keys(errors).length > 0 && (
                            <div
                                role="alert"
                                className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                            >
                                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                                Please correct the highlighted fields before
                                saving.
                            </div>
                        )}

                        <div className="grid gap-5">
                            <FormSection
                                title="Return details"
                                description={`Against purchase ${purchase.purchase_no}. Stock, dues and the supplier ledger update when you record the return.`}
                                icon={<Undo2 className="size-4" />}
                            >
                                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                    <ReadOnlyField
                                        label="Return No"
                                        value={nextReturnNo ?? 'Auto'}
                                        mono
                                    />
                                    <ReadOnlyField
                                        label="Purchase Code"
                                        value={purchase.purchase_no}
                                        mono
                                    />
                                    <ReadOnlyField
                                        label="Supplier"
                                        value={purchase.supplier?.name ?? '—'}
                                    />
                                    <ReadOnlyField
                                        label="Warehouse"
                                        value={purchase.warehouse?.name ?? '—'}
                                    />
                                    <FormField
                                        id="return_date"
                                        label="Return Date"
                                        required
                                        error={visibleError(
                                            'return_date',
                                            serverErrors.return_date,
                                        )}
                                    >
                                        <DatePicker
                                            id="return_date"
                                            name="return_date"
                                            value={returnDate}
                                            onChange={setReturnDate}
                                            onBlur={() =>
                                                markTouched('return_date')
                                            }
                                            ariaInvalid={
                                                !!visibleError(
                                                    'return_date',
                                                    serverErrors.return_date,
                                                )
                                            }
                                        />
                                    </FormField>
                                    <FormField
                                        id="status"
                                        label="Status"
                                        error={serverErrors.status}
                                        hint={
                                            status === 'cancelled'
                                                ? 'Recorded only: stock, totals and supplier balance are not changed.'
                                                : undefined
                                        }
                                    >
                                        <select
                                            id="status"
                                            name="status"
                                            value={status}
                                            onChange={(event) =>
                                                setStatus(
                                                    event.target.value ===
                                                        'cancelled'
                                                        ? 'cancelled'
                                                        : 'completed',
                                                )
                                            }
                                            className={selectClassName}
                                        >
                                            <option value="completed">
                                                Return
                                            </option>
                                            <option value="cancelled">
                                                Cancel
                                            </option>
                                        </select>
                                    </FormField>
                                </div>
                            </FormSection>

                            <FormSection
                                title="Return items"
                                description="Items load automatically with the quantity still returnable. Adjust quantity, purchase price, discount or tax per line; remove a line to leave it out of the return."
                                icon={<Package className="size-4" />}
                            >
                                {itemsError && (
                                    <p
                                        id="items-error"
                                        role="alert"
                                        className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                                    >
                                        <TriangleAlert className="size-4 shrink-0" />
                                        {itemsError}
                                    </p>
                                )}

                                <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[960px] text-sm">
                                            <thead>
                                                <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white uppercase">
                                                    <th className="px-3 py-2.5">
                                                        Item
                                                    </th>
                                                    <th className="w-24 px-3 py-2.5 text-right">
                                                        Previous qty
                                                    </th>
                                                    <th className="w-40 px-3 py-2.5">
                                                        Return qty
                                                    </th>
                                                    <th className="w-28 px-3 py-2.5 text-right">
                                                        Purchase price
                                                    </th>
                                                    <th className="w-24 px-3 py-2.5 text-right">
                                                        Discount
                                                    </th>
                                                    <th className="w-28 px-3 py-2.5 text-right">
                                                        Tax
                                                    </th>
                                                    <th className="w-28 px-3 py-2.5 text-right">
                                                        Unit cost
                                                    </th>
                                                    <th className="w-32 px-3 py-2.5 text-right">
                                                        Total
                                                    </th>
                                                    <th className="w-16 px-3 py-2.5 text-center">
                                                        Action
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-200">
                                                {returnableRows.length ===
                                                    0 && (
                                                    <tr>
                                                        <td
                                                            colSpan={9}
                                                            className="px-4 py-10 text-center text-sm text-slate-500"
                                                        >
                                                            {rows.length === 0
                                                                ? 'This purchase has no items.'
                                                                : 'No received items are left to return. Only received quantities can be returned; receive the goods first.'}
                                                        </td>
                                                    </tr>
                                                )}

                                                {returnableRows.map((row) => {
                                                    const itemIndex =
                                                        selectedRows.indexOf(
                                                            row,
                                                        );
                                                    const batches =
                                                        batchesByProduct.get(
                                                            row.product_id,
                                                        ) ?? [];
                                                    const quantity = toNumber(
                                                        row.quantity,
                                                    );
                                                    const rowError =
                                                        serverRowError(
                                                            itemIndex,
                                                            'quantity',
                                                            serverErrors,
                                                        ) ??
                                                        serverRowError(
                                                            itemIndex,
                                                            'batch_id',
                                                            serverErrors,
                                                        ) ??
                                                        serverRowError(
                                                            itemIndex,
                                                            'purchase_item_id',
                                                            serverErrors,
                                                        );

                                                    return (
                                                        <tr
                                                            key={
                                                                row.purchase_item_id
                                                            }
                                                            className={cn(
                                                                'align-top hover:bg-slate-50/60',
                                                                !row.selected &&
                                                                    'opacity-50',
                                                            )}
                                                        >
                                                            <td className="px-3 py-3">
                                                                <p className="font-medium text-slate-900">
                                                                    {
                                                                        row.product_name
                                                                    }
                                                                </p>
                                                                <p className="font-mono text-xs text-slate-500">
                                                                    {row.product_code ||
                                                                        '—'}
                                                                </p>
                                                                <select
                                                                    id={`batch-${row.purchase_item_id}`}
                                                                    value={
                                                                        row.batch_id
                                                                    }
                                                                    aria-label={`Batch for ${row.product_name}`}
                                                                    aria-invalid={
                                                                        row.track_batch &&
                                                                        row.batch_id ===
                                                                            ''
                                                                            ? true
                                                                            : undefined
                                                                    }
                                                                    onChange={(
                                                                        event,
                                                                    ) => {
                                                                        updateRow(
                                                                            row.purchase_item_id,
                                                                            {
                                                                                batch_id:
                                                                                    event
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        );
                                                                        markTouched(
                                                                            'items',
                                                                        );
                                                                    }}
                                                                    className={cn(
                                                                        selectClassName,
                                                                        'mt-2 h-8 text-xs',
                                                                    )}
                                                                >
                                                                    <option value="">
                                                                        {row.track_batch
                                                                            ? 'Select batch'
                                                                            : 'No batch'}
                                                                    </option>
                                                                    {batches.map(
                                                                        (
                                                                            batch,
                                                                        ) => (
                                                                            <option
                                                                                key={
                                                                                    batch.id
                                                                                }
                                                                                value={
                                                                                    batch.id
                                                                                }
                                                                            >
                                                                                {
                                                                                    batch.batch_no
                                                                                }{' '}
                                                                                ·
                                                                                avail{' '}
                                                                                {formatters.qty(
                                                                                    batch.remaining_qty,
                                                                                )}
                                                                                {batch.warehouse
                                                                                    ? ` · ${batch.warehouse}`
                                                                                    : ''}
                                                                            </option>
                                                                        ),
                                                                    )}
                                                                </select>
                                                                {rowError && (
                                                                    <p className="mt-1 text-xs text-red-600">
                                                                        {
                                                                            rowError
                                                                        }
                                                                    </p>
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-mono text-slate-700">
                                                                {formatters.qty(
                                                                    row.received_quantity,
                                                                )}
                                                                {row.returned_quantity >
                                                                    0 && (
                                                                    <span className="block text-[11px] text-slate-400">
                                                                        returned{' '}
                                                                        {formatters.qty(
                                                                            row.returned_quantity,
                                                                        )}
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-3">
                                                                <div className="border-input flex h-9 w-36 items-stretch overflow-hidden rounded-md border bg-white shadow-xs">
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Decrease quantity for ${row.product_name}`}
                                                                        disabled={
                                                                            quantity <=
                                                                            0
                                                                        }
                                                                        onClick={() =>
                                                                            stepQuantity(
                                                                                row,
                                                                                -1,
                                                                            )
                                                                        }
                                                                        className="flex w-8 shrink-0 items-center justify-center text-slate-500 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                                                                    >
                                                                        <Minus className="size-3.5" />
                                                                    </button>
                                                                    <input
                                                                        id={`quantity-${row.purchase_item_id}`}
                                                                        type="number"
                                                                        min="0"
                                                                        max={
                                                                            row.max_quantity
                                                                        }
                                                                        step="0.001"
                                                                        inputMode="decimal"
                                                                        placeholder="0"
                                                                        value={
                                                                            row.quantity
                                                                        }
                                                                        aria-label={`Return quantity for ${row.product_name}`}
                                                                        onChange={(
                                                                            event,
                                                                        ) => {
                                                                            updateRow(
                                                                                row.purchase_item_id,
                                                                                {
                                                                                    quantity:
                                                                                        event
                                                                                            .target
                                                                                            .value,
                                                                                },
                                                                            );
                                                                            markTouched(
                                                                                'items',
                                                                            );
                                                                        }}
                                                                        className="border-input min-w-0 flex-1 [appearance:textfield] border-x bg-transparent px-1 text-center font-mono text-sm outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Increase quantity for ${row.product_name}`}
                                                                        disabled={
                                                                            quantity >=
                                                                            row.max_quantity
                                                                        }
                                                                        onClick={() =>
                                                                            stepQuantity(
                                                                                row,
                                                                                1,
                                                                            )
                                                                        }
                                                                        className="flex w-8 shrink-0 items-center justify-center text-slate-500 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                                                                    >
                                                                        <Plus className="size-3.5" />
                                                                    </button>
                                                                </div>
                                                                <p className="mt-1 text-[11px] text-slate-400">
                                                                    max{' '}
                                                                    {formatters.qty(
                                                                        row.max_quantity,
                                                                    )}
                                                                </p>
                                                            </td>
                                                            <td className="px-3 py-3">
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    step="0.01"
                                                                    inputMode="decimal"
                                                                    value={
                                                                        row.unit_cost
                                                                    }
                                                                    aria-label={`Purchase price for ${row.product_name}`}
                                                                    onChange={(
                                                                        event,
                                                                    ) => {
                                                                        updateRow(
                                                                            row.purchase_item_id,
                                                                            {
                                                                                unit_cost:
                                                                                    event
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        );
                                                                        markTouched(
                                                                            'items',
                                                                        );
                                                                    }}
                                                                    className="border-input h-9 w-full rounded-md border bg-white px-2 text-right font-mono text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                                />
                                                            </td>
                                                            <td className="px-3 py-3">
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    step="0.01"
                                                                    inputMode="decimal"
                                                                    value={
                                                                        row.discount
                                                                    }
                                                                    placeholder={proportionalDiscount(
                                                                        row,
                                                                    ).toFixed(
                                                                        2,
                                                                    )}
                                                                    aria-label={`Discount for ${row.product_name}`}
                                                                    onChange={(
                                                                        event,
                                                                    ) => {
                                                                        updateRow(
                                                                            row.purchase_item_id,
                                                                            {
                                                                                discount:
                                                                                    event
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        );
                                                                        markTouched(
                                                                            'items',
                                                                        );
                                                                    }}
                                                                    className="border-input h-9 w-full rounded-md border bg-white px-2 text-right font-mono text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                                />
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-mono text-slate-700">
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    max="100"
                                                                    step="0.01"
                                                                    inputMode="decimal"
                                                                    value={
                                                                        row.tax_rate
                                                                    }
                                                                    aria-label={`Tax rate for ${row.product_name}`}
                                                                    onChange={(
                                                                        event,
                                                                    ) => {
                                                                        updateRow(
                                                                            row.purchase_item_id,
                                                                            {
                                                                                tax_rate:
                                                                                    event
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        );
                                                                        markTouched(
                                                                            'items',
                                                                        );
                                                                    }}
                                                                    className="border-input h-9 w-full rounded-md border bg-white px-2 text-right font-mono text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                                />
                                                                <span className="block text-right text-[11px] text-slate-400">
                                                                    {formatters.moneyExact(
                                                                        lineTax(
                                                                            row,
                                                                        ),
                                                                    )}
                                                                </span>
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-mono text-slate-700">
                                                                {formatters.moneyExact(
                                                                    lineUnitCost(
                                                                        row,
                                                                    ),
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900">
                                                                {formatters.moneyExact(
                                                                    lineTotal(
                                                                        row,
                                                                    ),
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-3 text-center">
                                                                {row.selected ? (
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Remove ${row.product_name} from return`}
                                                                        onClick={() => {
                                                                            updateRow(
                                                                                row.purchase_item_id,
                                                                                {
                                                                                    selected: false,
                                                                                },
                                                                            );
                                                                            markTouched(
                                                                                'items',
                                                                            );
                                                                        }}
                                                                        className="inline-flex size-8 items-center justify-center rounded-md bg-red-600 text-white transition-colors hover:bg-red-700"
                                                                    >
                                                                        <Minus className="size-4" />
                                                                    </button>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Add ${row.product_name} to return`}
                                                                        onClick={() => {
                                                                            updateRow(
                                                                                row.purchase_item_id,
                                                                                {
                                                                                    selected: true,
                                                                                    quantity:
                                                                                        quantity >
                                                                                        0
                                                                                            ? row.quantity
                                                                                            : String(
                                                                                                  row.max_quantity,
                                                                                              ),
                                                                                },
                                                                            );
                                                                            markTouched(
                                                                                'items',
                                                                            );
                                                                        }}
                                                                        className="inline-flex size-8 items-center justify-center rounded-md border border-slate-300 text-slate-600 transition-colors hover:bg-slate-100"
                                                                    >
                                                                        <Plus className="size-4" />
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                            {selectedRows.length > 0 && (
                                                <tfoot className="bg-slate-50 text-sm font-semibold text-slate-900">
                                                    <tr>
                                                        <td className="px-3 py-2.5 text-right text-xs tracking-wide text-slate-500 uppercase">
                                                            Total
                                                        </td>
                                                        <td />
                                                        <td className="px-3 py-2.5 font-mono">
                                                            {formatters.qty(
                                                                totalQuantity,
                                                            )}
                                                        </td>
                                                        <td />
                                                        <td className="px-3 py-2.5 text-right font-mono">
                                                            {formatters.moneyExact(
                                                                discountTotal,
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2.5 text-right font-mono">
                                                            {formatters.moneyExact(
                                                                tax,
                                                            )}
                                                        </td>
                                                        <td />
                                                        <td className="px-3 py-2.5 text-right font-mono">
                                                            {formatters.moneyExact(
                                                                returnTotal,
                                                            )}
                                                        </td>
                                                        <td />
                                                    </tr>
                                                </tfoot>
                                            )}
                                        </table>
                                    </div>
                                </div>
                                {selectedRows.map((row, index) => (
                                    <div
                                        key={row.purchase_item_id}
                                        className="hidden"
                                    >
                                        <input
                                            type="hidden"
                                            name={`items[${index}][purchase_item_id]`}
                                            value={row.purchase_item_id}
                                        />
                                        <input
                                            type="hidden"
                                            name={`items[${index}][batch_id]`}
                                            value={row.batch_id}
                                        />
                                        <input
                                            type="hidden"
                                            name={`items[${index}][quantity]`}
                                            value={row.quantity}
                                        />
                                        <input
                                            type="hidden"
                                            name={`items[${index}][unit_cost]`}
                                            value={row.unit_cost}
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
                                    </div>
                                ))}
                            </FormSection>

                            <FormSection
                                title="Refund & totals"
                                description="Optional cash refund and reason. Totals are an estimate until the return is recorded."
                                icon={<Wallet className="size-4" />}
                            >
                                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
                                    <div className="grid gap-4">
                                        <FormField
                                            id="refund_amount"
                                            label="Cash Refund"
                                            hint={`Up to ${formatters.moneyExact(
                                                purchase.paid_amount,
                                            )} paid to the supplier`}
                                            error={visibleError(
                                                'refund_amount',
                                                serverErrors.refund_amount,
                                            )}
                                        >
                                            <Input
                                                id="refund_amount"
                                                name="refund_amount"
                                                type="number"
                                                inputMode="decimal"
                                                min="0"
                                                step="0.01"
                                                placeholder="0.00"
                                                value={refundAmount}
                                                aria-invalid={
                                                    !!visibleError(
                                                        'refund_amount',
                                                        serverErrors.refund_amount,
                                                    ) || undefined
                                                }
                                                onChange={(event) =>
                                                    setRefundAmount(
                                                        event.target.value,
                                                    )
                                                }
                                                onBlur={() =>
                                                    markTouched('refund_amount')
                                                }
                                                className="h-9 text-right font-mono"
                                            />
                                        </FormField>

                                        <FormField
                                            id="reason"
                                            label="Reason"
                                            error={serverErrors.reason}
                                        >
                                            <textarea
                                                id="reason"
                                                name="reason"
                                                rows={3}
                                                maxLength={2000}
                                                value={reason}
                                                placeholder="Damaged, expired, wrong item…"
                                                onChange={(event) =>
                                                    setReason(
                                                        event.target.value,
                                                    )
                                                }
                                                className="border-input focus-visible:ring-ring min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2"
                                            />
                                        </FormField>
                                    </div>

                                    <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                                        <dl className="space-y-2.5 text-sm">
                                            <SummaryLine
                                                label="Subtotal"
                                                value={formatters.moneyExact(
                                                    subtotal,
                                                )}
                                            />
                                            <SummaryLine
                                                label="Tax"
                                                value={formatters.moneyExact(
                                                    tax,
                                                )}
                                            />
                                            <SummaryLine
                                                label="Cash refund"
                                                value={`− ${formatters.moneyExact(
                                                    refundValue,
                                                )}`}
                                            />
                                        </dl>
                                        <div className="mt-4 flex items-center justify-between gap-4 border-t border-slate-200 pt-4">
                                            <span className="text-base font-semibold text-slate-900">
                                                Return Total
                                            </span>
                                            <span className="font-mono text-xl font-bold text-[#1b5bb5]">
                                                {formatters.moneyExact(
                                                    returnTotal,
                                                )}
                                            </span>
                                        </div>
                                        <div className="mt-4 grid gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500">
                                            <SummaryLine
                                                label="Supplier due before return"
                                                value={formatters.moneyExact(
                                                    purchase.due_amount,
                                                )}
                                            />
                                            <SummaryLine
                                                label="Reduces due by"
                                                value={formatters.moneyExact(
                                                    dueReduction,
                                                )}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </FormSection>

                            <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                    variant="outline"
                                    className="h-9"
                                    asChild
                                >
                                    <Link href={`/purchases/${purchase.id}`}>
                                        Cancel
                                    </Link>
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
                                        ? 'Recording…'
                                        : 'Record return'}
                                </Button>
                            </div>
                        </div>
                    </>
                );
            }}
        </Form>
    );
}

function ReadOnlyField({
    label,
    value,
    mono = false,
}: {
    label: string;
    value: ReactNode;
    mono?: boolean;
}) {
    return (
        <div className="grid gap-1.5">
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <div
                className={cn(
                    'flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700',
                    mono && 'font-mono',
                )}
            >
                <span className="truncate">{value}</span>
            </div>
        </div>
    );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-mono font-medium text-slate-800">{value}</dd>
        </div>
    );
}
