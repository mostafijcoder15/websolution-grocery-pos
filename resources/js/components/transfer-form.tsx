import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRightLeft,
    Plus,
    Search,
    Trash2,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { DatePicker } from '@/components/date-picker';
import { Input } from '@/components/ui/input';
import type {
    TransferableProduct,
    TransferBatchOption,
    TransferItem,
    TransferSearchResult,
    TransferWarehouse,
} from '@/types/stock-transfer';

export type TransferRow = {
    key: number;
    product_id: string;
    product_name: string;
    track_batch: boolean;
    batch_id: string;
    batch_options: TransferBatchOption[];
    batches_loading: boolean;
    available: string;
    unit_label: string;
    quantity: string;
    note: string;
};

export function emptyRow(key: number): TransferRow {
    return {
        key,
        product_id: '',
        product_name: '',
        track_batch: false,
        batch_id: '',
        batch_options: [],
        batches_loading: false,
        available: '',
        unit_label: '',
        quantity: '',
        note: '',
    };
}

export function rowFromItem(item: TransferItem, key: number): TransferRow {
    return {
        key,
        product_id: String(item.product_id),
        product_name: item.product?.name ?? `#${item.product_id}`,
        track_batch: item.batch_id !== null,
        batch_id: item.batch_id ? String(item.batch_id) : '',
        batch_options:
            item.batch_id && item.batch
                ? [
                      {
                          id: item.batch_id,
                          batch_no: item.batch.batch_no ?? '',
                          expiry_date: item.batch.expiry_date ?? null,
                          remaining_qty: item.quantity,
                          available: String(item.quantity),
                          unit_cost: item.unit_cost,
                      },
                  ]
                : [],
        batches_loading: false,
        available: String(item.quantity),
        unit_label: '',
        quantity: String(item.quantity),
        note: item.note ?? '',
    };
}

function num(value: string): number {
    const parsed = Number(value);
    return value.trim() === '' || Number.isNaN(parsed) ? 0 : parsed;
}

async function fetchJson(url: string): Promise<never> {
    const response = await fetch(url, {
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
        },
    });
    if (!response.ok) throw new Error('lookup failed');
    return (await response.json()) as never;
}

