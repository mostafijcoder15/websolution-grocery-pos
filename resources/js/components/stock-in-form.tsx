import { Link } from '@inertiajs/react';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import type { StockInProduct, StockInSupplier } from '@/types/stock-in';

export type StockInRow = {
    key: number;
    product_id: string;
    batch_no: string;
    manufacturing_date: string;
    expiry_date: string;
    best_before_date: string;
    quantity: string;
    free_quantity: string;
    unit_cost: string;
    discount_amount: string;
    tax_rate: string;
};

export type StockInFormInitial = {
    warehouse_id: string;
    supplier_id: string;
    source_type: string;
    entry_date: string;
    reference_number: string;
    note: string;
    rows: StockInRow[];
};

export type StockInPayload = {
    warehouse_id: number | null;
    supplier_id: number | null;
    source_type: string;
    entry_date: string | null;
    reference_number: string | null;
    note: string | null;
    items: {
        product_id: number | null;
        batch_no: string;
        manufacturing_date: string | null;
        expiry_date: string | null;
        best_before_date: string | null;
        quantity: string;
        free_quantity: string | null;
        unit_cost: string | null;
        discount_amount: string | null;
        tax_rate: string | null;
    }[];
};

export function blankRow(key: number): StockInRow {
    return {
        key,
        product_id: '',
        batch_no: '',
        manufacturing_date: '',
        expiry_date: '',
        best_before_date: '',
        quantity: '',
        free_quantity: '',
        unit_cost: '',
        discount_amount: '',
        tax_rate: '',
    };
}

function num(value: string): number {
    const parsed = Number(value);
    return value.trim() === '' || Number.isNaN(parsed) ? 0 : parsed;
}

function lineTotal(row: StockInRow): number {
    const gross = num(row.quantity) * num(row.unit_cost);
    const net = gross - num(row.discount_amount);
    return net + (net * num(row.tax_rate)) / 100;
}

