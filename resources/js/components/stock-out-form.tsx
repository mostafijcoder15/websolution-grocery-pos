import { Link } from '@inertiajs/react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { WarehouseOption } from '@/types/stock';
import type {
    StockOutBatchOption,
    StockOutSearchResult,
} from '@/types/stock-out';
import { reasonLabel } from '@/types/stock-out';

export type StockOutRow = {
    key: number;
    product_id: string;
    product_name: string;
    track_batch: boolean;
    batch_id: string;
    batch_options: StockOutBatchOption[];
    batches_loading: boolean;
    available: string;
    unit_id: string;
    unit_label: string;
    unit_cost: string;
    quantity: string;
    notes: string;
};

export type StockOutFormInitial = {
    warehouse_id: string;
    reason_type: string;
    stock_out_date: string;
    reference_number: string;
    notes: string;
    rows: StockOutRow[];
};

export type StockOutPayload = {
    warehouse_id: number | null;
    reason_type: string;
    stock_out_date: string | null;
    reference_number: string | null;
    notes: string | null;
    items: {
        product_id: number | null;
        batch_id: number | null;
        unit_id: number | null;
        quantity: string;
        notes: string | null;
    }[];
};

export function blankRow(key: number): StockOutRow {
    return {
        key,
        product_id: '',
        product_name: '',
        track_batch: false,
        batch_id: '',
        batch_options: [],
        batches_loading: false,
        available: '',
        unit_id: '',
        unit_label: '',
        unit_cost: '',
        quantity: '',
        notes: '',
    };
}

function num(value: string): number {
    const parsed = Number(value);
    return value.trim() === '' || Number.isNaN(parsed) ? 0 : parsed;
}

function exceedsAvailable(row: StockOutRow): boolean {
    if (row.available === '') return false;
    return num(row.quantity) > num(row.available);
}

async function fetchJson(
    url: string,
): Promise<
    | { data: StockOutSearchResult[] }
    | { data: StockOutBatchOption[]; available: string }
    | { available: string; unit_cost: string }
