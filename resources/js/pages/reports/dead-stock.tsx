import { Link, router } from '@inertiajs/react';
import { FileDown, Filter, Info, Printer, Search, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { BreadcrumbItem } from '@/types/navigation';

type Option = { id: number; name: string };

type Filters = {
    from: string;
    to: string;
    branch_id: number | null;
    warehouse_id: number | null;
    category_id: number | null;
    brand_id: number | null;
    product_id: number | null;
    inactivity_days: number | null;
    low_turnover_qty: number | null;
    class: string;
    product_status: string;
    never_sold: boolean;
    no_movement: boolean;
    min_stock: number | null;
    min_value: number | null;
    max_value: number | null;
    search: string;
    sort: string;
    grain: string;
};

type Row = {
    stock_level_id: number;
    product_id: number;
    product_name: string;
    sku: string | null;
    code: string | null;
    category: string;
    brand: string;
    unit: string | null;
    branch: string | null;
    warehouse: string | null;
    quantity: number;
    available: number;
    unit_cost: number;
    cost_value: number;
    selling_price: number;
    retail_value: number;
    last_sale: string | null;
    days_since_sale: number | null;
    last_purchase: string | null;
    last_movement: string | null;
    movement_count: number;
    class: string;
    class_label: string;
    product_inactive: boolean;
};

type Props = {
    filters: Filters;
    summary: Record<string, string | number | null>;
    report: {
        data: Row[];
        current_page: number;
        last_page: number;
        total: number;
        from: number | null;
        to: number | null;
    };
    byCategory: { label: string; products: number; locations: number; units: number; cost_value: number; retail_value: number }[];
    byBranch: { label: string; products: number; locations: number; units: number; cost_value: number; retail_value: number }[];
    byWarehouse: { label: string; products: number; locations: number; units: number; cost_value: number; retail_value: number }[];
    branches: Option[];
    warehouses: Option[];
    categories: Option[];
    brands: Option[];
    periods: number[];
    classes: string[];
    classLabels: Record<string, string>;
    defaults: { inactivity_days: number; low_turnover_qty: number };
    canExport: boolean;
};

const selectClass = 'h-9 rounded-md border border-slate-200 bg-white px-3 text-sm';

export default function DeadStockReport({
    filters,
    summary,
    report,
    byCategory,
    byBranch,
    byWarehouse,
    branches,
    warehouses,
    categories,
    brands,
    periods,
    classes,
    classLabels,
    defaults,
    canExport,
}: Props) {
    const { money, number, qty, date } = useFormatters();
    const [search, setSearch] = useState(filters.search ?? '');
    const [inactivityDays, setInactivityDays] = useState(String(filters.inactivity_days ?? defaults.inactivity_days));
    const [minStock, setMinStock] = useState(filters.min_stock?.toString() ?? '');
    const [minValue, setMinValue] = useState(filters.min_value?.toString() ?? '');
    const [maxValue, setMaxValue] = useState(filters.max_value?.toString() ?? '');

    const query = (patch: Record<string, string | number | boolean | undefined> = {}) => ({
        inactivity_days: inactivityDays || undefined,
        low_turnover_qty: filters.low_turnover_qty ?? undefined,
        branch_id: filters.branch_id ?? undefined,
        warehouse_id: filters.warehouse_id ?? undefined,
        category_id: filters.category_id ?? undefined,
        brand_id: filters.brand_id ?? undefined,
        product_id: filters.product_id ?? undefined,
        class: filters.class || undefined,
        product_status: filters.product_status || undefined,
        never_sold: filters.never_sold ? 1 : undefined,
        no_movement: filters.no_movement ? 1 : undefined,
        min_stock: minStock || undefined,
        min_value: minValue || undefined,
        max_value: maxValue || undefined,
        search: search || undefined,
        sort: filters.sort || undefined,
        ...patch,
    });

    const apply = (patch: Record<string, string | number | boolean | undefined> = {}) =>
        router.get('/reports/dead-stock', query(patch), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    /**
     * Explicitly apply every pending edit.
     *
     * The selects and toggles apply the moment they change, but the text
     * and number inputs are only committed on blur. An "Apply filters"
     * action makes the search commit on demand instead of relying on the
     * user clicking out of the field, and gives one obvious way to commit
     * several edits at once.
     */
    const applyFilters = () =>
        router.get(
            '/reports/dead-stock',
            query(),
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const buildUrl = (base: string, page: number) => {
        const params = new URLSearchParams();

        for (const [key, value] of Object.entries(query({ page }))) {
            if (value !== undefined && value !== null && value !== '') {
                params.set(key, String(value));
            }
        }

        return `${base}?${params.toString()}`;
    };

    const exportUrl = () => buildUrl('/reports/dead-stock/export', 1).replace('page=1&', '');

    const reset = () => {
        setSearch('');
        setInactivityDays(String(defaults.inactivity_days));
        setMinStock('');
        setMinValue('');
        setMaxValue('');
        router.get(
            '/reports/dead-stock',
            {},
            { preserveState: false, preserveScroll: false, replace: true },
        );
    };

    const cards: [string, string][] = [
        ['Dead Stock Value', money(summary.cost_value)],
        ['Potential Retail Value', money(summary.retail_value)],
        ['Dead Stock Products', number(summary.products)],
        ['Dead Stock Units', qty(summary.units)],
        ['Never Sold', number(summary.never_sold)],
        ['Not Sold In Period', number(summary.inactive)],
        ['Low Turnover', number(summary.low_turnover)],
        ['Expired Batches', number(summary.expired)],
        ['Discontinued', number(summary.inactive_product)],
        ['Potential Margin', money(summary.potential_margin)],
    ];

    const excluded =
        Number(summary.insufficient_history ?? 0) + Number(summary.zero_stock ?? 0);

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <ShieldAlert className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Dead Stock Report
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Live inventory that is not selling — valued at cost,
                            with retail shown separately.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {canExport && (
                        <Button variant="outline" asChild>
                            <a href={exportUrl()}>
                                <FileDown className="size-4" /> Export CSV
                            </a>
                        </Button>
                    )}
                    <Button variant="outline" onClick={() => window.print()}>
                        <Printer className="size-4" /> Print
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div>
                    <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                        Search
                    </label>
                    <div className="relative min-w-0">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    applyFilters();
                                }
                            }}
                            placeholder="Search by product name, SKU, code or barcode..."
                            title="Search by product name, SKU, code or barcode"
                            className="h-9 pr-9 pl-9"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch('');
                                    applyFilters();
                                }}
                                aria-label="Clear search"
                                className="absolute top-2 right-3 text-slate-400 transition-colors hover:text-slate-600"
                            >
                                <X className="size-4" />
                            </button>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                    <div className="col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Inactivity period
                        </label>
                        <select
                            value={
                                periods.includes(Number(inactivityDays))
                                    ? inactivityDays
                                    : 'custom'
                            }
                            onChange={(event) => {
                                setInactivityDays(event.target.value);
                                apply({
                                    inactivity_days: event.target.value,
                                });
                            }}
                            className={selectClass}
                        >
                            {periods.map((period) => (
                                <option key={period} value={period}>
                                    {period} days
                                </option>
                            ))}
                            <option value="custom">Custom…</option>
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Custom days
                        </label>
                        <Input
                            type="number"
                            min={1}
                            max={3650}
                            value={inactivityDays}
                            onChange={(event) =>
                                setInactivityDays(event.target.value)
                            }
                            onBlur={() => apply()}
                            className="h-9"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Branch
                        </label>
                        <select
                            value={String(filters.branch_id ?? '')}
                            onChange={(event) =>
                                apply({
                                    branch_id: event.target.value
                                        ? Number(event.target.value)
                                        : undefined,
                                })
                            }
                            className={selectClass}
                        >
                            <option value="">All branches</option>
                            {branches.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Warehouse
                        </label>
                        <select
                            value={String(filters.warehouse_id ?? '')}
                            onChange={(event) =>
                                apply({
                                    warehouse_id: event.target.value
                                        ? Number(event.target.value)
                                        : undefined,
                                })
                            }
                            className={selectClass}
                        >
                            <option value="">All warehouses</option>
                            {warehouses.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Category
                        </label>
                        <select
                            value={String(filters.category_id ?? '')}
                            onChange={(event) =>
                                apply({
                                    category_id: event.target.value
                                        ? Number(event.target.value)
                                        : undefined,
                                })
                            }
                            className={selectClass}
                        >
                            <option value="">All categories</option>
                            {categories.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Brand
                        </label>
                        <select
                            value={String(filters.brand_id ?? '')}
                            onChange={(event) =>
                                apply({
                                    brand_id: event.target.value
                                        ? Number(event.target.value)
                                        : undefined,
                                })
                            }
                            className={selectClass}
                        >
                            <option value="">All brands</option>
                            {brands.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Classification
                        </label>
                        <select
                            value={filters.class}
                            onChange={(event) =>
                                apply({
                                    class: event.target.value || undefined,
                                })
                            }
                            className={selectClass}
                        >
                            <option value="">All dead stock</option>
                            {classes.map((value) => (
                                <option key={value} value={value}>
                                    {classLabels[value] ?? value}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Product status
                        </label>
                        <select
                            value={filters.product_status}
                            onChange={(event) =>
                                apply({
                                    product_status:
                                        event.target.value || undefined,
                                })
                            }
                            className={selectClass}
                        >
                            <option value="">Any status</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                            <option value="archived">Archived</option>
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Sort by
                        </label>
                        <select
                            value={filters.sort}
                            onChange={(event) =>
                                apply({ sort: event.target.value })
                            }
                            className={selectClass}
                        >
                            <option value="value_desc">Value (high first)</option>
                            <option value="value_asc">Value (low first)</option>
                            <option value="inactive_desc">Longest inactive</option>
                            <option value="inactive_asc">Shortest inactive</option>
                            <option value="stock_desc">Most units</option>
                            <option value="product">Product name</option>
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Min stock
                        </label>
                        <Input
                            type="number"
                            min={0}
                            step="0.001"
                            value={minStock}
                            onChange={(event) => setMinStock(event.target.value)}
                            onBlur={() => apply()}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    applyFilters();
                                }
                            }}
                            className="h-9"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Min value
                        </label>
                        <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={minValue}
                            onChange={(event) => setMinValue(event.target.value)}
                            onBlur={() => apply()}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    applyFilters();
                                }
                            }}
                            className="h-9"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            Max value
                        </label>
                        <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={maxValue}
                            onChange={(event) => setMaxValue(event.target.value)}
                            onBlur={() => apply()}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    applyFilters();
                                }
                            }}
                            className="h-9"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-3">
                    <label className="flex h-9 cursor-pointer items-center gap-2 text-sm whitespace-nowrap text-slate-600 select-none hover:text-slate-900">
                        <input
                            type="checkbox"
                            checked={filters.never_sold}
                            onChange={(event) =>
                                apply({
                                    never_sold: event.target.checked ? 1 : undefined,
                                })
                            }
                            className="size-4 rounded border-slate-300"
                        />
                        Never sold only
                    </label>

                    <label className="flex h-9 cursor-pointer items-center gap-2 text-sm whitespace-nowrap text-slate-600 select-none hover:text-slate-900">
                        <input
                            type="checkbox"
                            checked={filters.no_movement}
                            onChange={(event) =>
                                apply({
                                    no_movement: event.target.checked ? 1 : undefined,
                                })
                            }
                            className="size-4 rounded border-slate-300"
                        />
                        No stock movement at all
                    </label>

                    <Button
                        variant="ghost"
                        size="sm"
                        className="ml-auto h-9"
                        onClick={reset}
                    >
                        <X className="size-4" /> Reset filters
                    </Button>

                    <Button size="sm" className="h-9" onClick={applyFilters}>
                        <Filter className="size-4" /> Apply filters
                    </Button>
                </div>
            </section>

            <section className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                    Valued at weighted average cost, the same basis as the
                    inventory module. Retail value is what the stock would
                    fetch if it sold — it is not revenue and not profit.
                    {excluded > 0 && (
                        <>
                            {' '}
                            {number(summary.insufficient_history)} product(s)
                            with insufficient history and{' '}
                            {number(summary.zero_stock)} with no stock are
                            excluded from every value total.
                        </>
                    )}
                </p>
            </section>

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {cards.map(([label, value]) => (
                    <Card key={label}>
                        <CardContent className="py-3">
                            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                                {label}
                            </p>
                            <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                                {value}
                            </p>
                        </CardContent>
                    </Card>
                ))}
            </section>

            <div className="grid items-start gap-4 xl:grid-cols-3">
                <ReportTable
                    title="Value by Category"
                    head={['Category', 'Products', 'Units', 'Cost Value']}
                    rows={byCategory.map((row) => [
                        row.label,
                        number(row.products),
                        qty(row.units),
                        money(row.cost_value),
                    ])}
                    empty="No dead stock in this period."
                />

                <ReportTable
                    title="Value by Branch"
                    head={['Branch', 'Products', 'Units', 'Cost Value']}
                    rows={byBranch.map((row) => [
                        row.label,
                        number(row.products),
                        qty(row.units),
                        money(row.cost_value),
                    ])}
                    empty="No dead stock in this period."
                />

                <ReportTable
                    title="Value by Warehouse"
                    head={['Warehouse', 'Products', 'Units', 'Cost Value']}
                    rows={byWarehouse.map((row) => [
                        row.label,
                        number(row.products),
                        qty(row.units),
                        money(row.cost_value),
                    ])}
                    empty="No dead stock in this period."
                />
            </div>

            <ListCard>
                <ListCardHeader
                    icon={ShieldAlert}
                    eyebrow="Dead Stock"
                    title="Dead Stock Lines"
                    count={report.total}
                    description="One row per product and stock location"
                />
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>SKU</ListHeadCell>
                        <ListHeadCell>Category</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell className="text-right">Stock</ListHeadCell>
                        <ListHeadCell className="text-right">Unit Cost</ListHeadCell>
                        <ListHeadCell className="text-right">Cost Value</ListHeadCell>
                        <ListHeadCell className="text-right">Retail Value</ListHeadCell>
                        <ListHeadCell>Last Sale</ListHeadCell>
                        <ListHeadCell className="text-right">Days Idle</ListHeadCell>
                        <ListHeadCell>Classification</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {report.data.length === 0 ? (
                            <tr>
                                <td colSpan={11} className="px-5 py-8 text-center">
                                    <p className="text-sm font-semibold text-slate-800">
                                        No dead stock found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Nothing has been sitting still for
                                        longer than {filters.inactivity_days}{' '}
                                        days. Try a longer period.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            report.data.map((row) => (
                                <ListRow key={row.stock_level_id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/products/${row.product_id}`}
                                            className="hover:underline"
                                        >
                                            {row.product_name}
                                        </Link>
                                    </ListCell>
                                    <ListCell>{row.sku ?? '—'}</ListCell>
                                    <ListCell>{row.category}</ListCell>
                                    <ListCell>
                                        {row.warehouse ?? '—'}
                                        {row.branch ? (
                                            <span className="block text-xs text-slate-400">
                                                {row.branch}
                                            </span>
                                        ) : null}
                                    </ListCell>
                                    <ListCell>{qty(row.quantity)}</ListCell>
                                    <ListCell>{money(row.unit_cost)}</ListCell>
                                    <ListCell>{money(row.cost_value)}</ListCell>
                                    <ListCell>
                                        {money(row.retail_value)}
                                    </ListCell>
                                    <ListCell>
                                        {row.last_sale
                                            ? date(row.last_sale)
                                            : 'Never sold'}
                                    </ListCell>
                                    <ListCell>
                                        {row.days_since_sale ?? '—'}
                                    </ListCell>
                                    <ListCell>{row.class_label}</ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>

                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {report.data.length} of{' '}
                        {number(report.total)} lines
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                report.current_page > 1
                                    ? buildUrl(
                                          '/reports/dead-stock',
                                          report.current_page - 1,
                                      )
                                    : null
                            }
                        >
                            Prev
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {report.current_page} of {report.last_page}
                        </span>
                        <Page
                            href={
                                report.current_page < report.last_page
                                    ? buildUrl(
                                          '/reports/dead-stock',
                                          report.current_page + 1,
                                      )
                                    : null
                            }
                        >
                            Next
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
        </main>
    );
}

DeadStockReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/dead-stock' },
        { title: 'Dead Stock', href: '/reports/dead-stock' },
    ] satisfies BreadcrumbItem[],
};

function ReportTable({
    title,
    head,
    rows,
    empty,
}: {
    title: string;
    head: string[];
    rows: string[][];
    empty: string;
}) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                        {empty}
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                                    {head.map((cell, index) => (
                                        <th
                                            key={cell}
                                            className={`py-2 pr-3 font-medium ${index > 0 ? 'text-right' : ''}`}
                                        >
                                            {cell}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, index) => (
                                    <tr
                                        key={index}
                                        className="border-b border-slate-50 last:border-0"
                                    >
                                        {row.map((cell, cellIndex) => (
                                            <td
                                                key={cellIndex}
                                                className={`py-2 pr-3 ${cellIndex > 0 ? 'text-right font-mono' : ''}`}
                                            >
                                                {cell}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function Page({ href, children }: { href: string | null; children: React.ReactNode }) {
    return href ? (
        <Button variant="outline" size="sm" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="sm" disabled>
            {children}
        </Button>
    );
}
