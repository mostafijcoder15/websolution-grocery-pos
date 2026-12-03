import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    Banknote,
    Building2,
    ChevronDown,
    History,
    Package,
    PackageSearch,
    Pause,
    ScanBarcode,
    Settings2,
    ShoppingCart,
    Split,
    Trash2,
    Wallet,
    Warehouse,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import PosLayout from '@/layouts/pos-layout';
import PosCart, { lineGross } from '@/components/pos/pos-cart';
import PosCustomerSelector from '@/components/pos/pos-customer-selector';
import PosHeldSales from '@/components/pos/pos-held-sales';
import PosPaymentModal from '@/components/pos/pos-payment-modal';
import PosProductGrid from '@/components/pos/pos-product-grid';
import PosReceiptModal, {
    type ReceiptWidth,
} from '@/components/pos/pos-receipt-modal';
import PosRecentSales from '@/components/pos/pos-recent-sales';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fetchJson, firstValidationMessage } from '@/lib/pos-api';
import type {
    PosBatchOption,
    PosCartItem,
    PosCustomer,
    PosHeldSale,
    PosPayment,
    PosProduct,
    PosRecentSale,
    PosSaleResult,
} from '@/types/pos';
import { money, qty } from '@/types/pos';

type PosSetupInfo = {
    status: 'company' | 'branch' | 'warehouse';
    company_id?: number | null;
    branch_id?: number | null;
    company_name?: string | null;
} | null;

type PosProps = {
    context: {
        branch_id: number;
        warehouse_id: number;
        company: { id: number | null; name: string | null };
        branch: { id: number; name: string };
        warehouse: { id: number; name: string };
        register: string | null;
        cashier: { id: number; name: string };
    } | null;
    setup?: PosSetupInfo;
    branchOptions: { id: number; name: string }[];
    warehouseOptions: { id: number; name: string }[];
    categoryOptions: { id: number; name: string }[];
    paymentMethods: string[];
    permissions: {
        canDiscount: boolean;
        canChangePrice: boolean;
        canCreateDue: boolean;
        canHold: boolean;
        canCancel: boolean;
    };
};

function uid(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function useClock(): Date {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const t = window.setInterval(() => setNow(new Date()), 1000);
        return () => window.clearInterval(t);
    }, []);
    return now;
}

type PosReadyProps = Omit<PosProps, 'context' | 'setup'> & {
    context: NonNullable<PosProps['context']>;
};

