import { useEffect, useRef, useState } from 'react';
import { Check, LayoutGrid, Search, ShoppingBasket } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { fetchJson } from '@/lib/pos-api';
import type { PosProduct } from '@/types/pos';
import { money, qty } from '@/types/pos';

type CategoryOption = { id: number; name: string };

function ProductImageFill({
    product,
    dim,
}: {
    product: PosProduct;
    dim?: boolean;
}) {
    // Broken URLs fall back to the default icon tile too — a dead <img>
    // must never render a confusing placeholder in the till grid.
    const [broken, setBroken] = useState(false);
    useEffect(() => setBroken(false), [product.image]);

    if (!product.image || broken) {
        return (
            <span className="flex h-full items-center justify-center p-2.5">
                <span className="flex size-24 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
                    <ShoppingBasket className="text-primary/50 size-9" />
                </span>
            </span>
        );
    }
    return (
        <span className="block h-full p-2.5">
            <img
                src={product.image}
                alt={product.name}
                loading="lazy"
                onError={() => setBroken(true)}
                className={`size-full rounded-xl object-cover transition-transform duration-200 group-hover:scale-[1.03] ${dim ? 'opacity-40 grayscale' : ''}`}
            />
        </span>
    );
}

/**
 * Right-side product showcase.
 *
 * Pure presentation layer over the existing `/pos/products/search` API —
 * no cart, pricing or checkout logic lives here. Clicking a card calls
 * `onAdd`, which is the same `addProduct` used by the left invoice search,
 * so stock validation, variants and price-list behaviour stay identical.
 *
 * Selection feedback: cards already in the cart carry a primary ring plus
 * an "in cart ×N" badge, and the just-tapped card flashes a check overlay
 * so the cashier always sees what was added.
 */
