import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { ListBody, ListCell, ListHead, ListHeadCell, ListRow } from '@/components/ui/list-card';
import type { PosBatchOption, PosCartItem } from '@/types/pos';
import { money } from '@/types/pos';

export function lineGross(item: PosCartItem): number {
    const q = Number(item.quantity) || 0;
    const p = Number(item.unit_price) || 0;
    const gross = q * p;
    let disc = 0;
    if (item.discount_type === 'percent') disc = gross * ((Number(item.discount_value) || 0) / 100);
    else if (item.discount_type === 'fixed') disc = Number(item.discount_value) || 0;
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
        return <span className="text-xs text-slate-500">{item.batch_no ?? '—'}</span>;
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
                onBatch(id, batches?.find((b) => b.id === id)?.batch_no ?? null);
            }}
            className="h-8 w-full min-w-28 rounded-md border border-amber-200 bg-amber-50 px-1 text-xs"
            aria-label={`Batch for ${item.product_name}`}
        >
            <option value="">Auto (FEFO)</option>
            {(batches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                    {b.batch_no}{b.expiry_date ? ` · ${b.expiry_date}` : ''}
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
    onBatch,
    onRemove,
    loadBatches,
}: {
    items: PosCartItem[];
    canChangePrice: boolean;
    canDiscount: boolean;
    focusedKey: string | null;
    onFocusRow: (key: string) => void;
    onQty: (key: string, quantity: string) => void;
    onPrice: (key: string, price: string) => void;
    onDiscount: (key: string, type: 'percent' | 'fixed' | null, value: string) => void;
    onBatch: (key: string, batchId: number | null, batchNo: string | null) => void;
    onRemove: (key: string) => void;
    loadBatches: (productId: number) => Promise<PosBatchOption[]>;
}) {
    if (items.length === 0) {
        return (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                <span className="flex size-16 items-center justify-center rounded-2xl bg-[#2f4f7a]/10 text-[#2f4f7a]">
                    <ShoppingCart className="size-8" />
                </span>
                <span>
                    <p className="text-base font-bold tracking-tight text-slate-900">Your cart is empty</p>
                    <p className="mt-1 text-[13px] text-slate-500">
                        Search products or scan a barcode to start a new sale.
                    </p>
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono font-semibold">F2</kbd>
                    Search
                    <span className="text-slate-300">·</span>
                    <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono font-semibold">Enter</kbd>
                    Scan barcode
                </span>
            </div>
        );
    }

    return (
        <div className="min-h-0 flex-1 overflow-auto tabular-nums">
            <table className="w-full min-w-[760px] border-collapse bg-white text-sm">
                <ListHead className="sticky top-0 z-10">
                    <ListHeadCell className="px-3">Product</ListHeadCell>
                    <ListHeadCell className="px-2">Batch</ListHeadCell>
                    <ListHeadCell className="px-2 text-center">Qty</ListHeadCell>
                    <ListHeadCell className="px-2 text-right">MRP</ListHeadCell>
                    <ListHeadCell className="px-2 text-right">Price</ListHeadCell>
                    <ListHeadCell className="px-2 text-right">Disc</ListHeadCell>
                    <ListHeadCell className="px-2 text-right">Total</ListHeadCell>
                    <ListHeadCell className="w-10 px-2"><span className="sr-only">Remove</span></ListHeadCell>
                </ListHead>
                <ListBody>
                    {items.map((item) => (
                            <ListRow
                                key={item.key}
                                className={focusedKey === item.key ? 'bg-primary/5 [&>td:first-child]:shadow-[inset_3px_0_0_0_var(--primary)]' : ''}
                            >
                                <ListCell primary className="max-w-52 px-3 py-2">
                                    <span onClick={() => onFocusRow(item.key)} className="flex cursor-pointer items-center gap-2.5">
                                        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#2f4f7a]/10 text-base font-black text-[#2f4f7a]">
                                            {item.image ? (
                                                <img src={item.image} alt="" className="size-10 object-cover" />
                                            ) : (
                                                (item.product_name || '?').charAt(0).toUpperCase()
                                            )}
                                        </span>
                                        <span className="min-w-0">
                                            <p className="truncate" title={item.product_name}>{item.product_name}</p>
                                            <span className={`mt-0.5 inline-block rounded-full px-1.5 py-px font-mono text-[10px] font-bold ${(Number(item.available) || 0) <= 0 || item.available === '?' ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>
                                                Stock: {item.available}
                                            </span>
                                        </span>
                                    </span>
                                </ListCell>
                                <ListCell className="px-2 py-2">
                                    <BatchCell item={item} onBatch={(id, no) => onBatch(item.key, id, no)} loadBatches={loadBatches} />
                                </ListCell>
                                <ListCell className="px-2 py-2">
                                    <span className="flex items-center justify-center gap-1">
                                        <button
                                            type="button"
                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 active:bg-slate-100"
                                            onClick={() => onQty(item.key, String(Math.max(0, (Number(item.quantity) || 0) - 1)))}
                                            aria-label="Decrease quantity"
                                        >
                                            <Minus className="size-3.5" />
                                        </button>
                                        <Input
                                            value={item.quantity}
                                            onChange={(e) => onQty(item.key, e.target.value)}
                                            onFocus={() => onFocusRow(item.key)}
                                            className="h-8 w-14 px-1 text-center font-mono text-sm font-bold"
                                            inputMode="decimal"
                                            aria-label="Quantity"
                                        />
                                        <button
                                            type="button"
                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 active:bg-slate-100"
                                            onClick={() => onQty(item.key, String((Number(item.quantity) || 0) + 1))}
                                            aria-label="Increase quantity"
                                        >
                                            <Plus className="size-3.5" />
                                        </button>
                                    </span>
                                </ListCell>
                                <ListCell className="px-2 py-2 text-right font-mono">
                                    <span className={Number(item.unit_price) < Number(item.retail_price) ? 'text-slate-400 line-through' : ''}>
                                        ৳{money(item.retail_price)}
                                    </span>
                                </ListCell>
                                <ListCell className="px-2 py-2">
                                    <Input
                                        value={item.unit_price}
                                        onChange={(e) => onPrice(item.key, e.target.value)}
                                        onFocus={() => onFocusRow(item.key)}
                                        disabled={!canChangePrice}
                                        className="h-8 w-20 px-1 text-right font-mono text-sm"
                                        inputMode="decimal"
                                        aria-label="Price"
                                        title={canChangePrice ? 'Selling price' : 'Price change not permitted'}
                                    />
                                </ListCell>
                                <ListCell className="px-2 py-2 text-right">
                                    {canDiscount ? (
                                        <span className="flex items-center justify-end gap-1">
                                            <select
                                                value={item.discount_type ?? 'fixed'}
                                                onChange={(e) => onDiscount(item.key, e.target.value as 'percent' | 'fixed', item.discount_value)}
                                                className="h-8 rounded-md border border-slate-200 bg-white px-1 text-xs"
                                                aria-label="Discount type"
                                            >
                                                <option value="fixed">৳</option>
                                                <option value="percent">%</option>
                                            </select>
                                            <Input
                                                value={item.discount_type ? item.discount_value : '0'}
                                                onChange={(e) => onDiscount(item.key, item.discount_type ?? 'fixed', e.target.value)}
                                                onFocus={() => onFocusRow(item.key)}
                                                className="h-8 w-16 px-1 text-right font-mono text-sm"
                                                inputMode="decimal"
                                                aria-label="Discount"
                                            />
                                        </span>
                                    ) : (
                                        <span className="font-mono text-sm text-slate-400">0</span>
                                    )}
                                </ListCell>
                                <ListCell primary className="px-2 py-2 text-right font-mono font-black text-primary">৳{money(lineGross(item))}</ListCell>
                                <ListCell className="px-2 py-2 text-right">
                                    <button
                                        type="button"
                                        onClick={() => onRemove(item.key)}
                                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                        aria-label={`Remove ${item.product_name}`}
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </ListCell>
                            </ListRow>
                        ))}
                </ListBody>
            </table>
        </div>
    );
}