function PosTill({
    context,
    branchOptions,
    warehouseOptions,
    categoryOptions,
    paymentMethods,
    permissions,
}: PosReadyProps) {
    // The tenant id rides along hidden in every request — resolved per user
    // on the server. Company users can never override it; it is just how the
    // backend knows which company the till operates for.
    const companyId = context.company.id;
    const [branchId, setBranchId] = useState(context.branch_id);
    const [warehouseId, setWarehouseId] = useState(context.warehouse_id);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<PosProduct[]>([]);
    const [searching, setSearching] = useState(false);
    const [showDrop, setShowDrop] = useState(false);
    const [activeIdx, setActiveIdx] = useState(0);
    const [saleCount, setSaleCount] = useState(0);
    // Reloads the till grid after a sale so card stock reflects the sale.
    const [stockEpoch, setStockEpoch] = useState(0);
    const [resumeHoldId, setResumeHoldId] = useState<number | null>(null);
    const [cart, setCart] = useState<PosCartItem[]>([]);
    const [editedPrices, setEditedPrices] = useState<Set<string>>(new Set());
    const [focusedKey, setFocusedKey] = useState<string | null>(null);
    const [customer, setCustomer] = useState<PosCustomer | null>(null);
    const [orderDiscount, setOrderDiscount] = useState('');
    const [couponCode, setCouponCode] = useState('');
    const [orderDiscountType, setOrderDiscountType] = useState<
        'fixed' | 'percent'
    >('fixed');
    const [priceList, setPriceList] = useState<'retail' | 'wholesale'>(
        'retail',
    );
    const [payOpen, setPayOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [receipt, setReceipt] = useState<PosSaleResult | null>(null);
    const [heldOpen, setHeldOpen] = useState(false);
    const [held, setHeld] = useState<PosHeldSale[]>([]);
    const [heldLoading, setHeldLoading] = useState(false);
    const [recentOpen, setRecentOpen] = useState(false);
    const [recent, setRecent] = useState<PosRecentSale[]>([]);
    const [recentLoading, setRecentLoading] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [receiptWidth, setReceiptWidth] = useState<ReceiptWidth>(() =>
        typeof window !== 'undefined' &&
        window.localStorage.getItem('pos-receipt-width') === '58mm'
            ? '58mm'
            : '80mm',
    );

    const now = useClock();
    const searchRef = useRef<HTMLInputElement>(null);
    const quoteLoadedRef = useRef(false);

    const ctx = useCallback(
        () =>
            `branch_id=${branchId}&warehouse_id=${warehouseId}${companyId !== null && companyId !== undefined ? `&company_id=${companyId}` : ''}`,
        [branchId, warehouseId, companyId],
    );

    useEffect(() => {
        window.localStorage.setItem('pos-receipt-width', receiptWidth);
    }, [receiptWidth]);

    // Debounced product search (powers the autocomplete dropdown).
    useEffect(() => {
        if (query.trim().length < 1) {
            setResults([]);
            setShowDrop(false);
            return;
        }
        setSearching(true);
        const t = window.setTimeout(async () => {
            try {
                const json = await fetchJson(
                    `/pos/products/search?q=${encodeURIComponent(query.trim())}&${ctx()}`,
                );
                setResults(json.data ?? []);
                setActiveIdx(0);
                setShowDrop(true);
            } catch {
                setResults([]);
            } finally {
                setSearching(false);
            }
        }, 250);
        return () => window.clearTimeout(t);
    }, [query, ctx]);

    // Preload a quotation into the cart (?quote_id=): "Convert to Sale" →
    // open POS. Quoted prices/discounts are kept as-is (marked edited so
    // price-list switching never clobbers them); the server still
    // re-validates prices, stock and permissions at checkout.
    useEffect(() => {
        if (quoteLoadedRef.current) return;
        const quoteId = new URLSearchParams(window.location.search).get(
            'quote_id',
        );
        if (!quoteId) return;
        quoteLoadedRef.current = true;
        void (async () => {
            try {
                const json = await fetchJson(
                    `/quotations/${quoteId}/pos-lines?${ctx()}`,
                );
                const data = json.data as {
                    quote_no?: string;
                    customer?: PosCustomer | null;
                    lines?: {
                        product_id: number;
                        product_name?: string | null;
                        variant_id?: number | null;
                        variant_name?: string | null;
                        unit_id?: number | null;
                        unit_label?: string | null;
                        quantity: string;
                        unit_price: string;
                        discount_value?: string | null;
                        available?: string | null;
                        track_batch?: boolean;
                        max_discount_percent?: string | null;
                    }[];
                };
                const source = data?.lines ?? [];
                if (source.length === 0) {
                    toast.error('Quotation has no lines to load.');
                    return;
                }
                const mapped: PosCartItem[] = source.map((line, index) => {
                    const key = `${line.product_id}:${line.variant_id ?? 0}:${index}`;
                    return {
                        key,
                        product_id: line.product_id,
                        product_name:
                            line.product_name ?? `#${line.product_id}`,
                        image: null,
                        variant_id: line.variant_id ?? null,
                        variant_name: line.variant_name ?? null,
                        batch_id: null,
                        batch_no: null,
                        unit_id: line.unit_id ?? null,
                        unit_label: line.unit_label ?? 'pc',
                        quantity: line.quantity,
                        unit_price: line.unit_price,
                        retail_price: line.unit_price,
                        wholesale_price: line.unit_price,
                        discount_type:
                            Number(line.discount_value ?? 0) > 0
                                ? 'fixed'
                                : null,
                        discount_value: String(line.discount_value ?? '0'),
                        available: line.available ?? '0',
                        track_batch: line.track_batch ?? false,
                        max_discount_percent: line.max_discount_percent ?? null,
                    };
                });
                setCart(mapped);
                setEditedPrices(new Set(mapped.map((item) => item.key)));
                setFocusedKey(mapped[0]?.key ?? null);
                if (data?.customer) {
                    setCustomer(data.customer);
                }
                toast.success(
                    `Quotation ${data?.quote_no ?? ''} loaded — re-validated at checkout`.trim(),
                );
                window.history.replaceState(null, '', window.location.pathname);
            } catch (e) {
                toast.error(
                    e instanceof Error
                        ? e.message
                        : 'Quotation could not be loaded.',
                );
            }
        })();
    }, [ctx]);

    const priceFor = useCallback(
        (p: PosProduct, list: 'retail' | 'wholesale') => {
            const w = Number(p.wholesale_price) || 0;
            return list === 'wholesale' && w > 0
                ? w.toFixed(2)
                : Number(p.price).toFixed(2);
        },
        [],
    );

    const addProduct = useCallback(
        (p: PosProduct, variantId?: number) => {
            const variant = variantId
                ? p.variants.find((v) => v.id === variantId)
                : undefined;
            if ((Number(p.available) || 0) <= 0) {
                toast.error(`${p.name} is out of stock.`);
                return;
            }
            const key = `${p.id}:${variant?.id ?? 0}`;
            const basePrice =
                variant && Number(variant.selling_price) > 0
                    ? Number(variant.selling_price).toFixed(2)
                    : priceFor(p, priceList);
            setCart((prev) => {
                const existing = prev.find((i) => i.key === key);
                if (existing) {
                    return prev.map((i) =>
                        i.key === key
                            ? { ...i, quantity: String(Number(i.quantity) + 1) }
                            : i,
                    );
                }
                return [
                    ...prev,
                    {
                        key,
                        product_id: p.id,
                        product_name: variant
                            ? `${p.name} (${variant.name})`
                            : p.name,
                        image: p.image ?? null,
                        variant_id: variant?.id ?? null,
                        variant_name: variant?.name ?? null,
                        batch_id: null,
                        batch_no: null,
                        unit_id: p.unit_id,
                        unit_label: p.unit?.short_code ?? 'pc',
                        quantity: '1',
                        unit_price: basePrice,
                        retail_price:
                            variant && Number(variant.selling_price) > 0
                                ? Number(variant.selling_price).toFixed(2)
                                : Number(p.price).toFixed(2),
                        wholesale_price:
                            variant && Number(variant.selling_price) > 0
                                ? Number(variant.selling_price).toFixed(2)
                                : Number(p.wholesale_price) > 0
                                  ? Number(p.wholesale_price).toFixed(2)
                                  : Number(p.price).toFixed(2),
                        discount_type: null,
                        discount_value: '0',
                        available: p.available,
                        track_batch: p.track_batch,
                        tax_rate_override: null,
                        default_tax_rate: p.default_tax_rate,
                        max_discount_percent: p.max_discount_percent,
                    },
                ];
            });
            setFocusedKey(key);
            setQuery('');
            setShowDrop(false);
            searchRef.current?.focus();
        },
        [priceList, priceFor],
    );

    const switchPriceList = useCallback(
        (list: 'retail' | 'wholesale') => {
            setPriceList(list);
            setCart((prev) =>
                prev.map((i) =>
                    editedPrices.has(i.key)
                        ? i
                        : {
                              ...i,
                              unit_price:
                                  list === 'wholesale'
                                      ? i.wholesale_price
                                      : i.retail_price,
                          },
                ),
            );
            toast.success(
                list === 'wholesale'
                    ? 'Wholesale prices applied'
                    : 'Retail prices applied',
            );
        },
        [editedPrices],
    );

    const loadBatches = useCallback(
        async (productId: number): Promise<PosBatchOption[]> => {
            const json = await fetchJson(
                `/pos/products/batches?product_id=${productId}&${ctx()}`,
            );
            return json.data ?? [];
        },
        [ctx],
    );

    const scanBarcode = useCallback(
        async (code: string) => {
            const c = code.trim();
            if (!c) return;
            try {
                const json = await fetchJson(
                    `/pos/products/barcode?code=${encodeURIComponent(c)}&${ctx()}`,
                );
                addProduct(json.data as PosProduct);
                toast.success(`${(json.data as PosProduct).name} added`);
            } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Invalid barcode');
            } finally {
                setQuery('');
                setShowDrop(false);
                searchRef.current?.focus();
            }
        },
        [addProduct, ctx],
    );

    // Unified search submit: pick the highlighted dropdown row, else treat
    // the input as a scanned barcode.
    const submitSearch = useCallback(() => {
        const c = query.trim();
        if (!c) return;
        if (showDrop && results.length > 0) {
            addProduct(results[Math.min(activeIdx, results.length - 1)]);
        } else {
            void scanBarcode(c);
        }
    }, [query, showDrop, results, activeIdx, addProduct, scanBarcode]);

    const totals = useMemo(() => {
        const subtotal = cart.reduce(
            (s, i) =>
                s + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0),
            0,
        );
        const lineDisc = cart.reduce((s, i) => {
            const gross =
                (Number(i.quantity) || 0) * (Number(i.unit_price) || 0);
            if (i.discount_type === 'percent')
                return s + gross * ((Number(i.discount_value) || 0) / 100);
            if (i.discount_type === 'fixed')
                return s + (Number(i.discount_value) || 0);
            return s;
        }, 0);
        const base = Math.max(0, subtotal - lineDisc);
        const orderDisc =
            orderDiscountType === 'percent'
                ? base * ((Number(orderDiscount) || 0) / 100)
                : Number(orderDiscount) || 0;
        return {
            subtotal,
            lineDisc,
            orderDisc: Math.min(orderDisc, base),
            grand: Math.max(0, base - Math.min(orderDisc, base)),
        };
    }, [cart, orderDiscount, orderDiscountType]);

    const cartPayload = useCallback(
        () =>
            cart.map((i) => ({
                product_id: i.product_id,
                variant_id: i.variant_id,
                batch_id: i.batch_id,
                unit_id: i.unit_id,
                quantity: i.quantity,
                unit_price: permissions.canChangePrice
                    ? i.unit_price
                    : undefined,
                discount_type: i.discount_type,
                discount_value: i.discount_value,
                tax_rate: permissions.canChangePrice
                    ? (i.tax_rate_override ?? undefined)
                    : undefined,
            })),
        [cart, permissions.canChangePrice],
    );

    // Server price preview (tax-inclusive). The till NEVER trusts its own
    // arithmetic for collection — payment always uses the quoted grand total.
    const [quote, setQuote] = useState<{
        totals: {
            subtotal: string;
            total_discount: string;
            total_tax: string;
            grand_total: string;
        };
        group_discount_percent: string;
        applied_discounts: {
            id: number;
            name: string;
            discount_type: string;
            applicable_on: string;
            amount: string;
        }[];
        coupon_code: string | null;
        /** Quoted line_total (tax + discounts applied) keyed by cart item key. */
        lineTotals: Record<string, number>;
    } | null>(null);
    const [quoteLoading, setQuoteLoading] = useState(false);

    const quoteBody = useCallback(
        () =>
            JSON.stringify({
                branch_id: branchId,
                warehouse_id: warehouseId,
                company_id: companyId ?? undefined,
                customer_id: customer?.id ?? null,
                price_list: priceList,
                items: cartPayload(),
                order_discount: orderDiscount || '0',
                order_discount_type: orderDiscountType,
                coupon_code: couponCode.trim() || null,
            }),
        [
            branchId,
            warehouseId,
            companyId,
            customer,
            priceList,
            cartPayload,
            orderDiscount,
            orderDiscountType,
            couponCode,
        ],
    );

    useEffect(() => {
        if (cart.length === 0) {
            setQuote(null);
            setQuoteLoading(false);
            return;
        }
        setQuoteLoading(true);
        // Quote lines follow the request's item order, so keys are captured
        // with the request to map each line back to its cart row.
        const itemKeys = cart.map((i) => i.key);
        const t = window.setTimeout(async () => {
            try {
                const json = await fetchJson('/pos/quote', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: quoteBody(),
                });
                setQuote({
                    totals: json.data.totals,
                    group_discount_percent: json.data.group_discount_percent,
                    applied_discounts: json.data.applied_discounts ?? [],
                    coupon_code: json.data.coupon_code ?? null,
                    lineTotals: Object.fromEntries(
                        (json.data.lines as { line_total: string }[]).map(
                            (line, index) => [
                                itemKeys[index],
                                Number(line.line_total),
                            ],
                        ),
                    ),
                });
            } catch {
                setQuote(null);
            } finally {
                setQuoteLoading(false);
            }
        }, 350);
        return () => window.clearTimeout(t);
    }, [cart, quoteBody]);

    // Authoritative till figures: quoted (tax-inclusive) when available,
    // local estimate otherwise.
    const grand = quote ? Number(quote.totals.grand_total) : totals.grand;
    const taxTotal = quote ? Number(quote.totals.total_tax) : 0;
    const groupPercent = quote ? Number(quote.group_discount_percent) : 0;

    // Product-id → cart quantity for the right-side grid badges, so the
    // cashier can see at a glance what is already selected.
    const cartQty = useMemo(() => {
        const map: Record<number, number> = {};
        for (const item of cart) {
            map[item.product_id] =
                (map[item.product_id] ?? 0) + (Number(item.quantity) || 0);
        }
        return map;
    }, [cart]);

    const checkout = useCallback(
        async (payments: PosPayment[], tendered: string) => {
            setSubmitting(true);
            try {
                const json = await fetchJson('/pos/checkout', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        branch_id: branchId,
                        warehouse_id: warehouseId,
                        company_id: companyId ?? undefined,
                        customer_id: customer?.id ?? null,
                        price_list: priceList,
                        items: cartPayload(),
                        order_discount: orderDiscount || '0',
                        order_discount_type: orderDiscountType,
                        coupon_code: couponCode.trim() || null,
                        payments: payments.map((p) => ({
                            method: p.method,
                            amount: p.amount,
                            wallet_provider: p.wallet_provider,
                        })),
                        tendered,
                        idempotency_key: uid(),
                        hold_id: resumeHoldId,
                    }),
                });
                setReceipt(json.data as PosSaleResult);
                setPayOpen(false);
                setCart([]);
                setEditedPrices(new Set());
                setOrderDiscount('');
                setResumeHoldId(null);
                setSaleCount((n) => n + 1);
                // The sale moved stock: refetch the till grid so the cards show
                // the server's new availability without a page reload.
                setStockEpoch((n) => n + 1);
                // Drop the old search list so a stale "available" badge cannot be
                // tapped between this sale and the next keystroke.
                setQuery('');
                setResults([]);
                setShowDrop(false);
                toast.success(
                    `Sale ${(json.data as PosSaleResult).sale_no} completed`,
                );
            } catch (e) {
                const err = e as { json?: unknown; message?: string };
                toast.error(
                    firstValidationMessage(err.json) ??
                        (err.json as { message?: string } | undefined)
                            ?.message ??
                        err.message ??
                        'Checkout failed',
                );
            } finally {
                setSubmitting(false);
            }
        },
        [
            branchId,
            warehouseId,
            companyId,
            customer,
            priceList,
            cartPayload,
            orderDiscount,
            orderDiscountType,
            resumeHoldId,
        ],
    );

    const [holding, setHolding] = useState(false);

    // One-tap exact-cash completion: single cash payment for the quoted
    // grand total, no modal. Split/mixed payments go through Pay All.
    const quickCash = useCallback(() => {
        if (cart.length === 0 || submitting || grand <= 0) return;
        const amount = grand.toFixed(2);
        void checkout([{ method: 'cash', amount }], amount);
    }, [cart.length, submitting, grand, checkout]);

    const holdSale = useCallback(async () => {
        if (cart.length === 0) {
            toast.error('Cart is empty.');
            return;
        }
        if (holding) return;
        setHolding(true);
        try {
            const json = await fetchJson('/pos/hold', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    branch_id: branchId,
                    warehouse_id: warehouseId,
                    company_id: companyId ?? undefined,
                    customer_id: customer?.id ?? null,
                    price_list: priceList,
                    items: cartPayload(),
                    order_discount: orderDiscount || '0',
                    order_discount_type: orderDiscountType,
                }),
            });
            toast.success(`Sale ${json.data.sale_no} held`);
            setCart([]);
            setEditedPrices(new Set());
            setCustomer(null);
            setResumeHoldId(null);
            setSaleCount((n) => n + 1);
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Hold failed');
        } finally {
            setHolding(false);
        }
    }, [
        cart,
        holding,
        branchId,
        warehouseId,
        companyId,
        customer,
        priceList,
        cartPayload,
        orderDiscount,
        orderDiscountType,
    ]);

    const loadHeld = useCallback(async () => {
        setHeldLoading(true);
        try {
            const json = await fetchJson(`/pos/held?${ctx()}`);
            setHeld(json.data ?? []);
        } catch {
            setHeld([]);
        } finally {
            setHeldLoading(false);
        }
    }, [ctx]);

    const resumeHeld = useCallback(
        async (id: number) => {
            if (cart.length > 0) {
                toast.error(
                    'Clear the current cart before resuming a held sale.',
                );
                return;
            }
            try {
                const json = await fetchJson(`/pos/held/${id}?${ctx()}`);
                const sale = json.data;
                const items: PosCartItem[] = (sale.items ?? []).map(
                    (
                        it: {
                            product?: { id: number; name: string };
                            variant?: { id: number; name: string } | null;
                            batch?: { id: number; batch_no: string } | null;
                            unit?: { id: number; short_code: string } | null;
                            quantity: string;
                            unit_price: string;
                            discount?: string | number | null;
                            tax_rate?: string | number | null;
                        },
                        idx: number,
                    ) => {
                        const d = Number(it.discount ?? 0) || 0;
                        return {
                            key: `${it.product?.id ?? idx}:${it.variant?.id ?? 0}:${idx}`,
                            product_id: it.product?.id ?? 0,
                            product_name: it.product?.name ?? 'Item',
                            image: null,
                            variant_id: it.variant?.id ?? null,
                            variant_name: it.variant?.name ?? null,
                            batch_id: it.batch?.id ?? null,
                            batch_no: it.batch?.batch_no ?? null,
                            unit_id: it.unit?.id ?? null,
                            unit_label: it.unit?.short_code ?? 'pc',
                            quantity: String(it.quantity),
                            unit_price: String(it.unit_price),
                            retail_price: String(it.unit_price),
                            wholesale_price: String(it.unit_price),
                            // Stored line discount restored as a fixed amount. Group /
                            // order shares baked into it may stack once more with an
                            // auto group on re-checkout — the server re-validates caps.
                            discount_type: d > 0 ? ('fixed' as const) : null,
                            discount_value: d > 0 ? d.toFixed(2) : '0',
                            available: '?',
                            track_batch: false,
                            max_discount_percent: null,
                            tax_rate_override:
                                it.tax_rate != null
                                    ? String(Number(it.tax_rate))
                                    : null,
                        };
                    },
                );
                // Order-level remainder = header discount − restored line discounts.
                const lineSum = items.reduce(
                    (s, i) =>
                        s +
                        (i.discount_type ? Number(i.discount_value) || 0 : 0),
                    0,
                );
                const remainder = Math.max(
                    0,
                    (Number(sale.total_discount) || 0) - lineSum,
                );
                setCart(items);
                setOrderDiscount(remainder > 0 ? remainder.toFixed(2) : '');
                setOrderDiscountType('fixed');
                setCustomer(sale.customer ?? null);
                // The hold stays alive until checkout consumes it atomically.
                setResumeHoldId(sale.id);
                setHeldOpen(false);
                toast.success(`Resumed ${sale.sale_no} — completes on Pay`);
            } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Resume failed');
            }
        },
        [ctx, cart.length],
    );

    const loadRecent = useCallback(async () => {
        setRecentLoading(true);
        try {
            const json = await fetchJson(`/pos/recent?${ctx()}`);
            setRecent(json.data ?? []);
        } catch {
            setRecent([]);
        } finally {
            setRecentLoading(false);
        }
    }, [ctx]);

    const reprint = useCallback(async (id: number) => {
        try {
            const json = await fetchJson(`/pos/receipt/${id}`);
            setReceipt(json.data as PosSaleResult);
            setRecentOpen(false);
        } catch (e) {
            toast.error(
                e instanceof Error ? e.message : 'Could not load receipt',
            );
        }
    }, []);

    const adjustFocused = useCallback(
        (delta: number) => {
            if (!focusedKey) return;
            setCart((prev) =>
                prev.map((i) =>
                    i.key === focusedKey
                        ? {
                              ...i,
                              quantity: String(
                                  Math.max(
                                      0,
                                      (Number(i.quantity) || 0) + delta,
                                  ),
                              ),
                          }
                        : i,
                ),
            );
        },
        [focusedKey],
    );

    const removeFocused = useCallback(() => {
        if (!focusedKey) return;
        setCart((prev) => prev.filter((i) => i.key !== focusedKey));
        setFocusedKey(null);
    }, [focusedKey]);

    // Keyboard shortcuts. Typing guard keeps Delete/+/- working inside inputs.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const typing =
                target &&
                ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
            if (e.key === 'Escape') {
                setPayOpen(false);
                setHeldOpen(false);
                setRecentOpen(false);
                setSettingsOpen(false);
                setReceipt(null);
                return;
            }
            if (e.key === 'F2') {
                e.preventDefault();
                searchRef.current?.focus();
                return;
            }
            if (typing) return;
            if (e.key === 'F3') {
                e.preventDefault();
                document
                    .querySelector<HTMLButtonElement>(
                        '#pos-customer-btn button',
                    )
                    ?.click();
            } else if (e.key === 'F4') {
                e.preventDefault();
                holdSale();
            } else if (e.key === 'F5') {
                e.preventDefault();
                setRecentOpen(true);
                loadRecent();
            } else if (e.key === 'F6') {
                e.preventDefault();
                if (cart.length > 0) setPayOpen(true);
            } else if (e.key === 'F8') {
                e.preventDefault();
                setCart([]);
                setCustomer(null);
                setSaleCount((n) => n + 1);
            } else if (e.key === 'F9') {
                e.preventDefault();
                if (cart.length > 0) setPayOpen(true);
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
                if (focusedKey) {
                    e.preventDefault();
                    removeFocused();
                }
            } else if (e.key === '+' || e.key === '=') {
                if (focusedKey) {
                    e.preventDefault();
                    adjustFocused(1);
                }
            } else if (e.key === '-' || e.key === '_') {
                if (focusedKey) {
                    e.preventDefault();
                    adjustFocused(-1);
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [
        holdSale,
        loadRecent,
        cart.length,
        focusedKey,
        adjustFocused,
        removeFocused,
    ]);

    useEffect(() => {
        searchRef.current?.focus();
    }, []);
    return (
        <div className="flex h-screen flex-col overflow-hidden bg-slate-100">
            {/* Workspace top bar — POS terminal chrome */}
            <header className="relative z-20 flex shrink-0 flex-nowrap items-center gap-1.5 overflow-hidden border-b border-black/50 bg-gradient-to-b from-[#1a324c] via-[#122031] to-[#0c1622] px-2 py-2 text-white shadow-[0_3px_14px_rgba(2,8,20,0.55)] sm:gap-2 sm:px-3 lg:gap-3 lg:px-4">
                {/* Machined top sheen + blue accent strip */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/15"
                />
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#5b9bd5] via-[#3a7bc0]/80 to-transparent"
                />

                <a
                    href="/dashboard"
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/70 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white"
                    aria-label="Back to dashboard"
                >
                    <ArrowLeft className="size-5" />
                </a>

                {/* Terminal identity */}
                <span className="flex min-w-0 shrink items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#3a7bc0] via-[#2a64a6] to-[#164e96] shadow-[0_2px_10px_rgba(27,91,181,0.5),inset_0_1px_0_rgba(255,255,255,0.35)] ring-1 ring-sky-300/40">
                        <ShoppingCart
                            className="size-5 text-white"
                            strokeWidth={2.4}
                        />
                    </span>
                    <span className="leading-tight">
                        <span className="flex items-center gap-1.5">
                            <span className="text-[15px] font-black tracking-[0.08em] text-white uppercase">
                                Add Sale
                            </span>
                            <span className="rounded border border-sky-300/40 bg-sky-400/10 px-1 py-px text-[9px] font-black tracking-[0.25em] text-sky-300">
                                POS
                            </span>
                        </span>
                        <span className="mt-0.5 hidden max-w-40 truncate text-[10px] font-medium text-white/50 md:block lg:max-w-52">
                            {context.company.name ?? 'Point of sale workspace'}{' '}
                            · {context.branch.name} · {context.warehouse.name}
                        </span>
                    </span>
                </span>

                <span className="hidden h-8 w-px shrink-0 bg-gradient-to-b from-transparent via-white/25 to-transparent xl:block" />

                {/* Location + price mode */}
                <span className="hidden items-center gap-2 md:flex">
                    <span className="relative">
                        <Building2 className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-sky-300/90" />
                        <select
                            value={branchId}
                            onChange={(e) =>
                                setBranchId(Number(e.target.value))
                            }
                            className="h-10 max-w-32 cursor-pointer appearance-none truncate rounded-lg border border-white/15 bg-white/[0.06] pr-8 pl-9 text-xs font-semibold text-white/90 transition-colors outline-none hover:bg-white/[0.11] focus-visible:ring-2 focus-visible:ring-sky-400/50 lg:max-w-40 [&>option]:text-slate-900"
                            aria-label="Branch"
                        >
                            {branchOptions.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-white/40" />
                    </span>
                    <span className="relative">
                        <Warehouse className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-sky-300/90" />
                        <select
                            value={warehouseId}
                            onChange={(e) =>
                                setWarehouseId(Number(e.target.value))
                            }
                            className="h-10 max-w-32 cursor-pointer appearance-none truncate rounded-lg border border-white/15 bg-white/[0.06] pr-8 pl-9 text-xs font-semibold text-white/90 transition-colors outline-none hover:bg-white/[0.11] focus-visible:ring-2 focus-visible:ring-sky-400/50 lg:max-w-40 [&>option]:text-slate-900"
                            aria-label="Warehouse"
                        >
                            {warehouseOptions.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name}
                                </option>
                            ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-white/40" />
                    </span>
                    {permissions.canChangePrice && (
                        <span
                            className="flex h-10 items-center gap-1 rounded-lg border border-white/12 bg-black/30 p-1 shadow-inner"
                            role="group"
                            aria-label="Price list"
                        >
                            {(['retail', 'wholesale'] as const).map((l) => (
                                <button
                                    key={l}
                                    type="button"
                                    aria-pressed={priceList === l}
                                    onClick={() => switchPriceList(l)}
                                    className={`h-8 rounded-md px-3 text-[11px] font-black tracking-[0.18em] uppercase transition-all ${priceList === l ? 'bg-[#1b5bb5] text-white shadow-[0_1px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.35)]' : 'text-white/55 hover:text-white'}`}
                                >
                                    {l === 'retail' ? 'Retail' : 'WS'}
                                </button>
                            ))}
                        </span>
                    )}
                    {context.register && (
                        <span className="hidden h-6 items-center gap-1.5 rounded border border-sky-400/25 bg-sky-400/[0.08] px-2 font-mono text-[9px] font-bold tracking-[0.25em] text-sky-200/80 uppercase 2xl:flex">
                            <ScanBarcode className="size-3" />
                            Reg · {context.register}
                        </span>
                    )}
                </span>

                {/* Status + actions */}
                <span className="ml-auto flex items-center gap-2">
                    <span className="hidden h-6 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 2xl:flex">
                        <span className="relative flex size-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                            <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
                        </span>
                        <span className="text-[9px] font-black tracking-[0.25em] text-emerald-300 uppercase">
                            Online
                        </span>
                    </span>

                    {/* LCD clock */}
                    <span className="hidden min-w-0 flex-col items-center justify-center rounded-lg border border-emerald-300/15 bg-[#04120b] px-3 py-1 shadow-[inset_0_2px_8px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.06)] xl:flex">
                        <span className="font-mono text-[17px] leading-none font-bold tracking-[0.22em] text-emerald-300 tabular-nums [text-shadow:0_0_10px_rgba(52,211,153,0.5)]">
                            {now.toLocaleTimeString('en-GB', {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                            })}
                        </span>
                        <span className="mt-1 text-[9px] leading-none font-bold tracking-[0.14em] text-emerald-200/85 uppercase">
                            {now.toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                            })}{' '}
                            · {context.cashier.name}
                        </span>
                    </span>

                    <Button
                        size="sm"
                        variant="ghost"
                        className="h-10 border border-black/20 bg-gradient-to-b from-white to-slate-100 px-3 font-bold text-[#111f31] shadow-[0_2px_6px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] hover:from-white hover:to-sky-50"
                        onClick={() => {
                            setRecentOpen(true);
                            loadRecent();
                        }}
                    >
                        <History className="size-4 text-[#1b5bb5]" />{' '}
                        <span className="hidden xl:inline">Recent (F5)</span>
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        className="h-10 border border-[#0f3f6b] bg-gradient-to-b from-[#3a7bc0] via-[#2a64a6] to-[#164e96] px-3 font-black text-white shadow-[0_2px_8px_rgba(27,91,181,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] hover:from-[#4a86cf] hover:to-[#1a5590]"
                        onClick={() => {
                            setHeldOpen(true);
                            loadHeld();
                        }}
                    >
                        <Pause className="size-4" strokeWidth={2.6} />{' '}
                        <span className="hidden xl:inline">Hold (F4)</span>
                    </Button>
                    <span className="relative">
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-10 border border-white/12 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white"
                            onClick={() => setSettingsOpen((v) => !v)}
                            aria-label="POS settings"
                        >
                            <Settings2 className="size-4" />
                        </Button>
                        {settingsOpen && (
                            <span className="absolute top-11 right-0 z-30 w-64 rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-2xl">
                                <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                                    Receipt paper
                                </p>
                                <span className="mt-1.5 flex gap-2">
                                    {(['80mm', '58mm'] as const).map((w) => (
                                        <button
                                            key={w}
                                            type="button"
                                            onClick={() => setReceiptWidth(w)}
                                            className={`h-9 flex-1 rounded-md text-xs font-bold ${receiptWidth === w ? 'bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-600'}`}
                                        >
                                            {w === '80mm' ? '80mm' : '58mm'}
                                        </button>
                                    ))}
                                </span>
                                <p className="mt-3 text-xs font-bold tracking-wide text-slate-500 uppercase">
                                    Shortcuts
                                </p>
                                <span className="mt-1 block font-mono text-[11px] leading-5 text-slate-500">
                                    F2 search · F4 hold · F5 recent
                                    <br />
                                    F6/F9 payment · F8 clear · Esc close
                                    <br />
                                    Del remove row · +/− qty
                                </span>
                                <a
                                    href="/dashboard"
                                    className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-md bg-slate-100 text-xs font-bold text-slate-700 hover:bg-slate-200"
                                >
                                    <X className="size-3.5" /> Exit POS
                                </a>
                            </span>
                        )}
                    </span>
                </span>
            </header>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto p-2 sm:p-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:overflow-hidden">
                {/* LEFT — sales invoice: customer, item search, cart, totals + actions */}
                <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex shrink-0 items-center gap-1.5 border-b border-slate-100 px-3 pt-2.5 pb-2">
                        <ShoppingCart className="size-3.5 text-[#1e3a5f]" />
                        <h2 className="text-xs font-bold tracking-wide text-[#1e3a5f] uppercase">
                            Sales Invoice
                        </h2>
                    </div>
                    <div className="relative shrink-0 border-b border-slate-100 bg-slate-50/70 p-3">
                        {/* POS scan lane */}
                        <div className="flex items-center gap-2 rounded-xl border border-[#c9c4b6] bg-gradient-to-b from-[#f6f3eb] via-[#ebe8de] to-[#d9d5c9] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-2px_4px_rgba(0,0,0,0.1),0_2px_6px_rgba(2,8,20,0.12)] transition-shadow focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-2px_4px_rgba(0,0,0,0.1),0_0_0_2px_rgba(27,91,181,0.5),0_2px_12px_rgba(27,91,181,0.22)]">
                            <span
                                aria-hidden
                                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#3a7bc0] via-[#2a64a6] to-[#164e96] shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_3px_rgba(0,0,0,0.35)] ring-1 ring-sky-300/40"
                            >
                                <ScanBarcode
                                    className="size-5 text-white"
                                    strokeWidth={2.4}
                                />
                            </span>
                            <Input
                                ref={searchRef}
                                value={query}
                                onChange={(e) => {
                                    setQuery(e.target.value);
                                }}
                                onKeyDown={(e) => {
                                    if (
                                        e.key === 'ArrowDown' &&
                                        results.length > 0
                                    ) {
                                        e.preventDefault();
                                        setShowDrop(true);
                                        setActiveIdx((i) =>
                                            Math.min(i + 1, results.length - 1),
                                        );
                                    } else if (
                                        e.key === 'ArrowUp' &&
                                        results.length > 0
                                    ) {
                                        e.preventDefault();
                                        setActiveIdx((i) => Math.max(i - 1, 0));
                                    } else if (e.key === 'Escape') {
                                        setShowDrop(false);
                                    } else if (e.key === 'Enter') {
                                        e.preventDefault();
                                        submitSearch();
                                    }
                                }}
                                onFocus={() => {
                                    if (results.length > 0) setShowDrop(true);
                                }}
                                placeholder="Scan barcode · name · SKU"
                                className="h-10 min-w-0 rounded-lg border border-[#d5d1c4] bg-white px-2 font-mono text-sm tracking-wide text-slate-800 caret-[#1b5bb5] shadow-inner placeholder:text-slate-400 focus-visible:border-[#d5d1c4] focus-visible:ring-0"
                                aria-label="Product search or barcode"
                            />
                            {/* Decorative barcode engraving */}
                            <svg
                                aria-hidden
                                viewBox="0 0 60 24"
                                fill="currentColor"
                                className="hidden h-6 w-16 shrink-0 text-slate-400 lg:block"
                            >
                                <rect x="0" y="0" width="2" height="24" />
                                <rect x="4" y="0" width="1" height="24" />
                                <rect x="6" y="0" width="3" height="24" />
                                <rect x="11" y="0" width="1" height="24" />
                                <rect x="15" y="0" width="4" height="24" />
                                <rect x="20" y="0" width="2" height="24" />
                                <rect x="24" y="0" width="1" height="24" />
                                <rect x="26" y="0" width="3" height="24" />
                                <rect x="30" y="0" width="2" height="24" />
                                <rect x="35" y="0" width="1" height="24" />
                                <rect x="37" y="0" width="4" height="24" />
                                <rect x="43" y="0" width="2" height="24" />
                                <rect x="46" y="0" width="1" height="24" />
                                <rect x="49" y="0" width="3" height="24" />
                                <rect x="53" y="0" width="1" height="24" />
                                <rect x="55" y="0" width="2" height="24" />
                            </svg>
                            {query && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuery('');
                                        setResults([]);
                                        setShowDrop(false);
                                        searchRef.current?.focus();
                                    }}
                                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-black/5 hover:text-slate-700"
                                    aria-label="Clear search"
                                >
                                    <X className="size-4" />
                                </button>
                            )}
                            <kbd
                                aria-hidden
                                className="hidden h-7 shrink-0 items-center rounded-md border border-slate-700 bg-slate-800 px-2 font-mono text-[11px] font-bold text-sky-300 shadow-[inset_0_-2px_0_rgba(255,255,255,0.15),0_1px_2px_rgba(0,0,0,0.3)] sm:flex"
                            >
                                F2
                            </kbd>
                        </div>
                        {showDrop && (results.length > 0 || searching) && (
                            <div className="absolute top-full right-3 left-3 z-30 mt-1 overflow-hidden rounded-xl border border-[#c9c4b6] bg-white shadow-2xl">
                                <div className="flex items-center justify-between border-b border-[#dcd8cd] bg-[#efece2] px-3 py-1.5">
                                    <span className="flex items-center gap-1.5 text-[11px] font-black tracking-[0.12em] text-[#164e96] uppercase">
                                        <ScanBarcode className="size-3.5" />
                                        {searching
                                            ? 'Searching…'
                                            : `Products · ${results.length}`}
                                    </span>
                                    <span className="hidden font-mono text-[10px] text-slate-500 sm:block">
                                        ↑↓ navigate · Enter add · Esc close
                                    </span>
                                </div>
                                <div className="max-h-80 overflow-y-auto">
                                    {searching && (
                                        <p className="px-3 py-6 text-center text-xs text-slate-400">
                                            Searching products…
                                        </p>
                                    )}
                                    {!searching &&
                                        results.map((p, idx) => {
                                            const out =
                                                (Number(p.available) || 0) <= 0;
                                            return (
                                                <div
                                                    key={p.id}
                                                    onMouseEnter={() =>
                                                        setActiveIdx(idx)
                                                    }
                                                    onClick={() =>
                                                        addProduct(p)
                                                    }
                                                    className={`flex cursor-pointer items-center gap-3 border-b border-slate-50 px-3 py-2.5 transition-colors last:border-0 ${idx === activeIdx ? 'bg-[#1b5bb5]/10 ring-1 ring-[#1b5bb5]/40 ring-inset' : ''} ${out ? 'opacity-70' : ''}`}
                                                >
                                                    <span
                                                        className={`flex size-10 shrink-0 items-center justify-center rounded-lg font-black ${out ? 'bg-slate-100 text-slate-400' : 'bg-[#1b5bb5]/[0.08] text-[#1b5bb5]'}`}
                                                    >
                                                        {p.image ? (
                                                            <img
                                                                src={p.image}
                                                                alt=""
                                                                className="size-10 rounded-lg object-cover"
                                                            />
                                                        ) : (
                                                            <Package className="size-5" />
                                                        )}
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-semibold text-slate-900">
                                                            {p.name}
                                                        </span>
                                                        <span className="block truncate font-mono text-[11px] text-slate-400">
                                                            {p.sku ??
                                                                p.code ??
                                                                ''}
                                                            {p.unit?.short_code
                                                                ? ` · per ${p.unit.short_code}`
                                                                : ''}
                                                            {p.brand
                                                                ? ` · ${p.brand}`
                                                                : ''}
                                                        </span>
                                                        <span
                                                            className={`mt-0.5 inline-block rounded-full px-1.5 py-px font-mono text-[10px] font-bold ${out ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'}`}
                                                        >
                                                            {out
                                                                ? 'Out of stock'
                                                                : `In stock: ${qty(p.available)}`}
                                                        </span>
                                                    </span>
                                                    <span className="flex shrink-0 flex-col items-end gap-1">
                                                        <span className="font-mono text-sm font-black text-slate-900">
                                                            ৳
                                                            {money(
                                                                priceList ===
                                                                    'wholesale'
                                                                    ? (p.wholesale_price ??
                                                                          p.price)
                                                                    : p.price,
                                                            )}
                                                        </span>
                                                        {p.variants.length >
                                                        0 ? (
                                                            <span
                                                                className="flex gap-1"
                                                                onClick={(e) =>
                                                                    e.stopPropagation()
                                                                }
                                                            >
                                                                {p.variants
                                                                    .slice(0, 2)
                                                                    .map(
                                                                        (v) => (
                                                                            <button
                                                                                key={
                                                                                    v.id
                                                                                }
                                                                                type="button"
                                                                                className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[#1b5bb5] hover:bg-[#1b5bb5]/5 hover:text-[#164e96]"
                                                                                onClick={() =>
                                                                                    addProduct(
                                                                                        p,
                                                                                        v.id,
                                                                                    )
                                                                                }
                                                                            >
                                                                                {
                                                                                    v.name
                                                                                }
                                                                            </button>
                                                                        ),
                                                                    )}
                                                                <button
                                                                    type="button"
                                                                    className="bg-primary text-primary-foreground hover:bg-primary/90 h-7 rounded-md px-2.5 text-[11px] font-bold disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                                                                    onClick={() =>
                                                                        addProduct(
                                                                            p,
                                                                        )
                                                                    }
                                                                    disabled={
                                                                        out
                                                                    }
                                                                >
                                                                    Add
                                                                </button>
                                                            </span>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="bg-primary text-primary-foreground hover:bg-primary/90 h-7 min-w-16 rounded-md px-3 text-[11px] font-bold disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                                                                onClick={(
                                                                    e,
                                                                ) => {
                                                                    e.stopPropagation();
                                                                    addProduct(
                                                                        p,
                                                                    );
                                                                }}
                                                                disabled={out}
                                                            >
                                                                Add
                                                            </button>
                                                        )}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                </div>
                            </div>
                        )}
                        {showDrop &&
                            !searching &&
                            query.trim().length > 0 &&
                            results.length === 0 && (
                                <div className="absolute top-full right-3 left-3 z-30 mt-1 rounded-xl border border-slate-200 bg-white px-3 py-6 text-center shadow-2xl">
                                    <PackageSearch className="mx-auto size-7 text-slate-300" />
                                    <p className="mt-1 text-sm font-semibold text-slate-700">
                                        No products found
                                    </p>
                                    <p className="text-xs text-slate-400">
                                        Try another name, SKU or barcode — or
                                        press Enter to scan it directly.
                                    </p>
                                </div>
                            )}
                    </div>

                    <div className="shrink-0 border-b border-slate-100 px-3 py-2">
                        <span id="pos-customer-btn" className="contents">
                            <PosCustomerSelector
                                customer={customer}
                                branchId={branchId}
                                warehouseId={warehouseId}
                                companyId={companyId}
                                onSelect={setCustomer}
                            />
                        </span>
                    </div>

                    <PosCart
                        items={cart}
                        canChangePrice={permissions.canChangePrice}
                        canDiscount={permissions.canDiscount}
                        focusedKey={focusedKey}
                        onFocusRow={setFocusedKey}
                        onQty={(key, q) => {
                            setCart((prev) =>
                                prev.map((i) =>
                                    i.key === key ? { ...i, quantity: q } : i,
                                ),
                            );
                            setFocusedKey(key);
                        }}
                        onPrice={(key, price) => {
                            setCart((prev) =>
                                prev.map((i) =>
                                    i.key === key
                                        ? { ...i, unit_price: price }
                                        : i,
                                ),
                            );
                            setEditedPrices((prev) => new Set(prev).add(key));
                            setFocusedKey(key);
                        }}
                        onDiscount={(key, type, value) =>
                            setCart((prev) =>
                                prev.map((i) =>
                                    i.key === key
                                        ? {
                                              ...i,
                                              discount_type: type,
                                              discount_value: value,
                                          }
                                        : i,
                                ),
                            )
                        }
                        onTax={(key, rate) =>
                            setCart((prev) =>
                                prev.map((i) =>
                                    i.key === key
                                        ? { ...i, tax_rate_override: rate }
                                        : i,
                                ),
                            )
                        }
                        onRemove={(key) =>
                            setCart((prev) => prev.filter((i) => i.key !== key))
                        }
                        lineTotals={quote?.lineTotals ?? {}}
                    />

                    <div className="shrink-0 border-t border-slate-200 bg-slate-50/60 px-3 py-2">
                        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                            <div>
                                <p className="text-[11px] font-semibold text-slate-500">
                                    Quantity:
                                </p>
                                <p className="font-mono text-sm font-black text-slate-900">
                                    {cart
                                        .reduce(
                                            (s, i) =>
                                                s + (Number(i.quantity) || 0),
                                            0,
                                        )
                                        .toFixed(2)}
                                </p>
                            </div>
                            <div>
                                <p className="text-[11px] font-semibold text-slate-500">
                                    Total Amount:
                                </p>
                                <p className="font-mono text-sm font-black text-slate-900">
                                    ৳{' '}
                                    {money(
                                        quote
                                            ? Number(quote.totals.subtotal)
                                            : totals.subtotal,
                                    )}
                                </p>
                            </div>
                            <div>
                                <p className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
                                    Total Discount:
                                    <span className="flex overflow-hidden rounded border border-slate-200 bg-white">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOrderDiscountType('fixed')
                                            }
                                            className={`px-1 text-[10px] font-bold ${orderDiscountType === 'fixed' ? 'bg-primary text-primary-foreground' : 'text-slate-400'}`}
                                            aria-label="Fixed discount"
                                        >
                                            ৳
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOrderDiscountType('percent')
                                            }
                                            className={`px-1 text-[10px] font-bold ${orderDiscountType === 'percent' ? 'bg-primary text-primary-foreground' : 'text-slate-400'}`}
                                            aria-label="Percent discount"
                                        >
                                            %
                                        </button>
                                    </span>
                                </p>
                                <span className="mt-0.5 flex items-center justify-center gap-1">
                                    <span className="font-mono text-sm font-black text-slate-900">
                                        ৳{' '}
                                        {money(
                                            quote
                                                ? Number(
                                                      quote.totals
                                                          .total_discount,
                                                  )
                                                : totals.lineDisc +
                                                      totals.orderDisc,
                                        )}
                                    </span>
                                    <Input
                                        value={orderDiscount}
                                        onChange={(e) =>
                                            setOrderDiscount(e.target.value)
                                        }
                                        disabled={!permissions.canDiscount}
                                        className="h-6 w-16 px-1 text-right font-mono text-[11px]"
                                        inputMode="decimal"
                                        placeholder="0"
                                        aria-label="Overall discount"
                                    />
                                </span>
                            </div>
                            <div>
                                <p className="text-[11px] font-semibold text-slate-500">
                                    Grand Total:
                                </p>
                                <p className="font-mono text-sm font-black text-[#1e3a5f]">
                                    ৳ {money(grand)}
                                    {quoteLoading ? ' …' : ''}
                                </p>
                            </div>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                            <input
                                value={couponCode}
                                onChange={(event) =>
                                    setCouponCode(
                                        event.target.value.toUpperCase(),
                                    )
                                }
                                placeholder="Coupon code"
                                aria-label="Coupon code"
                                className="h-7 w-full rounded-md border border-slate-200 bg-white px-2 font-mono text-xs uppercase focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                            />
                            {couponCode && (
                                <button
                                    type="button"
                                    onClick={() => setCouponCode('')}
                                    className="shrink-0 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                        {quote?.coupon_code && (
                            <p className="mt-1 text-center text-[11px] font-semibold text-emerald-700">
                                Coupon {quote.coupon_code} applied
                            </p>
                        )}
                        {(groupPercent > 0 ||
                            (quote?.applied_discounts.length ?? 0) > 0) && (
                            <p className="mt-1 text-center text-[11px] font-semibold text-emerald-700">
                                {groupPercent > 0 &&
                                    `Group −${groupPercent}% auto-applied`}
                                {(quote?.applied_discounts ?? []).map(
                                    (applied) => (
                                        <span key={applied.id}>
                                            {' · '}
                                            {applied.name} −৳
                                            {money(applied.amount)}
                                        </span>
                                    ),
                                )}
                                {' · Tax ৳'}
                                {money(taxTotal)}
                            </p>
                        )}
                        <div className="mt-2 grid grid-cols-4 gap-2">
                            <Button
                                type="button"
                                onClick={holdSale}
                                disabled={
                                    !permissions.canHold ||
                                    cart.length === 0 ||
                                    holding ||
                                    submitting
                                }
                                className="h-12 rounded-xl border border-amber-600/60 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 px-3 text-[13px] font-black tracking-wider text-[#2a1e00] uppercase shadow-[0_2px_0_#92400e,0_6px_12px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.6)] hover:from-amber-200 hover:via-amber-400 hover:to-amber-500 active:translate-y-0.5 active:shadow-[0_1px_0_#92400e,inset_0_1px_0_rgba(255,255,255,0.6)]"
                                title="Hold sale (F4)"
                            >
                                <Pause className="size-4" strokeWidth={2.5} />
                                {holding ? 'Holding…' : 'Hold'}
                            </Button>
                            <Button
                                type="button"
                                onClick={() => {
                                    if (cart.length > 0) setPayOpen(true);
                                }}
                                disabled={cart.length === 0 || submitting}
                                className="h-12 rounded-xl border border-[#1f2b3a] bg-gradient-to-b from-[#5b6b7f] via-[#45566b] to-[#2a3849] px-3 text-[13px] font-black tracking-wider text-white uppercase shadow-[0_2px_0_#141e2a,0_6px_12px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.25)] hover:from-[#687a90] hover:via-[#4d5f76] hover:to-[#2f3f52] active:translate-y-0.5 active:shadow-[0_1px_0_#141e2a,inset_0_1px_0_rgba(255,255,255,0.25)]"
                                title="Split payment"
                            >
                                <Split className="size-4" strokeWidth={2.5} />
                                Multiple
                            </Button>
                            <Button
                                type="button"
                                onClick={quickCash}
                                disabled={
                                    cart.length === 0 ||
                                    submitting ||
                                    grand <= 0
                                }
                                className="h-12 rounded-xl border border-[#060d17] bg-gradient-to-b from-[#24466a] via-[#1a3350] to-[#101f31] px-3 text-[13px] font-black tracking-wider text-white uppercase shadow-[0_2px_0_#060d17,0_6px_12px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] hover:from-[#2a5078] hover:via-[#1e3a5b] hover:to-[#122539] active:translate-y-0.5 active:shadow-[0_1px_0_#060d17,inset_0_1px_0_rgba(255,255,255,0.18)]"
                                title="Complete with exact cash"
                            >
                                <Banknote
                                    className="size-4"
                                    strokeWidth={2.25}
                                />
                                {submitting ? 'Processing…' : 'Cash'}
                            </Button>
                            <Button
                                type="button"
                                onClick={() => {
                                    if (cart.length > 0) setPayOpen(true);
                                }}
                                disabled={cart.length === 0 || submitting}
                                className="h-12 rounded-xl border border-[#0f3f6b] bg-gradient-to-b from-[#3a7bc0] via-[#2a64a6] to-[#164e96] px-3 text-[13px] font-black tracking-wider text-white uppercase shadow-[0_2px_0_#0f3f6b,0_6px_12px_rgba(2,8,20,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] hover:from-[#4a86cf] hover:via-[#2f6cb2] hover:to-[#1a5590] active:translate-y-0.5 active:shadow-[0_1px_0_#0f3f6b,inset_0_1px_0_rgba(255,255,255,0.35)]"
                                title="Pay in full (F9)"
                            >
                                <Wallet className="size-4" strokeWidth={2.5} />
                                {submitting ? 'Processing…' : 'Pay All'}
                            </Button>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => {
                                    setCart([]);
                                    setEditedPrices(new Set());
                                    setCustomer(null);
                                    setOrderDiscount('');
                                    setSaleCount((n) => n + 1);
                                }}
                                className="flex h-7 items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 text-[11px] font-bold text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700"
                            >
                                <Trash2 className="size-3" /> Clear cart (F8)
                            </button>
                            <span className="hidden text-[11px] text-slate-400 sm:block">
                                F2: Search · F9: Payment · Esc: Close
                            </span>
                        </div>
                    </div>
                </section>

                {/* RIGHT — product showcase with image, category + filter search */}
                <aside className="flex min-h-[420px] min-w-0 flex-col lg:min-h-0 lg:overflow-hidden">
                    <PosProductGrid
                        branchId={branchId}
                        warehouseId={warehouseId}
                        companyId={companyId}
                        priceList={priceList}
                        categoryOptions={categoryOptions ?? []}
                        cartQty={cartQty}
                        refreshKey={stockEpoch}
                        onAdd={addProduct}
                    />
                </aside>
            </div>

            <PosPaymentModal
                open={payOpen}
                grandTotal={grand}
                customer={customer}
                canCreateDue={permissions.canCreateDue}
                submitting={submitting}
                methods={paymentMethods}
                onClose={() => setPayOpen(false)}
                onConfirm={checkout}
            />
            <PosHeldSales
                open={heldOpen}
                sales={held}
                loading={heldLoading}
                onClose={() => setHeldOpen(false)}
                onResume={resumeHeld}
                onVoid={async (id) => {
                    await fetchJson(`/pos/held/${id}`, {
                        method: 'DELETE',
                        headers: {},
                    });
                    toast.success('Hold sale voided');
                    loadHeld();
                }}
            />
            <PosRecentSales
                open={recentOpen}
                sales={recent}
                loading={recentLoading}
                onClose={() => setRecentOpen(false)}
                onReprint={reprint}
            />
            <PosReceiptModal
                sale={receipt}
                width={receiptWidth}
                onClose={() => setReceipt(null)}
                onNewSale={() => {
                    setReceipt(null);
                    setCustomer(null);
                    setSaleCount((n) => n + 1);
                    searchRef.current?.focus();
                }}
            />
        </div>
    );
}

