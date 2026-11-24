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
import { StatusDot } from '@/components/ui/list-card';
import type { WarehouseOption } from '@/types/stock';
import type {
    AdjustableProduct,
    AdjustmentBatchOption,
    AdjustmentSearchResult,
} from '@/types/stock-adjustment';
import { reasonTypeLabel } from '@/types/stock-adjustment';

export type AdjustmentRow = {
    key: number;
    product_id: string;
    product_name: string;
    track_batch: boolean;
    batch_id: string;
    batch_options: AdjustmentBatchOption[];
    batches_loading: boolean;
    system_quantity: string;
    unit_id: string;
    unit_label: string;
    unit_cost: string;
    physical_quantity: string;
    reason: string;
};

export type AdjustmentFormInitial = {
    warehouse_id: string;
    reference_type: string;
    adjustment_date: string;
    reference_number: string;
    reason: string;
    notes: string;
    rows: AdjustmentRow[];
};

export type AdjustmentPayload = {
    warehouse_id: number | null;
    reference_type: string;
    adjustment_date: string | null;
    reference_number: string | null;
    reason: string;
    notes: string | null;
    items: {
        product_id: number | null;
        batch_id: number | null;
        unit_id: number | null;
        physical_quantity: string;
        reason: string | null;
    }[];
};

export function blankRow(key: number): AdjustmentRow {
    return {
        key,
        product_id: '',
        product_name: '',
        track_batch: false,
        batch_id: '',
        batch_options: [],
        batches_loading: false,
        system_quantity: '',
        unit_id: '',
        unit_label: '',
        unit_cost: '',
        physical_quantity: '',
        reason: '',
    };
}

function num(value: string): number {
    const parsed = Number(value);
    return value.trim() === '' || Number.isNaN(parsed) ? 0 : parsed;
}

function differenceOf(row: AdjustmentRow): number | null {
    if (row.system_quantity === '' || row.physical_quantity === '') return null;
    return num(row.physical_quantity) - num(row.system_quantity);
}

