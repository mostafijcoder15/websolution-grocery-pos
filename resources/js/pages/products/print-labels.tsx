import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    Barcode as BarcodeIcon,
    CornerDownLeft,
    Loader2,
    Minus,
    Package,
    Plus,
    Printer,
    ScanBarcode,
    Search,
    SearchX,
    Trash2,
    X,
} from 'lucide-react';
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { BarcodeSvg } from '@/components/barcode-svg';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
    ListCardHeader,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
} from '@/components/ui/list-card';
import { useFormatters } from '@/lib/format';
import { fetchJson } from '@/lib/pos-api';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types/navigation';
import type { ProductLabelItem } from '@/types/product';

function Kbd({ children }: { children: ReactNode }) {
    return (
        <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-slate-200 bg-white px-1 font-sans text-[10px] font-semibold text-slate-500 shadow-[inset_0_-1px_0_rgba(15,23,42,0.08)]">
            {children}
        </kbd>
    );
}

/** Highlights the searched fragment inside the matched product fields. */
function highlightMatch(text: string, term: string): ReactNode {
    const needle = term.trim();

    if (needle === '') {
        return text;
    }

    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));

    return parts.map((part, index) =>
        part.toLowerCase() === needle.toLowerCase() ? (
            <mark
                key={index}
                className="rounded-sm bg-[#1b5bb5]/12 px-0.5 text-[#1b5bb5]"
            >
                {part}
            </mark>
        ) : (
            part
        ),
    );
}

type LabelSizeKey = 'small' | 'medium' | 'large';

const LABEL_SIZES: Record<
    LabelSizeKey,
    { label: string; widthMm: number; heightMm: number; barcodeHeight: number }
> = {
    small: {
        label: 'Small — 38 × 25 mm',
        widthMm: 38,
        heightMm: 25,
        barcodeHeight: 24,
    },
    medium: {
        label: 'Medium — 50 × 30 mm',
        widthMm: 50,
        heightMm: 30,
        barcodeHeight: 30,
    },
    large: {
        label: 'Large — 65 × 40 mm',
        widthMm: 65,
        heightMm: 40,
        barcodeHeight: 40,
    },
};

type SelectedLabel = { product: ProductLabelItem; quantity: number };