> {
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
    onSelect: (rowKey: number, result: StockOutSearchResult) => void;
    onClear: (rowKey: number) => void;
    error?: string;
}) {
    const [query, setQuery] = useState(productName);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState<StockOutSearchResult[]>([]);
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
                `/inventory/stock-out/products/search?${params.toString()}`,
            )
                .then((json) => {
                    setResults(
                        (json as { data: StockOutSearchResult[] }).data ?? [],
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
                    className="h-10 pl-9"
                    aria-label={`Row ${index + 1} product search`}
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
                        aria-label={`Row ${index + 1} clear product`}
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
            {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
    );
}

export function StockOutForm({
    warehouseOptions,
    productOptions,
    reasons,
    initial,
    busy,
    formErrors,
    cancelHref,
    submitLabel,
    onSubmit,
}: {
    warehouseOptions: WarehouseOption[];
    productOptions: { id: number; name: string; code: string }[];
    reasons: string[];
    initial: StockOutFormInitial;
    busy: boolean;
    formErrors: Record<string, string>;
    cancelHref: string;
    submitLabel: string;
    onSubmit: (payload: StockOutPayload) => void;
}) {
    const [warehouseId, setWarehouseId] = useState(initial.warehouse_id);
    const [reasonType, setReasonType] = useState(
        initial.reason_type || 'damage',
    );
    const [stockOutDate, setStockOutDate] = useState(initial.stock_out_date);
    const [referenceNumber, setReferenceNumber] = useState(
        initial.reference_number,
    );
    const [notes, setNotes] = useState(initial.notes);
    const [rows, setRows] = useState<StockOutRow[]>(initial.rows);

    const errorFor = (key: string): string | undefined => formErrors[key];

    const updateRow = (key: number, patch: Partial<StockOutRow>) =>
        setRows((prev) =>
            prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
        );

    const addRow = () =>
        setRows((prev) => [
            ...prev,
            blankRow(Math.max(...prev.map((row) => row.key)) + 1),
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
            `/inventory/stock-out/batches?product_id=${productId}&warehouse_id=${warehouse}`,
        )
            .then((json) => {
                const payload = json as {
                    data: StockOutBatchOption[];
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
        fetchJson(`/inventory/stock-out/stock?${params.toString()}`)
            .then((json) => {
                const payload = json as {
                    available: string;
                    unit_cost: string;
                };
                updateRow(key, {
                    available: String(payload.available ?? ''),
                    unit_cost: String(payload.unit_cost ?? ''),
                });
            })
            .catch(() => undefined);
    };

    const selectProduct = (key: number, result: StockOutSearchResult): void => {
        updateRow(key, {
            product_id: String(result.id),
            product_name: result.name,
            track_batch: result.track_batch,
            batch_id: '',
            batch_options: [],
            available: result.available ?? '',
            unit_id: result.unit_id ? String(result.unit_id) : '',
            unit_label: result.unit ?? '',
        });
        loadBatches(key, String(result.id), warehouseId);
        if (!result.track_batch) {
            refreshStock(key, String(result.id), warehouseId, '');
        }
    };

    const onWarehouseChange = (next: string): void => {
        setWarehouseId(next);
        // Re-resolve batches + availability for rows that already have a product.
        setRows((prev) =>
            prev.map((row) =>
                row.product_id
                    ? {
                          ...row,
                          batch_id: '',
                          batch_options: [],
                          available: '',
                          unit_cost: '',
                      }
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

    const totals = rows.reduce(
        (acc, row) => ({
            qty: acc.qty + num(row.quantity),
            value: acc.value + num(row.quantity) * num(row.unit_cost),
        }),
        { qty: 0, value: 0 },
    );

    const money = (value: number): string =>
        value.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });

    const submit = (event: React.FormEvent): void => {
        event.preventDefault();
        onSubmit({
            warehouse_id: warehouseId ? Number(warehouseId) : null,
            reason_type: reasonType,
            stock_out_date: stockOutDate || null,
            reference_number: referenceNumber || null,
            notes: notes || null,
            items: rows.map((row) => ({
                product_id: row.product_id ? Number(row.product_id) : null,
                batch_id: row.batch_id ? Number(row.batch_id) : null,
                unit_id: row.unit_id ? Number(row.unit_id) : null,
                quantity: row.quantity,
                notes: null,
            })),
        });
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <Card>
                <CardHeader>
                    <CardTitle>Stock Out Information</CardTitle>
                    <CardDescription>
                        Stock out number is auto-generated on save
                        (STO-YYYY-000001).
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="grid gap-2">
                        <Label htmlFor="warehouse">Warehouse *</Label>
                        <select
                            id="warehouse"
                            value={warehouseId}
                            onChange={(event) =>
                                onWarehouseChange(event.target.value)
                            }
                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">Select warehouse</option>
                            {warehouseOptions.map((warehouse) => (
                                <option
                                    key={warehouse.id}
                                    value={String(warehouse.id)}
                                >
                                    {warehouse.name}
                                </option>
                            ))}
                        </select>
                        {errorFor('warehouse_id') && (
                            <p className="text-xs text-red-600">
                                {errorFor('warehouse_id')}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="reason">Reason *</Label>
                        <select
                            id="reason"
                            value={reasonType}
                            onChange={(event) =>
                                setReasonType(event.target.value)
                            }
                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            {reasons.map((reason) => (
                                <option key={reason} value={reason}>
                                    {reasonLabel(reason)}
                                </option>
                            ))}
                        </select>
                        {errorFor('reason_type') && (
                            <p className="text-xs text-red-600">
                                {errorFor('reason_type')}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="stock-out-date">Stock out date</Label>
                        <DatePicker
                            id="stock-out-date"
                            name="stock_out_date"
                            value={stockOutDate}
                            onChange={setStockOutDate}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="reference">Reference no.</Label>
                        <Input
                            id="reference"
                            value={referenceNumber}
                            onChange={(event) =>
                                setReferenceNumber(event.target.value)
                            }
                            placeholder="Internal ref / approval no."
                            maxLength={100}
                        />
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="notes">Notes</Label>
                        <Input
                            id="notes"
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            placeholder="e.g. Damaged during handling"
                            maxLength={2000}
                        />
                    </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Items</CardTitle>
                    <CardDescription>
                        Drafts never touch stock. Quantities are validated
                        against live warehouse availability and re-checked on
                        confirm.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                    {rows.map((row, index) => {
                        const over = exceedsAvailable(row);
                        const batchRequired =
                            row.track_batch && row.product_id !== '';
                        return (
                            <div
                                key={row.key}
                                className="grid gap-3 rounded-xl border border-slate-200 p-3"
                            >
                                <div className="grid gap-3 lg:grid-cols-3">
                                    <div className="grid gap-2 lg:col-span-2">
                                        <Label>Product *</Label>
                                        <ProductSearch
                                            rowKey={row.key}
                                            index={index}
                                            warehouseId={warehouseId}
                                            value={row.product_id}
                                            productName={row.product_name}
                                            onSelect={selectProduct}
                                            onClear={(key) =>
                                                updateRow(key, {
                                                    product_id: '',
                                                    product_name: '',
                                                    track_batch: false,
                                                    batch_id: '',
                                                    batch_options: [],
                                                    available: '',
                                                    unit_id: '',
                                                    unit_label: '',
                                                    unit_cost: '',
                                                    quantity: '',
                                                })
                                            }
                                            error={errorFor(
                                                `items.${index}.product_id`,
                                            )}
                                        />
                                        {/* Fallback for preloaded options (edit page without typing). */}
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
                                                                    event.target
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
                                                    className="border-input h-9 w-full rounded-md border bg-white px-3 text-xs text-slate-500 outline-none"
                                                    aria-label={`Row ${index + 1} quick pick product`}
                                                >
                                                    <option value="">
                                                        ...or quick-pick a
                                                        product
                                                    </option>
                                                    {productOptions
                                                        .slice(0, 100)
                                                        .map((option) => (
                                                            <option
                                                                key={option.id}
                                                                value={String(
                                                                    option.id,
                                                                )}
                                                            >
                                                                {option.name} (
                                                                {option.code})
                                                            </option>
                                                        ))}
                                                </select>
                                            )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>
                                            Batch {batchRequired ? '*' : ''}
                                            <span className="ml-1 font-normal text-slate-400">
                                                (FEFO)
                                            </span>
                                        </Label>
                                        <select
                                            value={row.batch_id}
                                            onChange={(event) => {
                                                const next = event.target.value;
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
                                                    unit_cost:
                                                        found?.unit_cost !==
                                                            null &&
                                                        found?.unit_cost !==
                                                            undefined &&
                                                        String(
                                                            found.unit_cost,
                                                        ) !== ''
                                                            ? String(
                                                                  found.unit_cost,
                                                              )
                                                            : row.unit_cost,
                                                });
                                                if (
                                                    row.product_id &&
                                                    warehouseId
                                                ) {
                                                    refreshStock(
                                                        row.key,
                                                        row.product_id,
                                                        warehouseId,
                                                        next,
                                                    );
                                                }
                                            }}
                                            disabled={
                                                !row.product_id ||
                                                row.batches_loading
                                            }
                                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none disabled:opacity-50"
                                            aria-label={`Row ${index + 1} batch`}
                                        >
                                            <option value="">
                                                {row.batches_loading
                                                    ? 'Loading batches...'
                                                    : row.product_id
                                                      ? row.batch_options
                                                            .length > 0
                                                          ? 'Select batch'
                                                          : 'No batches available'
                                                      : 'Select a product first'}
                                            </option>
                                            {row.batch_options.map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.batch_no} · Avail{' '}
                                                    {option.available}
                                                    {option.expiry_date
                                                        ? ` · Exp ${option.expiry_date}`
                                                        : ''}
                                                </option>
                                            ))}
                                        </select>
                                        {errorFor(
                                            `items.${index}.batch_id`,
                                        ) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.batch_id`,
                                                )}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                    <div className="grid gap-2">
                                        <Label>Available</Label>
                                        <Input
                                            value={
                                                row.available === ''
                                                    ? '—'
                                                    : `${Number(row.available).toLocaleString('en-US', { maximumFractionDigits: 3 })}${row.unit_label ? ` ${row.unit_label}` : ''}`
                                            }
                                            readOnly
                                            disabled
                                            className="font-mono"
                                            aria-label={`Row ${index + 1} available stock`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Quantity *</Label>
                                        <Input
                                            value={row.quantity}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    quantity:
                                                        event.target.value,
                                                })
                                            }
                                            placeholder="0.000"
                                            inputMode="decimal"
                                            aria-label={`Row ${index + 1} quantity`}
                                        />
                                        {(errorFor(`items.${index}.quantity`) ||
                                            over) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.quantity`,
                                                ) ??
                                                    `Insufficient stock. Available: ${row.available}, Requested: ${row.quantity || '0'}`}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Unit cost</Label>
                                        <Input
                                            value={row.unit_cost}
                                            readOnly
                                            disabled
                                            className="font-mono"
                                            placeholder="auto"
                                            aria-label={`Row ${index + 1} unit cost`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Line total</Label>
                                        <Input
                                            value={money(
                                                num(row.quantity) *
                                                    num(row.unit_cost),
                                            )}
                                            readOnly
                                            disabled
                                            className="font-mono"
                                            aria-label={`Row ${index + 1} line total`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Remaining</Label>
                                        <Input
                                            value={
                                                row.available === '' ||
                                                row.quantity === ''
                                                    ? '—'
                                                    : (
                                                          num(row.available) -
                                                          num(row.quantity)
                                                      ).toLocaleString(
                                                          'en-US',
                                                          {
                                                              maximumFractionDigits: 3,
                                                          },
                                                      )
                                            }
                                            readOnly
                                            disabled
                                            className="font-mono"
                                            aria-label={`Row ${index + 1} remaining stock`}
                                        />
                                    </div>
                                </div>
                                {rows.length > 1 && (
                                    <div className="flex justify-end">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => removeRow(row.key)}
                                        >
                                            <Trash2 className="size-4" /> Remove
                                            row
                                        </Button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3">
                        <Button
                            type="button"
                            onClick={addRow}
                            className="h-9 bg-[#1b5bb5] text-white shadow-xs hover:bg-[#164e96]"
                        >
                            <Plus className="size-4" /> Add Item
                        </Button>
                        <p className="text-sm text-slate-500">
                            {rows.filter((row) => row.product_id !== '').length}{' '}
                            of {rows.length} row
                            {rows.length === 1 ? '' : 's'} filled
                            <span className="mx-2 text-slate-300">|</span>
                            Total qty{' '}
                            <span className="font-mono font-bold text-slate-900">
                                {totals.qty.toLocaleString('en-US', {
                                    maximumFractionDigits: 3,
                                })}
                            </span>
                        </p>
                    </div>
                    <div className="flex justify-end">
                        <dl className="w-full max-w-xs space-y-1 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Total items</dt>
                                <dd className="font-mono">
                                    {
                                        rows.filter(
                                            (row) => row.product_id !== '',
                                        ).length
                                    }
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">
                                    Total quantity
                                </dt>
                                <dd className="font-mono">
                                    {totals.qty.toLocaleString('en-US', {
                                        maximumFractionDigits: 3,
                                    })}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Total value</dt>
                                <dd className="font-mono">
                                    {money(totals.value)}
                                </dd>
                            </div>
                        </dl>
                    </div>
                </CardContent>
            </Card>
            <div className="flex justify-end gap-2">
                <Button variant="outline" asChild>
                    <Link href={cancelHref}>Cancel</Link>
                </Button>
                <Button type="submit" disabled={busy}>
                    {busy ? 'Saving...' : submitLabel}
                </Button>
            </div>
        </form>
    );
}