async function fetchJson(url: string): Promise<never> {
    const response = await fetch(url, {
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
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
    onSelect: (rowKey: number, result: AdjustmentSearchResult) => void;
    onClear: (rowKey: number) => void;
    error?: string;
}) {
    const [query, setQuery] = useState(productName);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState<AdjustmentSearchResult[]>([]);
    const boxRef = useRef<HTMLDivElement>(null);
    const timer = useRef<number | null>(null);

    useEffect(() => {
        setQuery(productName);
    }, [productName]);

    useEffect(() => {
        const onPointerDown = (event: MouseEvent): void => {
            if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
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
            fetchJson(`/inventory/adjustments/products/search?${params.toString()}`)
                .then((json) => {
                    setResults(
                        (json as { data: AdjustmentSearchResult[] }).data ?? [],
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
                                    {result.system_quantity !== null
                                        ? ` · Sys: ${result.system_quantity}`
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

export function StockAdjustmentForm({
    warehouseOptions,
    productOptions,
    reasonTypes,
    initial,
    busy,
    formErrors,
    cancelHref,
    submitLabel,
    onSubmit,
}: {
    warehouseOptions: WarehouseOption[];
    productOptions: AdjustableProduct[];
    reasonTypes: string[];
    initial: AdjustmentFormInitial;
    busy: boolean;
    formErrors: Record<string, string>;
    cancelHref: string;
    submitLabel: string;
    onSubmit: (payload: AdjustmentPayload) => void;
}) {
    const [warehouseId, setWarehouseId] = useState(initial.warehouse_id);
    const [referenceType, setReferenceType] = useState(
        initial.reference_type || 'manual',
    );
    const [adjustmentDate, setAdjustmentDate] = useState(initial.adjustment_date);
    const [referenceNumber, setReferenceNumber] = useState(initial.reference_number);
    const [reason, setReason] = useState(initial.reason);
    const [notes, setNotes] = useState(initial.notes);
    const [rows, setRows] = useState<AdjustmentRow[]>(initial.rows);

    const errorFor = (key: string): string | undefined => formErrors[key];

    const updateRow = (key: number, patch: Partial<AdjustmentRow>) =>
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

    const loadBatches = (key: number, productId: string, warehouse: string): void => {
        if (!productId || !warehouse) return;
        updateRow(key, { batches_loading: true });
        fetchJson(
            `/inventory/adjustments/batches?product_id=${productId}&warehouse_id=${warehouse}`,
        )
            .then((json) => {
                const payload = json as {
                    data: AdjustmentBatchOption[];
                    system_quantity: string;
                };
                setRows((prev) =>
                    prev.map((row) =>
                        row.key === key
                            ? {
                                  ...row,
                                  batch_options: payload.data ?? [],
                                  system_quantity:
                                      row.batch_id === ''
                                          ? String(payload.system_quantity ?? '')
                                          : row.system_quantity,
                                  batches_loading: false,
                              }
                            : row,
                    ),
                );
            })
            .catch(() => updateRow(key, { batches_loading: false }));
    };

    const refreshSystem = (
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
        fetchJson(`/inventory/adjustments/stock?${params.toString()}`)
            .then((json) => {
                const payload = json as { system_quantity: string };
                updateRow(key, {
                    system_quantity: String(payload.system_quantity ?? ''),
                });
            })
            .catch(() => undefined);
    };

    const selectProduct = (key: number, result: AdjustmentSearchResult): void => {
        updateRow(key, {
            product_id: String(result.id),
            product_name: result.name,
            track_batch: result.track_batch,
            batch_id: '',
            batch_options: [],
            system_quantity: result.system_quantity ?? '',
            unit_id: result.unit_id ? String(result.unit_id) : '',
            unit_label: result.unit ?? '',
        });
        loadBatches(key, String(result.id), warehouseId);
        if (!result.track_batch) {
            refreshSystem(key, String(result.id), warehouseId, '');
        }
    };

    const onWarehouseChange = (next: string): void => {
        setWarehouseId(next);
        setRows((prev) =>
            prev.map((row) =>
                row.product_id
                    ? {
                          ...row,
                          batch_id: '',
                          batch_options: [],
                          system_quantity: '',
                      }
                    : row,
            ),
        );
        rows.forEach((row) => {
            if (row.product_id && next) {
                loadBatches(row.key, row.product_id, next);
                if (!row.track_batch)
                    refreshSystem(row.key, row.product_id, next, '');
            }
        });
    };

    const totals = rows.reduce(
        (acc, row) => {
            const diff = differenceOf(row);
            if (diff === null || diff === 0) return acc;
            return {
                increase: acc.increase + (diff > 0 ? diff : 0),
                decrease: acc.decrease + (diff < 0 ? -diff : 0),
                value: acc.value + Math.abs(diff) * num(row.unit_cost),
            };
        },
        { increase: 0, decrease: 0, value: 0 },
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
            reference_type: referenceType,
            adjustment_date: adjustmentDate || null,
            reference_number: referenceNumber || null,
            reason,
            notes: notes || null,
            items: rows.map((row) => ({
                product_id: row.product_id ? Number(row.product_id) : null,
                batch_id: row.batch_id ? Number(row.batch_id) : null,
                unit_id: row.unit_id ? Number(row.unit_id) : null,
                physical_quantity: row.physical_quantity,
                reason: row.reason || null,
            })),
        });
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <Card>
                <CardHeader>
                    <CardTitle>Adjustment Information</CardTitle>
                    <CardDescription>
                        Adjustment number is auto-generated on save
                        (ADJ-YYYY-000001).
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
                        <Label htmlFor="reference-type">Reason type *</Label>
                        <select
                            id="reference-type"
                            value={referenceType}
                            onChange={(event) =>
                                setReferenceType(event.target.value)
                            }
                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            {reasonTypes.map((type) => (
                                <option key={type} value={type}>
                                    {reasonTypeLabel(type)}
                                </option>
                            ))}
                        </select>
                        {errorFor('reference_type') && (
                            <p className="text-xs text-red-600">
                                {errorFor('reference_type')}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="adjustment-date">Adjustment date</Label>
                        <DatePicker
                            id="adjustment-date"
                            name="adjustment_date"
                            value={adjustmentDate}
                            onChange={setAdjustmentDate}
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
                            placeholder="Count sheet / approval no."
                            maxLength={100}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="reason">Reason *</Label>
                        <Input
                            id="reason"
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                            placeholder="e.g. Monthly physical count"
                            maxLength={2000}
                        />
                        {errorFor('reason') && (
                            <p className="text-xs text-red-600">
                                {errorFor('reason')}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="notes">Notes</Label>
                        <Input
                            id="notes"
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            placeholder="Optional details"
                            maxLength={2000}
                        />
                    </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Items</CardTitle>
                    <CardDescription>
                        Enter the counted physical quantity — the difference
                        and type are calculated automatically. Drafts never
                        touch stock.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                    {rows.map((row, index) => {
                        const diff = differenceOf(row);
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
                                                    system_quantity: '',
                                                    unit_id: '',
                                                    unit_label: '',
                                                    unit_cost: '',
                                                    physical_quantity: '',
                                                })
                                            }
                                            error={errorFor(
                                                `items.${index}.product_id`,
                                            )}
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
                                                                    unit_id: null,
                                                                    track_batch:
                                                                        false,
                                                                    has_expiry:
                                                                        false,
                                                                    barcodes:
                                                                        [],
                                                                    system_quantity:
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
                                                const next =
                                                    event.target.value;
                                                const found =
                                                    row.batch_options.find(
                                                        (option) =>
                                                            String(option.id) ===
                                                            next,
                                                    );
                                                updateRow(row.key, {
                                                    batch_id: next,
                                                    system_quantity: found
                                                        ? String(
                                                              found.system_quantity ??
                                                                  '',
                                                          )
                                                        : row.system_quantity,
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
                                                    refreshSystem(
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
                                                        : 'No batch (product total)'
                                                      : 'Select a product first'}
                                            </option>
                                            {row.batch_options.map(
                                                (option) => (
                                                    <option
                                                        key={option.id}
                                                        value={String(
                                                            option.id,
                                                        )}
                                                    >
                                                        {option.batch_no} ·
                                                        Sys{' '}
                                                        {option.system_quantity}
                                                        {option.expiry_date
                                                            ? ` · Exp ${option.expiry_date}`
                                                            : ''}
                                                    </option>
                                                ),
                                            )}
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
                                        <Label>System qty</Label>
                                        <Input
                                            value={
                                                row.system_quantity === ''
                                                    ? '—'
                                                    : `${Number(row.system_quantity).toLocaleString('en-US', { maximumFractionDigits: 3 })}${row.unit_label ? ` ${row.unit_label}` : ''}`
                                            }
                                            readOnly
                                            disabled
                                            className="font-mono"
                                            aria-label={`Row ${index + 1} system quantity`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Physical qty *</Label>
                                        <Input
                                            value={row.physical_quantity}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    physical_quantity:
                                                        event.target.value,
                                                })
                                            }
                                            placeholder="Counted qty"
                                            inputMode="decimal"
                                            aria-label={`Row ${index + 1} physical quantity`}
                                        />
                                        {errorFor(
                                            `items.${index}.physical_quantity`,
                                        ) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.physical_quantity`,
                                                )}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Difference</Label>
                                        <Input
                                            value={
                                                diff === null
                                                    ? '—'
                                                    : `${diff > 0 ? '+' : ''}${diff.toLocaleString('en-US', { maximumFractionDigits: 3 })}`
                                            }
                                            readOnly
                                            disabled
                                            className="font-mono font-semibold"
                                            aria-label={`Row ${index + 1} difference`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Type</Label>
                                        <div className="flex h-10 items-center">
                                            {diff === null || diff === 0 ? (
                                                <span className="text-xs text-slate-400">
                                                    {diff === 0
                                                        ? 'No adjustment required'
                                                        : '—'}
                                                </span>
                                            ) : (
                                                <StatusDot
                                                    dotClassName={
                                                        diff > 0
                                                            ? 'bg-emerald-500'
                                                            : 'bg-red-500'
                                                    }
                                                    textClassName={
                                                        diff > 0
                                                            ? 'text-emerald-700'
                                                            : 'text-red-700'
                                                    }
                                                >
                                                    {diff > 0
                                                        ? 'Increase'
                                                        : 'Decrease'}
                                                </StatusDot>
                                            )}
                                        </div>
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Value</Label>
                                        <Input
                                            value={money(
                                                Math.abs(diff ?? 0) *
                                                    num(row.unit_cost),
                                            )}
                                            readOnly
                                            disabled
                                            className="font-mono"
                                            aria-label={`Row ${index + 1} adjustment value`}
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
                            of {rows.length} row{rows.length === 1 ? '' : 's'}{' '}
                            filled
                        </p>
                    </div>
                    <div className="flex justify-end">
                        <dl className="w-full max-w-xs space-y-1 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">
                                    Increase qty
                                </dt>
                                <dd className="font-mono text-emerald-700">
                                    +
                                    {totals.increase.toLocaleString('en-US', {
                                        maximumFractionDigits: 3,
                                    })}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">
                                    Decrease qty
                                </dt>
                                <dd className="font-mono text-red-700">
                                    −
                                    {totals.decrease.toLocaleString('en-US', {
                                        maximumFractionDigits: 3,
                                    })}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Adjustment value</dt>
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