function ProductSearch({
    rowKey,
    index,
    warehouseId,
    value,
    productName,
    onSelect,
    onClear,
    error,
}: {
    rowKey: number;
    index: number;
    warehouseId: string;
    value: string;
    productName: string;
    onSelect: (rowKey: number, result: TransferSearchResult) => void;
    onClear: (rowKey: number) => void;
    error?: string;
}) {
    const [query, setQuery] = useState(productName);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState<TransferSearchResult[]>([]);
    const boxRef = useRef<HTMLDivElement>(null);
    const timer = useRef<number | null>(null);

    useEffect(() => {
        setQuery(productName);
    }, [productName]);

    useEffect(() => {
        const onPointerDown = (event: MouseEvent): void => {
            if (
                boxRef.current &&
                !boxRef.current.contains(event.target as Node)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onPointerDown);
        return () => document.removeEventListener('mousedown', onPointerDown);
    }, []);

    const search = (needle: string): void => {
        setQuery(needle);
        if (timer.current) window.clearTimeout(timer.current);
        if (needle.trim().length < 2) {
            setResults([]);
            setOpen(false);
            return;
        }
        setLoading(true);
        timer.current = window.setTimeout(() => {
            const params = new URLSearchParams({ q: needle.trim() });
            if (warehouseId) params.set('warehouse_id', warehouseId);
            fetchJson(
                `/inventory/transfers/products/search?${params.toString()}`,
            )
                .then((json) => {
                    setResults(
                        (json as { data: TransferSearchResult[] }).data ?? [],
                    );
                    setOpen(true);
                })
                .catch(() => setResults([]))
                .finally(() => setLoading(false));
        }, 300);
    };

    return (
        <div ref={boxRef} className="relative">
            <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                <Input
                    value={query}
                    onChange={(event) => search(event.target.value)}
                    onFocus={() => {
                        if (results.length > 0) setOpen(true);
                    }}
                    placeholder="Search name, SKU or barcode..."
                    className="h-9 pl-9"
                    aria-label={`Product for row ${index + 1}`}
                />
                {value && (
                    <button
                        type="button"
                        onClick={() => {
                            setQuery('');
                            setResults([]);
                            onClear(rowKey);
                        }}
                        className="absolute top-2.5 right-3 text-slate-400 hover:text-slate-600"
                        aria-label={`Clear product for row ${index + 1}`}
                    >
                        <X className="size-4" />
                    </button>
                )}
            </div>
            {open && (
                <div className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg">
                    {loading && (
                        <p className="px-3 py-2 text-sm text-slate-500">
                            Loading products...
                        </p>
                    )}
                    {!loading && results.length === 0 && (
                        <p className="px-3 py-2 text-sm text-slate-500">
                            No products found.
                        </p>
                    )}
                    {results.map((result) => (
                        <button
                            key={result.id}
                            type="button"
                            onClick={() => {
                                onSelect(rowKey, result);
                                setQuery(result.name);
                                setOpen(false);
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-slate-100"
                        >
                            <span className="min-w-0">
                                <span className="block truncate font-medium text-slate-800">
                                    {result.name}
                                </span>
                                <span className="block truncate text-xs text-slate-500">
                                    {result.code}
                                    {result.sku ? ` · ${result.sku}` : ''}
                                    {result.available !== null
                                        ? ` · Avail: ${result.available}`
                                        : ''}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
            {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
        </div>
    );
}

export default function TransferForm({
    mode,
    transferId,
    initialWarehouse,
    initialTransfer,
    warehouseOptions,
    productOptions,
}: {
    mode: 'create' | 'edit';
    transferId?: number;
    initialWarehouse: { from: string; to: string };
    initialTransfer: {
        transfer_date: string;
        expected_receive_date: string;
        note: string;
        rows: TransferRow[];
    };
    warehouseOptions: TransferWarehouse[];
    productOptions: TransferableProduct[];
}) {
    const [fromWarehouseId, setFromWarehouseId] = useState(
        initialWarehouse.from,
    );
    const [toWarehouseId, setToWarehouseId] = useState(initialWarehouse.to);
    const [transferDate, setTransferDate] = useState(
        initialTransfer.transfer_date,
    );
    const [expectedDate, setExpectedDate] = useState(
        initialTransfer.expected_receive_date,
    );
    const [note, setNote] = useState(initialTransfer.note);
    const [rows, setRows] = useState<TransferRow[]>(initialTransfer.rows);
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const errorFor = (key: string): string | undefined => formErrors[key];

    const updateRow = (key: number, patch: Partial<TransferRow>) =>
        setRows((prev) =>
            prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
        );

    const addRow = () =>
        setRows((prev) => [
            ...prev,
            emptyRow(Math.max(...prev.map((row) => row.key)) + 1),
        ]);

    const removeRow = (key: number) =>
        setRows((prev) => prev.filter((row) => row.key !== key));

    const loadBatches = (
        key: number,
        productId: string,
        warehouse: string,
    ): void => {
        if (!productId || !warehouse) return;
        updateRow(key, { batches_loading: true });
        fetchJson(
            `/inventory/transfers/batches?product_id=${productId}&warehouse_id=${warehouse}`,
        )
            .then((json) => {
                const payload = json as {
                    data: TransferBatchOption[];
                    available: string;
                };
                setRows((prev) =>
                    prev.map((row) =>
                        row.key === key
                            ? {
                                  ...row,
                                  batch_options: payload.data ?? [],
                                  available:
                                      row.batch_id === ''
                                          ? String(payload.available ?? '')
                                          : row.available,
                                  batches_loading: false,
                              }
                            : row,
                    ),
                );
            })
            .catch(() => updateRow(key, { batches_loading: false }));
    };

    const refreshStock = (
        key: number,
        productId: string,
        warehouse: string,
        batchId: string,
    ): void => {
        if (!productId || !warehouse) return;
        const params = new URLSearchParams({
            product_id: productId,
            warehouse_id: warehouse,
        });
        if (batchId) params.set('batch_id', batchId);
        fetchJson(`/inventory/transfers/stock?${params.toString()}`)
            .then((json) => {
                const payload = json as { available: string };
                updateRow(key, {
                    available: String(payload.available ?? ''),
                });
            })
            .catch(() => undefined);
    };

    const selectProduct = (key: number, result: TransferSearchResult): void => {
        updateRow(key, {
            product_id: String(result.id),
            product_name: result.name,
            track_batch: result.track_batch,
            batch_id: '',
            batch_options: [],
            available: result.available ?? '',
            unit_label: result.unit ?? '',
        });
        loadBatches(key, String(result.id), fromWarehouseId);
        if (!result.track_batch) {
            refreshStock(key, String(result.id), fromWarehouseId, '');
        }
    };

    const clearProduct = (key: number): void =>
        updateRow(key, {
            product_id: '',
            product_name: '',
            track_batch: false,
            batch_id: '',
            batch_options: [],
            available: '',
            unit_label: '',
            quantity: '',
        });

    const onFromWarehouseChange = (next: string): void => {
        setFromWarehouseId(next);
        setRows((prev) =>
            prev.map((row) =>
                row.product_id
                    ? { ...row, batch_id: '', batch_options: [], available: '' }
                    : row,
            ),
        );
        rows.forEach((row) => {
            if (row.product_id && next) {
                loadBatches(row.key, row.product_id, next);
                if (!row.track_batch)
                    refreshStock(row.key, row.product_id, next, '');
            }
        });
    };

    const totalQuantity = rows
        .reduce(
            (total, row) =>
                row.quantity.trim() === '' || Number.isNaN(Number(row.quantity))
                    ? total
                    : total + Number(row.quantity),
            0,
        )
        .toLocaleString('en-US', { maximumFractionDigits: 3 });

    const submit = () => {
        const payload = {
            from_warehouse_id:
                fromWarehouseId === '' ? null : Number(fromWarehouseId),
            to_warehouse_id:
                toWarehouseId === '' ? null : Number(toWarehouseId),
            transfer_date: transferDate,
            expected_receive_date: expectedDate === '' ? null : expectedDate,
            note: note === '' ? null : note,
            items: rows.map((row) => ({
                product_id:
                    row.product_id === '' ? null : Number(row.product_id),
                batch_id: row.batch_id === '' ? null : Number(row.batch_id),
                quantity: row.quantity,
                note: row.note === '' ? null : row.note,
            })),
        };
        setBusy(true);
        const options = {
            preserveScroll: true,
            onSuccess: () => setFormErrors({}),
            onError: (validationErrors: Record<string, string>) => {
                const mapped: Record<string, string> = {};
                for (const [key, value] of Object.entries(validationErrors)) {
                    mapped[key] = Array.isArray(value)
                        ? String(value[0])
                        : String(value);
                }
                setFormErrors(mapped);
                toast.error(
                    (Object.values(validationErrors)[0] as
                        | string
                        | undefined) ?? 'Transfer could not be saved.',
                );
            },
            onFinish: () => setBusy(false),
        };
        if (mode === 'create') {
            router.post('/inventory/transfers', payload, options);
        } else {
            router.patch(
                `/inventory/transfers/${transferId}`,
                payload,
                options,
            );
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <Card>
                <CardHeader>
                    <CardTitle>Transfer Details</CardTitle>
                    <CardDescription>
                        Transfer number is auto-generated on save
                        (TRF-YYYY-000001). Source, destination, schedule and
                        reference.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-3">
                    <div>
                        <label
                            htmlFor="from-warehouse"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            From Warehouse *
                        </label>
                        <select
                            id="from-warehouse"
                            value={fromWarehouseId}
                            onChange={(event) =>
                                onFromWarehouseChange(event.target.value)
                            }
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">Select source...</option>
                            {warehouseOptions
                                .filter(
                                    (warehouse) =>
                                        toWarehouseId === '' ||
                                        String(warehouse.id) !== toWarehouseId,
                                )
                                .map((warehouse) => (
                                    <option
                                        key={warehouse.id}
                                        value={warehouse.id}
                                    >
                                        {warehouse.name}
                                    </option>
                                ))}
                        </select>
                        {errorFor('from_warehouse_id') && (
                            <p className="mt-1 text-xs text-red-600">
                                {errorFor('from_warehouse_id')}
                            </p>
                        )}
                    </div>
                    <div>
                        <label
                            htmlFor="to-warehouse"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            To Warehouse *
                        </label>
                        <select
                            id="to-warehouse"
                            value={toWarehouseId}
                            onChange={(event) =>
                                setToWarehouseId(event.target.value)
                            }
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">Select destination...</option>
                            {warehouseOptions
                                .filter(
                                    (warehouse) =>
                                        fromWarehouseId === '' ||
                                        String(warehouse.id) !==
                                            fromWarehouseId,
                                )
                                .map((warehouse) => (
                                    <option
                                        key={warehouse.id}
                                        value={warehouse.id}
                                    >
                                        {warehouse.name}
                                    </option>
                                ))}
                        </select>
                        {errorFor('to_warehouse_id') && (
                            <p className="mt-1 text-xs text-red-600">
                                {errorFor('to_warehouse_id')}
                            </p>
                        )}
                    </div>
                    <div>
                        <label
                            htmlFor="transfer-date"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Transfer Date *
                        </label>
                        <DatePicker
                            id="transfer-date"
                            name="transfer_date"
                            value={transferDate}
                            onChange={setTransferDate}
                            ariaInvalid={!!errorFor('transfer_date')}
                        />
                        {errorFor('transfer_date') && (
                            <p className="mt-1 text-xs text-red-600">
                                {errorFor('transfer_date')}
                            </p>
                        )}
                    </div>
                    <div>
                        <label
                            htmlFor="expected-date"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Expected Receive Date
                        </label>
                        <DatePicker
                            id="expected-date"
                            name="expected_receive_date"
                            value={expectedDate}
                            min={transferDate === '' ? undefined : transferDate}
                            onChange={setExpectedDate}
                            ariaInvalid={!!errorFor('expected_receive_date')}
                        />
                        {errorFor('expected_receive_date') && (
                            <p className="mt-1 text-xs text-red-600">
                                {errorFor('expected_receive_date')}
                            </p>
                        )}
                    </div>
                    <div className="sm:col-span-2">
                        <label
                            htmlFor="transfer-note"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Note
                        </label>
                        <Input
                            id="transfer-note"
                            value={note}
                            maxLength={2000}
                            placeholder="Optional note"
                            onChange={(event) => setNote(event.target.value)}
                            className="h-9"
                        />
                    </div>
                </CardContent>
            </Card>

            <Card className="overflow-hidden p-0">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white uppercase">
                                <th className="w-10 px-3 py-2.5 font-semibold">
                                    #
                                </th>
                                <th className="min-w-52 px-3 py-2.5 font-semibold">
                                    Product
                                </th>
                                <th className="min-w-40 px-3 py-2.5 font-semibold">
                                    Batch
                                </th>
                                <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                    Avail
                                </th>
                                <th className="w-32 px-3 py-2.5 text-right font-semibold">
                                    Qty
                                </th>
                                <th className="min-w-36 px-3 py-2.5 font-semibold">
                                    Note
                                </th>
                                <th className="w-12 px-3 py-2.5">
                                    <span className="sr-only">Remove</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, index) => {
                                const over =
                                    row.available !== '' &&
                                    row.quantity !== '' &&
                                    Number(row.quantity) >
                                        Number(row.available);
                                const quantityError =
                                    formErrors[`items.${index}.quantity`];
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
                                        <td className="px-3 py-2 align-top">
                                            <ProductSearch
                                                rowKey={row.key}
                                                index={index}
                                                warehouseId={fromWarehouseId}
                                                value={row.product_id}
                                                productName={row.product_name}
                                                onSelect={selectProduct}
                                                onClear={clearProduct}
                                                error={
                                                    formErrors[
                                                        `items.${index}.product_id`
                                                    ]
                                                }
                                            />
                                            {!row.product_id &&
                                                productOptions.length > 0 && (
                                                    <select
                                                        value=""
                                                        onChange={(event) => {
                                                            const found =
                                                                productOptions.find(
                                                                    (option) =>
                                                                        String(
                                                                            option.id,
                                                                        ) ===
                                                                        event
                                                                            .target
                                                                            .value,
                                                                );
                                                            if (found) {
                                                                selectProduct(
                                                                    row.key,
                                                                    {
                                                                        id: found.id,
                                                                        name: found.name,
                                                                        code: found.code,
                                                                        sku: null,
                                                                        unit: null,
                                                                        unit_id:
                                                                            null,
                                                                        track_batch: false,
                                                                        has_expiry: false,
                                                                        barcodes:
                                                                            [],
                                                                        available:
                                                                            null,
                                                                    },
                                                                );
                                                            }
                                                        }}
                                                        className="border-input mt-1 h-8 w-full rounded-md border bg-white px-2 text-xs text-slate-500 outline-none"
                                                        aria-label={`Quick pick product for row ${index + 1}`}
                                                    >
                                                        <option value="">
                                                            ...or quick-pick
                                                        </option>
                                                        {productOptions
                                                            .slice(0, 100)
                                                            .map((option) => (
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
                                                            ))}
                                                    </select>
                                                )}
                                        </td>
                                        <td className="px-3 py-2 align-top">
                                            <select
                                                id={`item-batch-${row.key}`}
                                                value={row.batch_id}
                                                onChange={(event) => {
                                                    const next =
                                                        event.target.value;
                                                    const found =
                                                        row.batch_options.find(
                                                            (option) =>
                                                                String(
                                                                    option.id,
                                                                ) === next,
                                                        );
                                                    updateRow(row.key, {
                                                        batch_id: next,
                                                        available: found
                                                            ? String(
                                                                  found.available ??
                                                                      '',
                                                              )
                                                            : row.available,
                                                    });
                                                    if (
                                                        row.product_id &&
                                                        fromWarehouseId
                                                    ) {
                                                        refreshStock(
                                                            row.key,
                                                            row.product_id,
                                                            fromWarehouseId,
                                                            next,
                                                        );
                                                    }
                                                }}
                                                disabled={
                                                    !row.product_id ||
                                                    row.batches_loading
                                                }
                                                aria-label={`Batch for row ${index + 1}`}
                                                className="focus-visible:ring-ring h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm shadow-xs outline-none focus-visible:ring-2 disabled:opacity-50"
                                            >
                                                <option value="">
                                                    {row.batches_loading
                                                        ? 'Loading batches...'
                                                        : row.product_id
                                                          ? row.batch_options
                                                                .length > 0
                                                              ? 'Select batch'
                                                              : 'No batch (product total)'
                                                          : 'Select a product first'}
                                                </option>
                                                {row.batch_options.map(
                                                    (batch) => (
                                                        <option
                                                            key={batch.id}
                                                            value={batch.id}
                                                        >
                                                            {batch.batch_no} ·
                                                            avail{' '}
                                                            {batch.available}
                                                            {batch.expiry_date
                                                                ? ` · Exp ${batch.expiry_date}`
                                                                : ''}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                            {formErrors[
                                                `items.${index}.batch_id`
                                            ] && (
                                                <p className="mt-1 text-xs text-red-600">
                                                    {
                                                        formErrors[
                                                            `items.${index}.batch_id`
                                                        ]
                                                    }
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-3 py-2 align-top">
                                            <span className="mt-2 block text-right font-mono text-xs text-slate-600">
                                                {row.available === ''
                                                    ? '—'
                                                    : `${Number(row.available).toLocaleString('en-US', { maximumFractionDigits: 3 })}${row.unit_label ? ` ${row.unit_label}` : ''}`}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2 align-top">
                                            <Input
                                                id={`item-qty-${row.key}`}
                                                type="number"
                                                min="0"
                                                step="0.001"
                                                value={row.quantity}
                                                inputMode="decimal"
                                                placeholder="0"
                                                aria-label={`Quantity for row ${index + 1}`}
                                                onChange={(event) =>
                                                    updateRow(row.key, {
                                                        quantity:
                                                            event.target.value,
                                                    })
                                                }
                                                className="h-9 text-right font-mono"
                                            />
                                            {(quantityError || over) && (
                                                <p className="mt-1 text-right text-xs text-red-600">
                                                    {quantityError ??
                                                        `Only ${row.available} available at source.`}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-3 py-2 align-top">
                                            <Input
                                                id={`item-note-${row.key}`}
                                                value={row.note}
                                                maxLength={500}
                                                placeholder="Optional"
                                                aria-label={`Note for row ${index + 1}`}
                                                onChange={(event) =>
                                                    updateRow(row.key, {
                                                        note: event.target
                                                            .value,
                                                    })
                                                }
                                                className="h-9"
                                            />
                                        </td>
                                        <td className="px-3 py-2 text-center align-middle">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                disabled={rows.length === 1}
                                                onClick={() =>
                                                    removeRow(row.key)
                                                }
                                                aria-label={`Remove row ${index + 1}`}
                                                className="size-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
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
                        {rows.filter((row) => row.product_id !== '').length} of{' '}
                        {rows.length} row{rows.length === 1 ? '' : 's'} filled
                        <span className="mx-2 text-slate-300">|</span>
                        Total qty{' '}
                        <span className="font-mono font-bold text-slate-900">
                            {totalQuantity}
                        </span>
                    </p>
                </div>
                {errorFor('items') && (
                    <p className="border-t border-slate-200 px-4 py-2 text-xs text-red-600">
                        {errorFor('items')}
                    </p>
                )}
            </Card>

            <div className="flex justify-end gap-2">
                <Button variant="outline" asChild>
                    <Link
                        href={
                            mode === 'create'
                                ? '/inventory/transfers'
                                : `/inventory/transfers/${transferId}`
                        }
                    >
                        Cancel
                    </Link>
                </Button>
                <Button
                    disabled={
                        busy || fromWarehouseId === '' || toWarehouseId === ''
                    }
                    onClick={submit}
                >
                    {busy
                        ? 'Saving...'
                        : mode === 'create'
                          ? 'Create Request'
                          : 'Save Changes'}
                </Button>
            </div>
        </div>
    );
}

export function TransferFormHeader({
    backHref,
    backLabel,
    title,
    subtitle,
}: {
    backHref: string;
    backLabel: string;
    title: string;
    subtitle: string;
}) {
    return (
        <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
                <div className="flex size-11 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                    <ArrowRightLeft className="size-5" />
                </div>
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory · Transfers
                    </p>
                    <h1 className="text-xl font-bold text-slate-900">
                        {title}
                    </h1>
                    <p className="text-sm text-slate-500">{subtitle}</p>
                </div>
            </div>
            <Button variant="outline" size="sm" className="h-9" asChild>
                <Link href={backHref}>
                    <ArrowLeft className="size-4" /> {backLabel}
                </Link>
            </Button>
        </header>
    );
}
