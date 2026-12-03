import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import type { PosBatchOption, PosCartItem } from '@/types/pos';
import { money, qty } from '@/types/pos';

export function lineGross(item: PosCartItem): number {
    const q = Number(item.quantity) || 0;
    const p = Number(item.unit_price) || 0;
    const gross = q * p;
    let disc = 0;
    if (item.discount_type === 'percent')
        disc = gross * ((Number(item.discount_value) || 0) / 100);
    else if (item.discount_type === 'fixed')
        disc = Number(item.discount_value) || 0;
    return Math.max(0, gross - disc);
}

function BatchCell({
    item,
    onBatch,
    loadBatches,
}: {
    item: PosCartItem;
    onBatch: (batchId: number | null, batchNo: string | null) => void;
    loadBatches: (productId: number) => Promise<PosBatchOption[]>;
}) {
    const [batches, setBatches] = useState<PosBatchOption[] | null>(null);
    const [loading, setLoading] = useState(false);

    if (!item.track_batch) {
        return (
            <span className="text-xs text-slate-500">
                {item.batch_no ?? '—'}
            </span>
        );
    }

    const ensure = async () => {
        if (batches !== null || loading) return;
        setLoading(true);
        try {
            setBatches(await loadBatches(item.product_id));
        } catch {
            setBatches([]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <select
            value={item.batch_id ?? ''}
            onFocus={ensure}
            onChange={(e) => {
                const id = e.target.value ? Number(e.target.value) : null;
                onBatch(
                    id,
                    batches?.find((b) => b.id === id)?.batch_no ?? null,
                );
            }}
            className="h-8 w-full min-w-28 rounded-md border border-amber-200 bg-amber-50 px-1 text-xs"
            aria-label={`Batch for ${item.product_name}`}
        >
            <option value="">Auto (FEFO)</option>
            {(batches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                    {b.batch_no}
                    {b.expiry_date ? ` · ${b.expiry_date}` : ''}
                </option>
            ))}
            {loading && <option value="">Loading…</option>}
        </select>
    );
}

export default function PosCart({
    items,
    canChangePrice,
    canDiscount,
    focusedKey,
    onFocusRow,
    onQty,
    onPrice,
    onDiscount,
    onTax,
    onRemove,
    lineTotals,
}: {
    items: PosCartItem[];
    /** Server-quoted tax-inclusive line totals keyed by cart item key. */
    lineTotals: Record<string, number>;
    canChangePrice: boolean;
    canDiscount: boolean;
    focusedKey: string | null;
    onFocusRow: (key: string) => void;
    onQty: (key: string, quantity: string) => void;
    onPrice: (key: string, price: string) => void;
    onDiscount: (
        key: string,
        type: 'percent' | 'fixed' | null,
        value: string,
    ) => void;
    onTax: (key: string, rate: string | null) => void;
    onRemove: (key: string) => void;
}) {
    if (items.length === 0) {
        return (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                <span className="flex size-16 items-center justify-center rounded-2xl bg-[#1b5bb5]/10 text-[#1b5bb5]">
                    <ShoppingCart className="size-8" />
                </span>
                <span>
                    <p className="text-base font-bold tracking-tight text-slate-900">
                        Your cart is empty
                    </p>
                    <p className="mt-1 text-[13px] text-slate-500">
                        Search products or scan a barcode to start a new sale.
                    </p>
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono font-semibold">
                        F2
                    </kbd>
                    Search
                    <span className="text-slate-300">·</span>
                    <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono font-semibold">
                        Enter
                    </kbd>
                    Scan barcode
                </span>
            </div>
        );
    }

    return (
        <div className="min-h-0 flex-1 overflow-auto bg-slate-50/60 tabular-nums">
            <table className="w-full min-w-[800px] border-collapse bg-white text-sm">
                <thead className="sticky top-0 z-10">
                    <tr className="bg-[#1b5bb5] text-[10.5px] font-black tracking-[0.16em] text-white/90 uppercase shadow-[inset_0_-2px_0_#164e96,inset_0_1px_0_rgba(255,255,255,0.15)]">
                        <th className="px-3 py-2.5 text-left">Product</th>
                        <th className="border-l border-white/10 px-2 py-2.5 text-center">
                            Qty
                        </th>
                        <th className="border-l border-white/10 px-2 py-2.5 text-right">
                            MRP
                        </th>
                        <th className="border-l border-white/10 px-2 py-2.5 text-right">
                            Price
                        </th>
                        <th className="border-l border-white/10 px-2 py-2.5 text-right">
                            Disc
                        </th>
                        <th className="border-l border-white/10 px-2 py-2.5 text-right">
                            Tax
                        </th>
                        <th className="border-l border-white/10 px-2 py-2.5 text-right">
                            Total
                        </th>
                        <th className="w-10 border-l border-white/10 px-2 py-2.5">
                            <span className="sr-only">Remove</span>
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70">
                    {items.map((item, index) => (
                        <tr
                            key={item.key}
                            className={`transition-colors ${focusedKey === item.key ? 'bg-primary/[0.07] [&>td:first-child]:shadow-[inset_3px_0_0_0_var(--primary)]' : index % 2 === 1 ? 'bg-slate-50/70 hover:bg-sky-50/60' : 'bg-white hover:bg-sky-50/60'}`}
                        >
                            <td className="max-w-52 px-3 py-2 align-middle whitespace-nowrap">
                                <span
                                    onClick={() => onFocusRow(item.key)}
                                    className="flex cursor-pointer items-center gap-2.5"
                                >
                                    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-[#1b5bb5]/[0.07] text-base font-black text-[#1b5bb5]">
                                        {item.image ? (
                                            <img
                                                src={item.image}
                                                alt=""
                                                className="size-10 object-cover"
                                            />
                                        ) : (
                                            (item.product_name || '?')
                                                .charAt(0)
                                                .toUpperCase()
                                        )}
                                    </span>
                                    <span className="min-w-0">
                                        <p
                                            className="truncate font-semibold text-slate-900"
                                            title={item.product_name}
                                        >
                                            {item.product_name}
                                        </p>
                                        <span
                                            className={`mt-0.5 inline-block rounded-full px-1.5 py-px font-mono text-[10px] font-bold ${(Number(item.available) || 0) <= 0 || item.available === '?' ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}
                                        >
                                            Stock: {item.available === '?' ? '?' : qty(item.available)}
                                        </span>
                                    </span>
                                </span>
                            </td>
                            <td className="border-l border-slate-100 px-2 py-2 align-middle whitespace-nowrap">
                                <span className="flex items-center justify-center gap-1">
                                    <button
                                        type="button"
                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300/80 bg-white text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.12)] transition-all hover:border-[#1b5bb5] hover:text-[#1b5bb5] active:translate-y-px"
                                        onClick={() =>
                                            onQty(
                                                item.key,
                                                String(
                                                    Math.max(
                                                        0,
                                                        (Number(
                                                            item.quantity,
                                                        ) || 0) - 1,
                                                    ),
                                                ),
                                            )
                                        }
                                        aria-label="Decrease quantity"
                                    >
                                        <Minus className="size-3.5" />
                                    </button>
                                    <Input
                                        value={item.quantity}
                                        onChange={(e) =>
                                            onQty(item.key, e.target.value)
                                        }
                                        onFocus={() => onFocusRow(item.key)}
                                        className="h-8 w-14 border-slate-300/80 bg-white px-1 text-center font-mono text-sm font-bold text-slate-900 shadow-inner"
                                        inputMode="decimal"
                                        aria-label="Quantity"
                                    />
                                    <button
                                        type="button"
                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300/80 bg-white text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.12)] transition-all hover:border-[#1b5bb5] hover:text-[#1b5bb5] active:translate-y-px"
                                        onClick={() =>
                                            onQty(
                                                item.key,
                                                String(
                                                    (Number(item.quantity) ||
                                                        0) + 1,
                                                ),
                                            )
                                        }
                                        aria-label="Increase quantity"
                                    >
                                        <Plus className="size-3.5" />
                                    </button>
                                </span>
                            </td>
                            <td className="border-l border-slate-100 px-2 py-2 text-right align-middle font-mono whitespace-nowrap">
                                <span
                                    className={
                                        Number(item.unit_price) <
                                        Number(item.retail_price)
                                            ? 'text-slate-400 line-through'
                                            : 'text-slate-500'
                                    }
                                >
                                    ৳{money(item.retail_price)}
                                </span>
                            </td>
                            <td className="border-l border-slate-100 px-2 py-2 align-middle whitespace-nowrap">
                                <Input
                                    value={item.unit_price}
                                    onChange={(e) =>
                                        onPrice(item.key, e.target.value)
                                    }
                                    onFocus={() => onFocusRow(item.key)}
                                    disabled={!canChangePrice}
                                    className="h-8 w-20 border-slate-300/80 bg-white px-1 text-right font-mono text-sm font-semibold text-slate-900 shadow-inner"
                                    inputMode="decimal"
                                    aria-label="Price"
                                    title={
                                        canChangePrice
                                            ? 'Selling price'
                                            : 'Price change not permitted'
                                    }
                                />
                            </td>
                            <td className="border-l border-slate-100 px-2 py-2 text-right align-middle whitespace-nowrap">
                                {canDiscount ? (
                                    <span className="flex items-center justify-end gap-1">
                                        <select
                                            value={
                                                item.discount_type ?? 'fixed'
                                            }
                                            onChange={(e) =>
                                                onDiscount(
                                                    item.key,
                                                    e.target.value as
                                                        | 'percent'
                                                        | 'fixed',
                                                    item.discount_value,
                                                )
                                            }
                                            className="h-8 rounded-md border border-slate-300/80 bg-white px-1 text-xs font-semibold text-slate-600 shadow-inner"
                                            aria-label="Discount type"
                                        >
                                            <option value="fixed">৳</option>
                                            <option value="percent">%</option>
                                        </select>
                                        <Input
                                            value={
                                                item.discount_type
                                                    ? item.discount_value
                                                    : '0'
                                            }
                                            onChange={(e) =>
                                                onDiscount(
                                                    item.key,
                                                    item.discount_type ??
                                                        'fixed',
                                                    e.target.value,
                                                )
                                            }
                                            onFocus={() => onFocusRow(item.key)}
                                            className="h-8 w-16 border-slate-300/80 bg-white px-1 text-right font-mono text-sm shadow-inner"
                                            inputMode="decimal"
                                            aria-label="Discount"
                                        />
                                    </span>
                                ) : (
                                    <span className="font-mono text-sm text-slate-400">
                                        0
                                    </span>
                                )}
                            </td>
                            <td className="border-l border-slate-100 px-2 py-2 text-right align-middle whitespace-nowrap">
                                <span className="flex items-center justify-end gap-1">
                                    <Input
                                        value={item.tax_rate_override ?? ''}
                                        placeholder={
                                            item.default_tax_rate
                                                ? String(
                                                      Number(
                                                          item.default_tax_rate,
                                                      ),
                                                  )
                                                : '—'
                                        }
                                        onChange={(e) =>
                                            onTax(
                                                item.key,
                                                e.target.value.replace(
                                                    /[^0-9.]/g,
                                                    '',
                                                ) || null,
                                            )
                                        }
                                        onFocus={() => onFocusRow(item.key)}
                                        disabled={!canChangePrice}
                                        className="h-8 w-14 border-slate-300/80 bg-white px-1 text-right font-mono text-sm shadow-inner"
                                        inputMode="decimal"
                                        aria-label={`Tax % for ${item.product_name}`}
                                        title={
                                            canChangePrice
                                                ? 'Tax % (blank uses the product default)'
                                                : 'Tax change not permitted'
                                        }
                                    />
                                    <span className="text-xs text-slate-500">
                                        %
                                    </span>
                                </span>
                            </td>
                            <td className="border-l border-slate-100 px-2 py-2 text-right align-middle font-mono font-black whitespace-nowrap text-[#164e96]">
                                ৳{money(lineTotals[item.key] ?? lineGross(item))}
                            </td>
                            <td className="border-l border-slate-100 px-2 py-2 text-right align-middle whitespace-nowrap">
                                <button
                                    type="button"
                                    onClick={() => onRemove(item.key)}
                                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                                    aria-label={`Remove ${item.product_name}`}
                                >
                                    <Trash2 className="size-4" />
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