export default function PrintLabels({
    company,
}: {
    company: { id: number; name: string; logo_url: string | null } | null;
}) {
    const { auth } = usePage().props;
    const formatters = useFormatters();
    const companyName = company?.name ?? auth?.company?.name ?? 'Company';

    const [query, setQuery] = useState('');
    const [results, setResults] = useState<ProductLabelItem[]>([]);
    const [resultsQuery, setResultsQuery] = useState('');
    const [searching, setSearching] = useState(false);
    const [showResults, setShowResults] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [items, setItems] = useState<SelectedLabel[]>([]);
    const [labelSize, setLabelSize] = useState<LabelSizeKey>('medium');
    const [showPrice, setShowPrice] = useState(true);
    const [previewing, setPreviewing] = useState(false);

    const requestId = useRef(0);
    const searchRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent): void => {
            const target = event.target as HTMLElement | null;
            const isTyping =
                target instanceof HTMLElement &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable);
            const isShortcut =
                event.key === '/' ||
                ((event.metaKey || event.ctrlKey) &&
                    event.key.toLowerCase() === 'k');

            if (!isTyping && isShortcut) {
                event.preventDefault();
                searchRef.current?.focus();
                searchRef.current?.select();
            }
        };

        window.addEventListener('keydown', onKeyDown);

        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);
    const previewRef = useRef<HTMLDivElement | null>(null);
    const size = LABEL_SIZES[labelSize];

    useEffect(() => {
        const timer = window.setTimeout(async () => {
            const id = ++requestId.current;
            const term = query.trim();

            if (term === '') {
                setResults([]);
                setResultsQuery('');
                setSearching(false);

                return;
            }

            setSearching(true);

            try {
                const json = await fetchJson(
                    `/products/print-labels/search?q=${encodeURIComponent(term)}`,
                );

                if (id !== requestId.current) {
                    return;
                }

                setResults((json.data ?? []) as ProductLabelItem[]);
                setResultsQuery(term);
                setActiveIndex(0);
            } catch {
                if (id === requestId.current) {
                    setResults([]);
                    setResultsQuery(term);
                }
            } finally {
                if (id === requestId.current) {
                    setSearching(false);
                }
            }
        }, 250);

        return () => window.clearTimeout(timer);
    }, [query]);

    const addProduct = useCallback((product: ProductLabelItem): void => {
        setItems((current) => {
            const existing = current.find(
                (item) => item.product.id === product.id,
            );

            return existing
                ? current.map((item) =>
                      item.product.id === product.id
                          ? {
                                ...item,
                                quantity: Math.min(item.quantity + 1, 999),
                            }
                          : item,
                  )
                : [...current, { product, quantity: 1 }];
        });
        setPreviewing(true);
        setQuery('');
        setShowResults(false);
    }, []);

    const changeQuantity = (productId: number, quantity: number): void => {
        const next = Number.isFinite(quantity)
            ? Math.min(Math.max(Math.trunc(quantity), 1), 999)
            : 1;
        setItems((current) =>
            current.map((item) =>
                item.product.id === productId
                    ? { ...item, quantity: next }
                    : item,
            ),
        );
    };

    const removeItem = (productId: number): void =>
        setItems((current) =>
            current.filter((item) => item.product.id !== productId),
        );

    const clearItems = (): void => {
        setItems([]);
        setPreviewing(false);
    };

    const submitSearch = async (): Promise<void> => {
        const term = query.trim();

        if (resultsQuery === term && results.length > 0) {
            addProduct(results[Math.min(activeIndex, results.length - 1)]);

            return;
        }

        if (term === '') {
            return;
        }

        try {
            const json = await fetchJson(
                `/products/print-labels/search?q=${encodeURIComponent(term)}`,
            );
            const found = (json.data ?? []) as ProductLabelItem[];

            if (found.length === 0) {
                toast.error('No product matched that search.');

                return;
            }

            addProduct(found[0]);
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : 'Could not search products.',
            );
        }
    };

    const totalLabels = useMemo(
        () => items.reduce((sum, item) => sum + item.quantity, 0),
        [items],
    );
    const labels = useMemo(
        () =>
            items.flatMap((item) =>
                Array.from({ length: item.quantity }, (_, index) => ({
                    key: `${item.product.id}-${index}`,
                    product: item.product,
                })),
            ),
        [items],
    );

    const preview = (): void => {
        setPreviewing(true);
        window.setTimeout(
            () =>
                previewRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                }),
            60,
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 p-4 sm:p-6 print:max-w-none print:p-0">
            <style>{`@media print { @page { size: A4 portrait; margin: 8mm; } .label-sheet { gap: 3mm !important; } .label-card { break-inside: avoid; page-break-inside: avoid; } }`}</style>

            <header className="flex flex-wrap items-end justify-between gap-4 print:hidden">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Print Barcode / Label
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Search a product, set how many labels you need, preview
                        the sheet and print.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-xs">
                        <BarcodeIcon className="size-3.5 text-[#1b5bb5]" />{' '}
                        {totalLabels.toLocaleString()} label
                        {totalLabels === 1 ? '' : 's'}
                    </span>
                    <Button variant="outline" className="h-9 bg-white" asChild>
                        <Link href="/products">
                            <ArrowLeft className="size-4" /> Back to products
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3.5 sm:px-5">
                    <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#1b5bb5]/10 text-[#1b5bb5] ring-1 ring-[#dbe7f5] ring-inset">
                            <ScanBarcode className="size-4" />
                        </span>
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">
                                Find a product
                            </h2>
                            <p className="text-[11px] text-slate-400">
                                Scan a barcode or search by name, code or SKU
                            </p>
                        </div>
                    </div>
                    <span className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-400 sm:inline-flex">
                        Press <Kbd>/</Kbd> to focus
                    </span>
                </div>

                <div className="p-4 sm:p-5">
                    <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-slate-400" />
                        <Input
                            ref={searchRef}
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value);
                                setShowResults(true);
                            }}
                            onFocus={() => setShowResults(true)}
                            onBlur={() =>
                                window.setTimeout(
                                    () => setShowResults(false),
                                    160,
                                )
                            }
                            onKeyDown={(event) => {
                                if (event.key === 'ArrowDown') {
                                    event.preventDefault();
                                    setActiveIndex((index) =>
                                        Math.min(
                                            index + 1,
                                            Math.max(results.length - 1, 0),
                                        ),
                                    );
                                } else if (event.key === 'ArrowUp') {
                                    event.preventDefault();
                                    setActiveIndex((index) =>
                                        Math.max(index - 1, 0),
                                    );
                                } else if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void submitSearch();
                                } else if (event.key === 'Escape') {
                                    setShowResults(false);
                                }
                            }}
                            placeholder="Search product or scan barcode…"
                            aria-label="Search products to print labels"
                            autoFocus
                            className="h-12 rounded-xl border-slate-200 bg-slate-50/70 pr-24 pl-11 text-[15px] shadow-none transition-colors placeholder:text-slate-400 hover:bg-slate-50 focus-visible:border-[#1b5bb5]/40 focus-visible:bg-white focus-visible:ring-[3px] focus-visible:ring-[#1b5bb5]/15"
                        />
                        <div className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center gap-1.5">
                            {searching ? (
                                <Loader2 className="size-4 animate-spin text-slate-400" />
                            ) : query !== '' ? (
                                <button
                                    type="button"
                                    onClick={() => setQuery('')}
                                    aria-label="Clear search"
                                    className="flex size-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-600"
                                >
                                    <X className="size-3.5" />
                                </button>
                            ) : (
                                <span className="hidden sm:inline-flex">
                                    <Kbd>⌘ K</Kbd>
                                </span>
                            )}
                        </div>

                        {query.trim() !== '' && showResults && (
                            <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10">
                                <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2">
                                    <span className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                                        {searching && results.length === 0
                                            ? 'Searching'
                                            : `${results.length} result${results.length === 1 ? '' : 's'}`}
                                    </span>
                                    <span className="hidden items-center gap-1 text-[10px] font-medium text-slate-400 sm:flex">
                                        <Kbd>↑</Kbd>
                                        <Kbd>↓</Kbd>
                                        to navigate
                                    </span>
                                </div>

                                <div className="max-h-80 overflow-auto">
                                    {searching && results.length === 0 ? (
                                        <div className="space-y-1 p-2">
                                            {[0, 1, 2].map((row) => (
                                                <div
                                                    key={row}
                                                    className="flex items-center gap-3 rounded-lg px-2 py-2.5"
                                                >
                                                    <div className="size-9 shrink-0 animate-pulse rounded-lg bg-slate-100" />
                                                    <div className="min-w-0 flex-1 space-y-2">
                                                        <div className="h-3 w-2/5 animate-pulse rounded bg-slate-100" />
                                                        <div className="h-2.5 w-3/5 animate-pulse rounded bg-slate-100/80" />
                                                    </div>
                                                    <div className="h-3 w-14 animate-pulse rounded bg-slate-100" />
                                                </div>
                                            ))}
                                        </div>
                                    ) : results.length === 0 ? (
                                        <div className="px-4 py-10 text-center">
                                            <div className="mx-auto flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                                                <SearchX className="size-4" />
                                            </div>
                                            <p className="mt-2.5 text-sm font-semibold text-slate-700">
                                                No products found
                                            </p>
                                            <p className="mt-0.5 text-xs text-slate-400">
                                                Nothing matched “{query}”. Try a
                                                different name, code or barcode.
                                            </p>
                                        </div>
                                    ) : (
                                        results.map((product, index) => {
                                            const stock = Number(
                                                product.stock_quantity ?? 0,
                                            );
                                            const stockLabel =
                                                stock <= 0
                                                    ? 'Out of stock'
                                                    : `${formatters.qty(stock)} ${product.unit ?? 'in stock'}`;
                                            const stockTone =
                                                stock <= 0
                                                    ? 'bg-rose-50 text-rose-600 ring-rose-200/70'
                                                    : stock <= 5
                                                      ? 'bg-amber-50 text-amber-600 ring-amber-200/70'
                                                      : 'bg-emerald-50 text-emerald-600 ring-emerald-200/70';

                                            return (
                                                <button
                                                    key={product.id}
                                                    type="button"
                                                    onMouseDown={(event) =>
                                                        event.preventDefault()
                                                    }
                                                    onClick={() =>
                                                        addProduct(product)
                                                    }
                                                    onMouseEnter={() =>
                                                        setActiveIndex(index)
                                                    }
                                                    className={cn(
                                                        'group relative flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left transition-colors last:border-b-0',
                                                        index === activeIndex
                                                            ? 'bg-[#f4f8fd]'
                                                            : 'hover:bg-slate-50',
                                                    )}
                                                >
                                                    <span
                                                        className={cn(
                                                            'absolute inset-y-0 left-0 w-0.5 transition-colors',
                                                            index ===
                                                                activeIndex
                                                                ? 'bg-[#1b5bb5]'
                                                                : 'bg-transparent',
                                                        )}
                                                    />
                                                    <span
                                                        className={cn(
                                                            'flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors',
                                                            index ===
                                                                activeIndex
                                                                ? 'border-[#c9dbf1] bg-white text-[#1b5bb5]'
                                                                : 'border-slate-200 bg-slate-50 text-slate-400',
                                                        )}
                                                    >
                                                        <Package className="size-4" />
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-semibold text-slate-900">
                                                            {highlightMatch(
                                                                product.name,
                                                                resultsQuery,
                                                            )}
                                                        </span>
                                                        <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px]">
                                                            <span className="font-mono text-slate-500">
                                                                {highlightMatch(
                                                                    product.code,
                                                                    resultsQuery,
                                                                )}
                                                            </span>
                                                            {product.sku !==
                                                                null && (
                                                                <>
                                                                    <span className="text-slate-300">
                                                                        •
                                                                    </span>
                                                                    <span className="font-mono text-slate-400">
                                                                        {highlightMatch(
                                                                            product.sku,
                                                                            resultsQuery,
                                                                        )}
                                                                    </span>
                                                                </>
                                                            )}
                                                            {product.barcode !==
                                                                null && (
                                                                <>
                                                                    <span className="text-slate-300">
                                                                        •
                                                                    </span>
                                                                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-px font-mono text-slate-500">
                                                                        <BarcodeIcon className="size-2.5" />
                                                                        {highlightMatch(
                                                                            product.barcode,
                                                                            resultsQuery,
                                                                        )}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </span>
                                                    </span>
                                                    <span className="flex shrink-0 flex-col items-end gap-1">
                                                        <span className="font-mono text-sm font-semibold text-slate-900">
                                                            {formatters.money(
                                                                product.price,
                                                            )}
                                                        </span>
                                                        <span
                                                            className={cn(
                                                                'inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-semibold ring-1 ring-inset',
                                                                stockTone,
                                                            )}
                                                        >
                                                            <span className="size-1 rounded-full bg-current" />
                                                            {stockLabel}
                                                        </span>
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'flex size-6 shrink-0 items-center justify-center rounded-full border transition-all',
                                                            index ===
                                                                activeIndex
                                                                ? 'border-[#1b5bb5] bg-[#1b5bb5] text-white shadow-sm'
                                                                : 'border-slate-200 text-slate-300 group-hover:border-slate-300 group-hover:text-slate-400',
                                                        )}
                                                    >
                                                        <Plus className="size-3" />
                                                    </span>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>

                                <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[10px] font-medium text-slate-400">
                                    <span className="flex items-center gap-1.5">
                                        <CornerDownLeft className="size-3" />
                                        Enter to add the selected product
                                    </span>
                                    <span className="hidden sm:inline">
                                        Esc to dismiss
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-end gap-5 border-t border-slate-100 pt-4">
                        <label className="flex flex-col gap-1.5">
                            <span className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                                Label size
                            </span>
                            <select
                                value={labelSize}
                                onChange={(event) =>
                                    setLabelSize(
                                        event.target.value as LabelSizeKey,
                                    )
                                }
                                aria-label="Label size"
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
                            >
                                {(
                                    Object.keys(LABEL_SIZES) as LabelSizeKey[]
                                ).map((key) => (
                                    <option key={key} value={key}>
                                        {LABEL_SIZES[key].label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="flex h-9 items-center gap-2 text-sm text-slate-700">
                            <input
                                type="checkbox"
                                checked={showPrice}
                                onChange={(event) =>
                                    setShowPrice(event.target.checked)
                                }
                                className="size-4 rounded border-slate-300"
                            />
                            Show price
                        </label>
                    </div>
                </div>
            </section>

            <ListCard className="print:hidden">
                <ListCardHeader
                    icon={BarcodeIcon}
                    eyebrow="Labels"
                    title="Selected products"
                    description="Each unit adds one barcode label to the sheet."
                    count={items.length}
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Item name</ListHeadCell>
                        <ListHeadCell>Unit</ListHeadCell>
                        <ListHeadCell>Price</ListHeadCell>
                        <ListHeadCell>Quantity</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Action
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {items.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-12 text-center"
                                >
                                    <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-[#d9e3ee] bg-[#f6f9fc] text-[#1e3a5f]">
                                        <Package className="size-5" />
                                    </div>
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        No products selected
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Search above and pick a product to add
                                        its labels.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            items.map((item) => (
                                <ListRow key={item.product.id}>
                                    <ListCell primary>
                                        <span className="block text-sm font-semibold text-slate-900">
                                            {item.product.name}
                                        </span>
                                        <span className="block font-mono text-[11px] font-normal text-slate-400">
                                            {item.product.code}
                                            {item.product.barcode
                                                ? ` · ${item.product.barcode}`
                                                : ''}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {item.product.unit ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {formatters.money(
                                                item.product.price,
                                            )}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <div className="inline-flex items-center gap-1">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="icon"
                                                className="size-8"
                                                disabled={item.quantity <= 1}
                                                onClick={() =>
                                                    changeQuantity(
                                                        item.product.id,
                                                        item.quantity - 1,
                                                    )
                                                }
                                                aria-label={`Decrease quantity for ${item.product.name}`}
                                            >
                                                <Minus className="size-3.5" />
                                            </Button>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={999}
                                                value={item.quantity}
                                                onChange={(event) =>
                                                    changeQuantity(
                                                        item.product.id,
                                                        Number(
                                                            event.target.value,
                                                        ),
                                                    )
                                                }
                                                aria-label={`Label quantity for ${item.product.name}`}
                                                className="h-8 w-16 text-center font-mono"
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="icon"
                                                className="size-8"
                                                disabled={item.quantity >= 999}
                                                onClick={() =>
                                                    changeQuantity(
                                                        item.product.id,
                                                        item.quantity + 1,
                                                    )
                                                }
                                                aria-label={`Increase quantity for ${item.product.name}`}
                                            >
                                                <Plus className="size-3.5" />
                                            </Button>
                                        </div>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            size="icon"
                                            onClick={() =>
                                                removeItem(item.product.id)
                                            }
                                            aria-label={`Remove ${item.product.name}`}
                                        >
                                            <Trash2 className="size-4" />
                                        </Button>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                            Total labels
                        </span>
                        <span className="text-base font-bold text-slate-900">
                            {totalLabels.toLocaleString()}
                        </span>
                        {items.length > 0 && (
                            <button
                                type="button"
                                onClick={clearItems}
                                className="ml-2 text-xs font-semibold text-slate-400 underline-offset-2 hover:text-red-600 hover:underline"
                            >
                                Clear all
                            </button>
                        )}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            className="h-10 bg-emerald-600 px-6 text-white hover:bg-emerald-700"
                            onClick={preview}
                            disabled={items.length === 0}
                        >
                            Preview
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            className="h-10 bg-white px-6"
                            onClick={() => router.visit('/products')}
                        >
                            Close
                        </Button>
                    </div>
                </ListFooter>
            </ListCard>

            {previewing && items.length > 0 && (
                <section
                    ref={previewRef}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none"
                >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
                        <div>
                            <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                                Preview
                            </p>
                            <h2 className="text-base font-bold text-slate-900">
                                {totalLabels.toLocaleString()} label
                                {totalLabels === 1 ? '' : 's'} ready to print
                            </h2>
                        </div>
                        <Button
                            type="button"
                            className="h-10 bg-[#1b5bb5] px-6 text-white shadow-sm hover:bg-[#164e96]"
                            onClick={() => window.print()}
                        >
                            <Printer className="size-4" /> Print
                        </Button>
                    </div>

                    <div
                        className="label-sheet grid gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 print:gap-[3mm] print:border-0 print:bg-white print:p-0"
                        style={{
                            gridTemplateColumns: `repeat(auto-fill, ${size.widthMm}mm)`,
                        }}
                    >
                        {labels.map((label) => (
                            <div
                                key={label.key}
                                className="label-card flex flex-col overflow-hidden rounded-md border border-slate-200 bg-white px-2 py-1.5 text-center shadow-xs print:shadow-none"
                                style={{ minHeight: `${size.heightMm}mm` }}
                            >
                                <p className="w-full truncate text-[9px] font-bold tracking-[0.08em] text-slate-500 uppercase">
                                    {companyName}
                                </p>
                                <p className="mt-0.5 line-clamp-2 text-[10px] leading-tight font-semibold text-slate-900">
                                    {label.product.name}
                                </p>
                                {showPrice && (
                                    <p className="mt-0.5 text-[10px] leading-tight text-slate-800">
                                        <span className="font-semibold">
                                            Price:
                                        </span>{' '}
                                        {formatters.money(label.product.price)}
                                    </p>
                                )}
                                <div className="mt-1 flex min-h-0 flex-1 items-center justify-center px-1">
                                    <BarcodeSvg
                                        value={
                                            label.product.barcode ??
                                            label.product.code
                                        }
                                        height={size.barcodeHeight}
                                    />
                                </div>
                                <p className="mt-0.5 w-full truncate font-mono text-[9px] tracking-[0.12em] text-slate-700">
                                    {label.product.barcode ??
                                        label.product.code}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </main>
    );
}

PrintLabels.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Print Labels', href: '/products/print-labels' },
    ] satisfies BreadcrumbItem[],
};
