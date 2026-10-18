import { Form, Link, router } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, TriangleAlert, Undo2 } from 'lucide-react';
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
import type { Purchase } from '@/types/purchase';

type ReturnBatchOption = {
    id: number;
    batch_no: string;
    product_id: number;
    warehouse_id: number;
    remaining_qty: string | number;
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
    batch_id: string;
    unit_cost: string;
    quantity: string;
    reason: string;
    selected: boolean;
};

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

const ERROR_ORDER = ['return_date', 'items', 'refund_amount'];

export function PurchaseReturnForm({
    purchase,
    batchOptions,
}: {
    purchase: Purchase;
    batchOptions: ReturnBatchOption[];
}) {
    const action = `/purchases/${purchase.id}/returns`;
    const items = purchase.items ?? [];

    const [returnDate, setReturnDate] = useState('');
    const [reason, setReason] = useState('');
    const [refundAmount, setRefundAmount] = useState('');
    const [rows, setRows] = useState<ReturnRow[]>(
        items.map((item) => {
            const received = Number(item.received_quantity ?? 0);
            const returned = (item.return_items ?? item.returnItems ?? []).reduce(
                (sum, entry) => sum + Number(entry.quantity ?? 0),
                0,
            );
            return {
                purchase_item_id: item.id,
                product_id: item.product_id,
                product_name: item.product?.name ?? `#${item.product_id}`,
                product_code: item.product?.code ?? '',
                track_batch: Boolean(item.product?.track_batch),
                received_quantity: received,
                returned_quantity: returned,
                max_quantity: Math.max(0, received - returned),
                batch_id: '',
                unit_cost:
                    item.unit_cost !== null && item.unit_cost !== undefined
                        ? String(item.unit_cost)
                        : '0',
                quantity: '',
                reason: '',
                selected: false,
            };
        }),
    );

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const selectedRows = useMemo(
        () => rows.filter((row) => row.selected),
        [rows],
    );

    const estimateTotal = selectedRows.reduce((sum, row) => {
        const quantity = Number(row.quantity);
        if (!(quantity > 0)) {
            return sum;
        }
        return sum + quantity * Number(row.unit_cost || 0);
    }, 0);

    const initialSnapshot = useRef(
        JSON.stringify({
            returnDate: '',
            reason: '',
            refundAmount: '',
            rows: [],
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                returnDate,
                reason,
                refundAmount,
                rows: rows.map((row) => ({
                    id: row.purchase_item_id,
                    quantity: row.quantity,
                    batch_id: row.batch_id,
                    reason: row.reason,
                    selected: row.selected,
                })),
            }),
        [returnDate, reason, refundAmount, rows],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        if (returnDate === '') {
            result.return_date = 'Return date is required.';
        }
        if (selectedRows.length === 0) {
            result.items = 'Select at least one item to return.';
        }
        for (const row of selectedRows) {
            const quantity = Number(row.quantity);
            if (!(quantity > 0)) {
                result.items = `Enter a return quantity for ${row.product_name}.`;
                break;
            }
            if (quantity > row.max_quantity) {
                result.items = `Cannot return more than ${row.max_quantity} of ${row.product_name} (received ${row.received_quantity}, already returned ${row.returned_quantity}).`;
                break;
            }
            if (row.track_batch && row.batch_id === '') {
                result.items = `Select a batch to return ${row.product_name}.`;
                break;
            }
        }
        if (
            refundAmount.trim() !== '' &&
            Number(refundAmount) > Number(purchase.paid_amount ?? 0)
        ) {
            result.refund_amount = 'Refund cannot exceed the paid amount.';
        }
        return result;
    }, [returnDate, selectedRows, refundAmount, purchase.paid_amount]);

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
            router.visit(`/purchases/${purchase.id}`);
            return;
        }
        pendingUrlRef.current = `/purchases/${purchase.id}`;
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? `/purchases/${purchase.id}`);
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

    return (
        <Form action={action} method="post" options={{ preserveScroll: true }}>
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
                                Purchases · Returns
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                Return against{' '}
                                <span className="font-mono">
                                    {purchase.purchase_no}
                                </span>
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                Select received quantities to return. Totals,
                                dues, stock and the supplier ledger update
                                automatically.
                            </p>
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
                            Please correct the highlighted fields before saving.
                        </div>
                    )}

                    <div className="grid gap-4">
                        <FormSection
                            title="Return Details"
                            description="Date, refund and reason."
                            icon={<Undo2 className="size-4" />}
                        >
                            <div className="grid gap-4 sm:grid-cols-3">
                                <FormField
                                    id="return_date"
                                    label="Return Date"
                                    required
                                    error={visibleError(
                                        'return_date',
                                        errors.return_date as
                                            | string
                                            | undefined,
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
                                                errors.return_date as
                                                    | string
                                                    | undefined,
                                            )
                                        }
                                    />
                                </FormField>
                                <FormField
                                    id="refund_amount"
                                    label="Cash Refund"
                                    error={visibleError(
                                        'refund_amount',
                                        errors.refund_amount as
                                            | string
                                            | undefined,
                                    )}
                                    hint={`Paid so far ${money(purchase.paid_amount)}.`}
                                >
                                    <Input
                                        id="refund_amount"
                                        name="refund_amount"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={refundAmount}
                                        inputMode="decimal"
                                        placeholder="0.00"
                                        onChange={(event) =>
                                            setRefundAmount(event.target.value)
                                        }
                                        onBlur={() =>
                                            markTouched('refund_amount')
                                        }
                                        className="h-9"
                                    />
                                </FormField>
                                <FormField
                                    id="reason"
                                    label="Reason"
                                    error={visibleError(
                                        'reason',
                                        errors.reason as string | undefined,
                                    )}
                                >
                                    <Input
                                        id="reason"
                                        name="reason"
                                        value={reason}
                                        maxLength={2000}
                                        placeholder="e.g. Damaged in transit"
                                        autoComplete="off"
                                        onChange={(event) =>
                                            setReason(event.target.value)
                                        }
                                        onBlur={() => markTouched('reason')}
                                        className="h-9"
                                    />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Return Items"
                            description="Tick received lines and enter return quantities. Stock leaves the warehouse on record."
                            icon={<Undo2 className="size-4" />}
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
                                                    <span className="sr-only">
                                                        Select
                                                    </span>
                                                </th>
                                                <th className="px-3 py-2.5 font-semibold">
                                                    Product
                                                </th>
                                                <th className="min-w-36 px-3 py-2.5 font-semibold">
                                                    Batch
                                                </th>
                                                <th className="w-24 px-3 py-2.5 text-right font-semibold">
                                                    Received
                                                </th>
                                                <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                                    Return Qty
                                                </th>
                                                <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                                    Unit Cost
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.map((row, index) => (
                                                <tr
                                                    key={row.purchase_item_id}
                                                    className="border-t border-slate-100 bg-white transition-colors first:border-t-0 hover:bg-slate-50/70"
                                                >
                                                    <td className="px-3 py-2 text-center align-middle">
                                                        <input
                                                            type="checkbox"
                                                            checked={
                                                                row.selected
                                                            }
                                                            onChange={(event) =>
                                                                updateRow(
                                                                    row.purchase_item_id,
                                                                    {
                                                                        selected:
                                                                            event
                                                                                .target
                                                                                .checked,
                                                                    },
                                                                )
                                                            }
                                                            aria-label={`Return ${row.product_name}`}
                                                            className="size-4 accent-[#1e3a5f]"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <span className="font-medium text-slate-900">
                                                            {row.product_name}
                                                        </span>
                                                        {row.product_code !==
                                                            '' && (
                                                            <code className="block text-xs text-slate-400">
                                                                {
                                                                    row.product_code
                                                                }
                                                            </code>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <select
                                                            value={row.batch_id}
                                                            disabled={
                                                                !row.selected
                                                            }
                                                            onChange={(event) =>
                                                                updateRow(
                                                                    row.purchase_item_id,
                                                                    {
                                                                        batch_id:
                                                                            event
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                            aria-label={`Batch for ${row.product_name}`}
                                                            className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm outline-none disabled:opacity-50"
                                                        >
                                                            <option value="">
                                                                {row.track_batch
                                                                    ? 'Select batch *'
                                                                    : 'No batch'}
                                                            </option>
                                                            {batchOptions
                                                                .filter(
                                                                    (batch) =>
                                                                        batch.product_id ===
                                                                        row.product_id,
                                                                )
                                                                .map((batch) => (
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
                                                                        · avail{' '}
                                                                        {
                                                                            batch.remaining_qty
                                                                        }
                                                                    </option>
                                                                ))}
                                                        </select>
                                                        <input
                                                            type="hidden"
                                                            name={
                                                                row.selected
                                                                    ? `items[${index}][batch_id]`
                                                                    : undefined
                                                            }
                                                            value={row.batch_id}
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 text-right align-middle font-mono">
                                                        {money(
                                                            row.received_quantity,
                                                        )}
                                                        {row.returned_quantity >
                                                            0 && (
                                                            <span className="block text-xs text-slate-400">
                                                                {
                                                                    row.returned_quantity
                                                                }{' '}
                                                                returned
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <Input
                                                            name={
                                                                row.selected
                                                                    ? `items[${index}][quantity]`
                                                                    : undefined
                                                            }
                                                            type="number"
                                                            min="0"
                                                            step="0.001"
                                                            value={row.quantity}
                                                            disabled={
                                                                !row.selected
                                                            }
                                                            inputMode="decimal"
                                                            placeholder="0"
                                                            aria-label={`Return quantity for ${row.product_name}`}
                                                            onChange={(event) =>
                                                                updateRow(
                                                                    row.purchase_item_id,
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
                                                        <input
                                                            type="hidden"
                                                            name={
                                                                row.selected
                                                                    ? `items[${index}][purchase_item_id]`
                                                                    : undefined
                                                            }
                                                            value={
                                                                row.purchase_item_id
                                                            }
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 text-right align-middle font-mono">
                                                        {money(row.unit_cost)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3">
                                    <p className="text-sm text-slate-500">
                                        {selectedRows.length} line
                                        {selectedRows.length === 1
                                            ? ''
                                            : 's'}{' '}
                                        selected
                                    </p>
                                    <p className="text-sm text-slate-500">
                                        Estimated return{' '}
                                        <span className="font-mono font-bold text-slate-900">
                                            {money(estimateTotal)}
                                        </span>
                                    </p>
                                </div>
                            </div>
                        </FormSection>
                    </div>

                    <div className="mt-4 flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-500">
                            Completed returns post to the supplier ledger
                            immediately.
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
                                {processing ? 'Recording...' : 'Record Return'}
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