export function StockInForm({
    warehouseOptions,
    supplierOptions,
    productOptions,
    initial,
    busy,
    formErrors,
    cancelHref,
    submitLabel,
    onSubmit,
}: {
    warehouseOptions: WarehouseOption[];
    supplierOptions: StockInSupplier[];
    productOptions: StockInProduct[];
    initial: StockInFormInitial;
    busy: boolean;
    formErrors: Record<string, string>;
    cancelHref: string;
    submitLabel: string;
    onSubmit: (payload: StockInPayload) => void;
}) {
    const [warehouseId, setWarehouseId] = useState(initial.warehouse_id);
    const [supplierId, setSupplierId] = useState(initial.supplier_id);
    const [sourceType, setSourceType] = useState(initial.source_type);
    const [entryDate, setEntryDate] = useState(initial.entry_date);
    const [referenceNumber, setReferenceNumber] = useState(
        initial.reference_number,
    );
    const [note, setNote] = useState(initial.note);
    const [rows, setRows] = useState<StockInRow[]>(initial.rows);

    const errorFor = (key: string): string | undefined => formErrors[key];

    const updateRow = (key: number, patch: Partial<StockInRow>) =>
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

    const productOf = (productId: string) =>
        productOptions.find((product) => String(product.id) === productId);

    const totals = rows.reduce(
        (acc, row) => ({
            qty: acc.qty + num(row.quantity) + num(row.free_quantity),
            subtotal: acc.subtotal + num(row.quantity) * num(row.unit_cost),
            discount: acc.discount + num(row.discount_amount),
            tax:
                acc.tax +
                ((num(row.quantity) * num(row.unit_cost) -
                    num(row.discount_amount)) *
                    num(row.tax_rate)) /
                    100,
        }),
        { qty: 0, subtotal: 0, discount: 0, tax: 0 },
    );
    const grandTotal = totals.subtotal - totals.discount + totals.tax;

    const money = (value: number): string =>
        value.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });

    const submit = (event: React.FormEvent): void => {
        event.preventDefault();
        onSubmit({
            warehouse_id: warehouseId ? Number(warehouseId) : null,
            supplier_id: supplierId ? Number(supplierId) : null,
            source_type: sourceType,
            entry_date: entryDate || null,
            reference_number: referenceNumber || null,
            note: note || null,
            items: rows.map((row) => ({
                product_id: row.product_id ? Number(row.product_id) : null,
                batch_no: row.batch_no,
                manufacturing_date: row.manufacturing_date || null,
                expiry_date: row.expiry_date || null,
                best_before_date: row.best_before_date || null,
                quantity: row.quantity,
                free_quantity: row.free_quantity || null,
                unit_cost: row.unit_cost || null,
                discount_amount: row.discount_amount || null,
                tax_rate: row.tax_rate || null,
            })),
        });
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <Card>
                <CardHeader>
                    <CardTitle>Entry Details</CardTitle>
                    <CardDescription>
                        Warehouse, supplier, source and date of receipt.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="grid gap-2">
                        <Label htmlFor="warehouse">Warehouse *</Label>
                        <select
                            id="warehouse"
                            value={warehouseId}
                            onChange={(event) =>
                                setWarehouseId(event.target.value)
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
                        <Label htmlFor="supplier">Supplier</Label>
                        <select
                            id="supplier"
                            value={supplierId}
                            onChange={(event) =>
                                setSupplierId(event.target.value)
                            }
                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">No supplier</option>
                            {supplierOptions.map((supplier) => (
                                <option
                                    key={supplier.id}
                                    value={String(supplier.id)}
                                >
                                    {supplier.name}
                                </option>
                            ))}
                        </select>
                        {errorFor('supplier_id') && (
                            <p className="text-xs text-red-600">
                                {errorFor('supplier_id')}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="source">Source *</Label>
                        <select
                            id="source"
                            value={sourceType}
                            onChange={(event) =>
                                setSourceType(event.target.value)
                            }
                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="opening">Opening stock</option>
                            <option value="gift">Gift / free qty</option>
                            <option value="production">
                                Production output
                            </option>
                            <option value="found">Found goods</option>
                            <option value="other">Other</option>
                        </select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="entry-date">Entry date</Label>
                        <DatePicker
                            id="entry-date"
                            name="entry_date"
                            value={entryDate}
                            onChange={setEntryDate}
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
                            placeholder="Supplier challan / ref"
                            maxLength={100}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="note">Note</Label>
                        <Input
                            id="note"
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="e.g. Opening stock day 1"
                            maxLength={2000}
                        />
                    </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Items</CardTitle>
                    <CardDescription>
                        Each row creates or tops up one batch. Free quantity
                        adds stock without value.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                    {rows.map((row, index) => {
                        const product = productOf(row.product_id);
                        return (
                            <div
                                key={row.key}
                                className="grid gap-3 rounded-xl border border-slate-200 p-3"
                            >
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                    <div className="grid gap-2">
                                        <Label>Product *</Label>
                                        <select
                                            value={row.product_id}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    product_id:
                                                        event.target.value,
                                                })
                                            }
                                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                                            aria-label={`Row ${index + 1} product`}
                                        >
                                            <option value="">
                                                Select product
                                            </option>
                                            {productOptions.map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.name} ({option.code}
                                                    )
                                                </option>
                                            ))}
                                        </select>
                                        {errorFor(
                                            `items.${index}.product_id`,
                                        ) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.product_id`,
                                                )}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Batch no *</Label>
                                        <Input
                                            value={row.batch_no}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    batch_no:
                                                        event.target.value,
                                                })
                                            }
                                            placeholder="B-0001"
                                            maxLength={255}
                                            aria-label={`Row ${index + 1} batch number`}
                                        />
                                        {errorFor(
                                            `items.${index}.batch_no`,
                                        ) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.batch_no`,
                                                )}
                                            </p>
                                        )}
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
                                        {errorFor(
                                            `items.${index}.quantity`,
                                        ) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.quantity`,
                                                )}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Free qty</Label>
                                        <Input
                                            value={row.free_quantity}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    free_quantity:
                                                        event.target.value,
                                                })
                                            }
                                            placeholder="0.000"
                                            inputMode="decimal"
                                            aria-label={`Row ${index + 1} free quantity`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Unit cost</Label>
                                        <Input
                                            value={row.unit_cost}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    unit_cost:
                                                        event.target.value,
                                                })
                                            }
                                            placeholder="0.00"
                                            inputMode="decimal"
                                            aria-label={`Row ${index + 1} unit cost`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Discount</Label>
                                        <Input
                                            value={row.discount_amount}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    discount_amount:
                                                        event.target.value,
                                                })
                                            }
                                            placeholder="0.00"
                                            inputMode="decimal"
                                            aria-label={`Row ${index + 1} discount`}
                                        />
                                        {errorFor(
                                            `items.${index}.discount_amount`,
                                        ) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.discount_amount`,
                                                )}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Tax %</Label>
                                        <Input
                                            value={row.tax_rate}
                                            onChange={(event) =>
                                                updateRow(row.key, {
                                                    tax_rate:
                                                        event.target.value,
                                                })
                                            }
                                            placeholder="0"
                                            inputMode="decimal"
                                            aria-label={`Row ${index + 1} tax rate`}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Line total</Label>
                                        <Input
                                            value={money(lineTotal(row))}
                                            readOnly
                                            disabled
                                            className="font-mono"
                                            aria-label={`Row ${index + 1} line total`}
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-3">
                                    <div className="grid gap-2">
                                        <Label>Manufacturing</Label>
                                        <DatePicker
                                            id={`mfg-${row.key}`}
                                            value={row.manufacturing_date}
                                            onChange={(value) =>
                                                updateRow(row.key, {
                                                    manufacturing_date: value,
                                                })
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>
                                            Expiry
                                            {product?.has_expiry && ' *'}
                                        </Label>
                                        <DatePicker
                                            id={`exp-${row.key}`}
                                            value={row.expiry_date}
                                            min={
                                                row.manufacturing_date === ''
                                                    ? undefined
                                                    : row.manufacturing_date
                                            }
                                            onChange={(value) =>
                                                updateRow(row.key, {
                                                    expiry_date: value,
                                                })
                                            }
                                        />
                                        {errorFor(
                                            `items.${index}.expiry_date`,
                                        ) && (
                                            <p className="text-xs text-red-600">
                                                {errorFor(
                                                    `items.${index}.expiry_date`,
                                                )}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>Best before</Label>
                                        <DatePicker
                                            id={`bb-${row.key}`}
                                            value={row.best_before_date}
                                            onChange={(value) =>
                                                updateRow(row.key, {
                                                    best_before_date: value,
                                                })
                                            }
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
                                <dt className="text-slate-500">Subtotal</dt>
                                <dd className="font-mono">
                                    {money(totals.subtotal)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Discount</dt>
                                <dd className="font-mono">
                                    {money(totals.discount)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Tax</dt>
                                <dd className="font-mono">
                                    {money(totals.tax)}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                                <dt>Grand total</dt>
                                <dd className="font-mono">
                                    {money(grandTotal)}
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