export default function Index(props: PosProps) {
    if (props.setup) {
        return <PosSetupScreen setup={props.setup} />;
    }

    return <PosTill {...(props as PosReadyProps)} />;
}

Index.layout = PosLayout;

/**
 * Rendered only when the actor's account is not linked to any company —
 * e.g. a platform-level IT account with no SUPER_ADMIN_COMPANY_ID pin and
 * no company assignment. Company users always carry their company and so
 * land directly on the till; they never see this screen.
 */
function PosSetupScreen({ setup }: { setup: NonNullable<PosSetupInfo> }) {
    const message =
        setup.status === 'company'
            ? 'This platform account is not linked to a company yet. Ask your IT administrator to assign the account to a company (or pin SUPER_ADMIN_COMPANY_ID and re-seed) — then Add Sale opens directly.'
            : setup.status === 'branch'
              ? 'The branch you picked is no longer active. Reload this page to open the till on the company’s main branch.'
              : 'The warehouse you picked is no longer active. Reload this page to open the till on the company’s default warehouse.';

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#0b1220] px-4 py-10 text-white">
            <div className="w-full max-w-md rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.02] p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-sky-400/10 ring-1 ring-sky-300/30">
                    <Building2 className="size-6 text-sky-300" />
                </span>
                <h1 className="mt-4 text-lg font-black tracking-wide text-white">
                    Add Sale — not available yet
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-white/55">
                    {message}
                </p>
                <a
                    href="/dashboard"
                    className="mt-5 inline-flex h-11 items-center justify-center rounded-lg bg-[#1b5bb5] px-6 text-xs font-black tracking-widest text-white uppercase transition-colors outline-none hover:bg-[#2168c9]"
                >
                    Back to dashboard
                </a>
            </div>
        </div>
    );
}

export { lineGross };