export default function PosProductGrid({
    branchId,
    warehouseId,
    companyId,
    priceList,
    categoryOptions = [],
    cartQty = {},
    refreshKey = 0,
    onAdd,
}: {
    branchId: number;
    warehouseId: number;
    companyId?: number | null;
    priceList: 'retail' | 'wholesale';
    categoryOptions?: CategoryOption[];
    cartQty?: Record<number, number>;
    /** Bumped after a completed sale so card stock matches the server again. */
    refreshKey?: number;
    onAdd: (p: PosProduct) => void;
}) {
    const [categoryId, setCategoryId] = useState('');
    const [filter, setFilter] = useState('');
    const [items, setItems] = useState<PosProduct[]>([]);
    const [loading, setLoading] = useState(false);
    const [flashId, setFlashId] = useState<number | null>(null);
    const flashTimer = useRef<number | null>(null);

    useEffect(
        () => () => {
            if (flashTimer.current !== null) {
                window.clearTimeout(flashTimer.current);
            }
        },
        [],
    );

    // Independent "Filter items" search — debounced, same endpoint as the
    // invoice search. Empty query loads the first page (for quick tapping).
    useEffect(() => {
        setLoading(true);
        const t = window.setTimeout(async () => {
            try {
                const params = new URLSearchParams({
                    q: filter.trim(),
                    branch_id: String(branchId),
                    warehouse_id: String(warehouseId),
                });
                if (companyId) params.set('company_id', String(companyId));
                if (categoryId) params.set('category_id', categoryId);
                const json = await fetchJson(
                    `/pos/products/search?${params.toString()}`,
                );
                setItems(json.data ?? []);
            } catch {
                setItems([]);
            } finally {
                setLoading(false);
            }
        }, 300);
        return () => window.clearTimeout(t);
    }, [filter, categoryId, branchId, warehouseId, companyId, refreshKey]);

    const priceOf = (p: PosProduct) =>
        priceList === 'wholesale' && Number(p.wholesale_price) > 0
            ? p.wholesale_price
            : p.price;

    // Active promotion vs catalog: the till already sells at the resolved
    // (possibly discounted) price — the badge just makes it visible.
    const discountOf = (p: PosProduct) => {
        const sale = Number(priceOf(p)) || 0;
        const regular =
            Number(
                priceList === 'wholesale' &&
                    Number(p.regular_wholesale_price) > 0
                    ? p.regular_wholesale_price
                    : p.regular_price,
            ) || 0;
        if (regular > sale && sale > 0) {
            return {
                percent: Math.round((1 - sale / regular) * 100),
                regular: regular.toFixed(2),
            };
        }
        return null;
    };

    const handleAdd = (p: PosProduct) => {
        onAdd(p);
        setFlashId(p.id);
        if (flashTimer.current !== null) {
            window.clearTimeout(flashTimer.current);
        }
        flashTimer.current = window.setTimeout(() => setFlashId(null), 900);
    };

    return (
        <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Filter bar */}
            <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 border-b border-slate-100 p-2.5">
                <span className="relative">
                    <LayoutGrid className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-slate-400" />
                    <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="h-9 w-full appearance-none rounded-md border border-slate-200 bg-white pr-2 pl-7 text-xs font-medium text-slate-600"
                        aria-label="All Categories"
                    >
                        <option value="">All Categories</option>
                        {categoryOptions.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </span>
                <span className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        placeholder="Filter items"
                        className="h-9 pr-2 pl-7 text-xs"
                        aria-label="Filter items"
                    />
                </span>
                <button
                    type="button"
                    onClick={() => {
                        setCategoryId('');
                        setFilter('');
                    }}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 h-9 rounded-md px-3 text-xs font-bold"
                >
                    All
                </button>
            </div>

            {/* Product tiles */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 p-2.5">
                {loading && items.length === 0 ? (
                    <div className="grid grid-cols-3 gap-2.5">
                        {Array.from({ length: 9 }).map((_, i) => (
                            <div
                                key={i}
                                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                            >
                                <div className="h-28 animate-pulse bg-slate-100" />
                                <div className="space-y-1.5 p-2.5">
                                    <div className="h-3 animate-pulse rounded bg-slate-100" />
                                    <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : items.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-white py-10 text-center">
                        <span className="bg-primary/10 text-primary flex size-14 items-center justify-center rounded-2xl">
                            <ShoppingBasket className="size-7" />
                        </span>
                        <p className="text-sm font-semibold text-slate-600">
                            No items found
                        </p>
                        <p className="text-xs text-slate-400">
                            Try another category or filter text.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-3 gap-2.5 2xl:grid-cols-4">
                        {items.map((p) => {
                            const out = (Number(p.available) || 0) <= 0;
                            const inCart = cartQty[p.id] ?? 0;
                            const selected = inCart > 0 && !out;
                            const discount = out ? null : discountOf(p);
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    disabled={out}
                                    onClick={() => handleAdd(p)}
                                    title={`${p.name} — ৳${money(priceOf(p))}`}
                                    className={`group relative flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all duration-150 ${
                                        out
                                            ? 'cursor-not-allowed border-slate-200'
                                            : selected
                                              ? 'border-primary ring-primary/25 shadow-md ring-2 active:scale-[0.98]'
                                              : 'hover:border-primary/50 border-slate-200 shadow-sm hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]'
                                    }`}
                                >
                                    {/* Image — fills the full top section when present */}
                                    <span
                                        className={`relative h-32 overflow-hidden ${out ? 'bg-slate-100' : 'bg-slate-100/80'}`}
                                    >
                                        <ProductImageFill
                                            product={p}
                                            dim={out}
                                        />
                                        {discount && (
                                            <span className="absolute top-2 left-2 z-10 rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-black text-white shadow-md">
                                                -{discount.percent}%
                                            </span>
                                        )}
                                        {selected && (
                                            <span className="bg-primary absolute top-2 right-2 z-10 flex items-center gap-1 rounded-full py-0.5 pr-2 pl-1.5 text-[10px] font-bold text-white shadow-md">
                                                <Check className="size-3 stroke-[3]" />
                                                {inCart}
                                            </span>
                                        )}
                                        {out && (
                                            <span className="absolute inset-x-2 bottom-2 z-10 rounded-md bg-slate-700/90 px-1 py-1 text-center text-[10px] font-bold tracking-wide text-white uppercase">
                                                Out of stock
                                            </span>
                                        )}
                                    </span>

                                    {/* Name + price + stock */}
                                    <span className="flex flex-1 flex-col p-2.5 pt-2">
                                        <span
                                            className={`line-clamp-2 min-h-8 text-xs leading-snug font-semibold ${selected ? 'text-primary' : 'text-slate-800'}`}
                                        >
                                            {p.name}
                                        </span>
                                        <span className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                                            <span className="text-[15px] font-black tracking-tight text-slate-900">
                                                ৳ {money(priceOf(p))}
                                            </span>
                                            {discount && (
                                                <s className="text-[11px] font-semibold text-slate-400">
                                                    ৳ {money(discount.regular)}
                                                </s>
                                            )}
                                        </span>
                                        <span className="mt-1.5">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${out ? 'bg-slate-100 text-slate-500 ring-slate-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}
                                            >
                                                <span
                                                    className={`size-1.5 rounded-full ${out ? 'bg-slate-400' : 'bg-emerald-500'}`}
                                                />
                                                {out
                                                    ? 'Out of stock'
                                                    : `${qty(p.available)}${p.unit?.short_code ? ` ${p.unit.short_code}` : ''} available`}
                                            </span>
                                        </span>
                                    </span>

                                    {/* Just-added flash */}
                                    {flashId === p.id && (
                                        <span className="bg-primary/15 absolute inset-0 z-20 flex items-center justify-center">
                                            <span className="bg-primary flex size-11 items-center justify-center rounded-full text-white shadow-xl">
                                                <Check className="size-5 stroke-[3]" />
                                            </span>
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </section>
    );
}
