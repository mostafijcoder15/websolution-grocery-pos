import { Link, router } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Download,
    ExternalLink,
    Play,
    Printer,
    RotateCcw,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    ListBody,
    ListCard,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
    StatusDot,
} from '@/components/ui/list-card';
import type { Paginated } from '@/types/company';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';

type DeadStockReport = {
    id: number;
    report_date: string;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    batch_id: number | null;
    batch?: { id: number; batch_no: string } | null;
    warehouse_id: number;
    warehouse?: {
        id: number;
        name: string;
        branch?: { id: number; name: string } | null;
    } | null;
    last_sold_date: string | null;
    days_since_sale: number | null;
    current_stock: string | number | null;
    stock_value: string | number | null;
    status: 'slow_moving' | 'obsolete' | 'expired' | string;
    action_taken: string | null;
    resolved_by: number | null;
    resolvedBy?: { id: number; name: string } | null;
};

type DeadStockFilters = {
    search: string | null;
    status: string | null;
    warehouse: string | null;
    branch: string | null;
    category: string | null;
    brand: string | null;
    resolution: string | null;
    sort: string | null;
    per_page: number | null;
};

type DeadStockSummary = {
    open: number;
    slow: number;
    obsolete: number;
    expired: number;
    never_sold: number;
    open_value: string | number;
    open_qty: string | number;
};

type NamedOption = { id: number; name: string };

function qty(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 3,
    });
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

function statusLabel(status: string): string {
    if (status === 'slow_moving') return 'Slow moving';
    if (status === 'obsolete') return 'Obsolete';
    if (status === 'never_sold') return 'Never sold';
    return 'Expired';
}

function statusState(status: string): { dot: string; text: string } {
    if (status === 'expired')
        return { dot: 'bg-red-500', text: 'text-red-700' };
    if (status === 'obsolete')
        return { dot: 'bg-amber-500', text: 'text-amber-700' };
    if (status === 'never_sold')
        return { dot: 'bg-purple-500', text: 'text-purple-700' };
    return { dot: 'bg-sky-500', text: 'text-sky-700' };
}

function Select({
    value,
    onChange,
    options,
    ariaLabel,
}: {
    value: string;
    onChange: (value: string) => void;
    options: [string, string][];
    ariaLabel: string;
}) {
    return (
        <select
            aria-label={ariaLabel}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="border-input h-9 rounded-md border bg-white px-3 text-sm outline-none"
        >
            {options.map(([optionValue, label]) => (
                <option key={optionValue} value={optionValue}>
                    {label}
                </option>
            ))}
        </select>
    );
}

function Page({
    href,
    children,
}: {
    href: string | null;
    children: React.ReactNode;
}) {
    return href ? (
        <Button variant="outline" size="icon" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="icon" disabled>
            {children}
        </Button>
    );
}

function Summary({ label, value }: { label: string; value: string | number }) {
    const display =
        typeof value === 'number'
            ? value.toLocaleString()
            : Number(value).toLocaleString('en-US', {
                  maximumFractionDigits: 2,
              });
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {display}
            </span>
        </div>
    );
}

export default function Index({
    reports,
    filters,
    summary,
    warehouseOptions,
    branchOptions,
    categoryOptions,
    brandOptions,
    canGenerate,
    canResolve,
    canExport,
}: {
    reports: Paginated<DeadStockReport>;
    filters: DeadStockFilters;
    summary: DeadStockSummary;
    warehouseOptions: WarehouseOption[];
    branchOptions: NamedOption[];
    categoryOptions: NamedOption[];
    brandOptions: NamedOption[];
    canGenerate: boolean;
    canResolve: boolean;
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [showGenerate, setShowGenerate] = useState(false);
    const [slowDays, setSlowDays] = useState('30');
    const [obsoleteDays, setObsoleteDays] = useState('90');
    const [resolving, setResolving] = useState<DeadStockReport | null>(null);
    const [actionTaken, setActionTaken] = useState('');
    const [busy, setBusy] = useState(false);

    const apply = (patch: Record<string, string | number | undefined>) =>
        router.get(
            '/inventory/dead-stock',
            {
                ...filters,
                search: search || undefined,
                ...patch,
                page: undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) apply({});
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);
    const hasActiveFilters = Boolean(
        filters.search ||
        filters.status ||
        filters.warehouse ||
        filters.branch ||
        filters.category ||
        filters.brand ||
        filters.resolution,
    );
    const resetFilters = (): void => {
        setSearch('');
        router.get(
            '/inventory/dead-stock',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };
    const exportHref = `/inventory/dead-stock/export?${new URLSearchParams(
        Object.entries({ ...filters, search })
            .filter(
                ([, value]) =>
                    value !== null && value !== undefined && value !== '',
            )
            .map(([key, value]) => [key, String(value)]),
    ).toString()}`;
    const applyPreset = (obsolete: number): void => {
        setObsoleteDays(String(obsolete));
        setSlowDays(String(Math.max(7, Math.round(obsolete / 3))));
    };
    const pageHref = (page: number) =>
        `/inventory/dead-stock?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;

    const submitGenerate = (): void => {
        setBusy(true);
        router.post(
            '/inventory/dead-stock/generate',
            { slow_days: slowDays, obsolete_days: obsoleteDays },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowGenerate(false);
                    toast.success('Dead stock snapshot generated.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Report could not be generated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const submitResolve = (): void => {
        if (!resolving) return;
        setBusy(true);
        router.patch(
            `/inventory/dead-stock/${resolving.id}/resolve`,
            { action_taken: actionTaken },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setResolving(null);
                    setActionTaken('');
                    toast.success('Clearance action recorded.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Action could not be recorded.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Inventory
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Dead Stock
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Slow-moving, obsolete and expired lines with locked
                        capital. Generate a snapshot, then clear or write off.
                    </p>
                </div>
                <div className="flex gap-2">
                    {canExport && (
                        <Button size="sm" variant="outline" asChild>
                            <a href={exportHref}>
                                <Download className="size-4" /> Export CSV
                            </a>
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => window.print()}
                    >
                        <Printer className="size-4" /> Print
                    </Button>
                    {canGenerate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            onClick={() => setShowGenerate(true)}
                        >
                            <Play className="size-4" /> Generate Report
                        </Button>
                    )}
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Summary label="Open Lines" value={summary.open} />
                <Summary label="Slow Moving" value={summary.slow} />
                <Summary label="Obsolete" value={summary.obsolete} />
                <Summary label="Never Sold" value={summary.never_sold} />
                <Summary label="Expired" value={summary.expired} />
                <Summary label="Locked Value" value={summary.open_value} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row">
                    <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search product, code or SKU..."
                            className="h-9 pl-9"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                className="absolute top-2 right-3 text-slate-400"
                                aria-label="Clear search"
                            >
                                <X className="size-4" />
                            </button>
                        )}
                    </div>
                    <Select
                        ariaLabel="Status filter"
                        value={filters.status ?? ''}
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        options={[
                            ['', 'All statuses'],
                            ['slow_moving', 'Slow moving'],
                            ['obsolete', 'Obsolete'],
                            ['never_sold', 'Never sold'],
                            ['expired', 'Expired'],
                        ]}
                    />
                    <Select
                        ariaLabel="Resolution filter"
                        value={filters.resolution ?? ''}
                        onChange={(value) =>
                            apply({ resolution: value || undefined })
                        }
                        options={[
                            ['', 'Open + resolved'],
                            ['open', 'Open'],
                            ['resolved', 'Resolved'],
                        ]}
                    />
                    <Select
                        ariaLabel="Sorting"
                        value={filters.sort ?? ''}
                        onChange={(value) =>
                            apply({ sort: value || undefined })
                        }
                        options={[
                            ['', 'Most inactive'],
                            ['inactive_asc', 'Least inactive'],
                            ['value_desc', 'Highest value'],
                            ['value_asc', 'Lowest value'],
                            ['product', 'Product name'],
                        ]}
                    />
                    <Select
                        ariaLabel="Rows per page"
                        value={String(filters.per_page ?? 15)}
                        onChange={(value) => apply({ per_page: Number(value) })}
                        options={[
                            ['15', '15 / page'],
                            ['25', '25 / page'],
                            ['50', '50 / page'],
                            ['100', '100 / page'],
                        ]}
                    />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <Select
                        ariaLabel="Warehouse filter"
                        value={filters.warehouse ?? ''}
                        onChange={(value) =>
                            apply({ warehouse: value || undefined })
                        }
                        options={[
                            ['', 'All warehouses'],
                            ...warehouseOptions.map(
                                (warehouse): [string, string] => [
                                    String(warehouse.id),
                                    warehouse.name,
                                ],
                            ),
                        ]}
                    />
                    <Select
                        ariaLabel="Branch filter"
                        value={filters.branch ?? ''}
                        onChange={(value) =>
                            apply({ branch: value || undefined })
                        }
                        options={[
                            ['', 'All branches'],
                            ...branchOptions.map((branch): [string, string] => [
                                String(branch.id),
                                branch.name,
                            ]),
                        ]}
                    />
                    <Select
                        ariaLabel="Category filter"
                        value={filters.category ?? ''}
                        onChange={(value) =>
                            apply({ category: value || undefined })
                        }
                        options={[
                            ['', 'All categories'],
                            ...categoryOptions.map(
                                (category): [string, string] => [
                                    String(category.id),
                                    category.name,
                                ],
                            ),
                        ]}
                    />
                    <Select
                        ariaLabel="Brand filter"
                        value={filters.brand ?? ''}
                        onChange={(value) =>
                            apply({ brand: value || undefined })
                        }
                        options={[
                            ['', 'All brands'],
                            ...brandOptions.map((brand): [string, string] => [
                                String(brand.id),
                                brand.name,
                            ]),
                        ]}
                    />
                    {hasActiveFilters && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={resetFilters}
                        >
                            <RotateCcw className="size-4" /> Reset filters
                        </Button>
                    )}
                </div>
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>Batch</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Last Sold</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Stock
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Value
                        </ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Resolution</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {reports.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No dead stock found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {hasActiveFilters
                                            ? 'No inventory matches the selected inactivity criteria.'
                                            : 'No inventory currently meets the inactivity criteria. Generate a snapshot to detect slow-moving stock.'}
                                    </p>
                                    {hasActiveFilters && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="mt-3"
                                            onClick={resetFilters}
                                        >
                                            <RotateCcw className="size-4" />{' '}
                                            Reset filters
                                        </Button>
                                    )}
                                </td>
                            </tr>
                        ) : (
                            reports.data.map((report: DeadStockReport) => {
                                const state = statusState(report.status);
                                const resolved = report.resolved_by !== null;
                                return (
                                    <ListRow key={report.id}>
                                        <ListCell primary>
                                            <span className="font-medium text-slate-900">
                                                {report.product?.name ??
                                                    `#${report.product_id}`}
                                            </span>
                                            {report.product?.code && (
                                                <code className="block text-xs text-slate-400">
                                                    {report.product.code}
                                                </code>
                                            )}
                                            <span className="block text-xs text-slate-400">
                                                reported{' '}
                                                {formatDate(report.report_date)}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono text-xs">
                                                {report.batch?.batch_no ?? '—'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {report.warehouse?.name ?? '—'}
                                            <span className="block text-xs text-slate-400">
                                                {report.warehouse?.branch
                                                    ?.name ?? ''}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {formatDate(report.last_sold_date)}
                                            <span className="block text-xs text-slate-400">
                                                {report.days_since_sale !== null
                                                    ? `${report.days_since_sale}d ago`
                                                    : 'never sold'}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono font-medium">
                                                {qty(report.current_stock)}
                                            </span>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="font-mono">
                                                {money(report.stock_value)}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={state.dot}
                                                textClassName={state.text}
                                            >
                                                {statusLabel(report.status)}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell>
                                            {resolved ? (
                                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                                    <CheckCircle2 className="size-3.5" />
                                                    {report.resolvedBy?.name ??
                                                        'Resolved'}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-400">
                                                    Open
                                                </span>
                                            )}
                                            {report.action_taken && (
                                                <span className="block max-w-48 truncate text-xs text-slate-500">
                                                    {report.action_taken}
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span className="flex justify-end gap-1.5">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/inventory/dead-stock/${report.id}`}
                                                    >
                                                        <ExternalLink className="size-3.5" />{' '}
                                                        View
                                                    </Link>
                                                </Button>
                                                {canResolve && !resolved && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8"
                                                        onClick={() => {
                                                            setResolving(
                                                                report,
                                                            );
                                                            setActionTaken('');
                                                        }}
                                                    >
                                                        Resolve
                                                    </Button>
                                                )}
                                            </span>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {reports.data.length} of{' '}
                        {reports.total.toLocaleString()} lines
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                reports.current_page > 1
                                    ? pageHref(reports.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {reports.current_page} of {reports.last_page}
                        </span>
                        <Page
                            href={
                                reports.current_page < reports.last_page
                                    ? pageHref(reports.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>

            <Dialog open={showGenerate} onOpenChange={setShowGenerate}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Generate Dead Stock Report</DialogTitle>
                        <DialogDescription>
                            Scans live stock with quantity on hand. Stock that
                            never sold is flagged never sold; idle lines past
                            the slow threshold are slow-moving, past the
                            obsolete threshold obsolete; expired batches are
                            always flagged. Re-running today refreshes instead
                            of duplicating.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex flex-wrap gap-1.5">
                        {[
                            ['30 days', 30],
                            ['60 days', 60],
                            ['90 days', 90],
                            ['180 days', 180],
                            ['365 days', 365],
                        ].map(([label, obsolete]) => (
                            <button
                                key={label as string}
                                type="button"
                                onClick={() => applyPreset(obsolete as number)}
                                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                    obsoleteDays === String(obsolete)
                                        ? 'bg-[#1b5bb5] text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                            >
                                {label as string}
                            </button>
                        ))}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="slow-days">
                                Slow-moving after (days)
                            </Label>
                            <Input
                                id="slow-days"
                                inputMode="numeric"
                                value={slowDays}
                                onChange={(event) =>
                                    setSlowDays(event.target.value)
                                }
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="obsolete-days">
                                Obsolete after (days)
                            </Label>
                            <Input
                                id="obsolete-days"
                                inputMode="numeric"
                                value={obsoleteDays}
                                onChange={(event) =>
                                    setObsoleteDays(event.target.value)
                                }
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowGenerate(false)}
                            disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button onClick={submitGenerate} disabled={busy}>
                            {busy ? 'Scanning...' : 'Run Snapshot'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={resolving !== null}
                onOpenChange={(open) => {
                    if (!open) setResolving(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Resolve Dead Stock</DialogTitle>
                        <DialogDescription>
                            Record what was done — discounted sale, transfer,
                            write-off or vendor return.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="action-taken">Action taken</Label>
                        <textarea
                            id="action-taken"
                            value={actionTaken}
                            onChange={(event) =>
                                setActionTaken(event.target.value)
                            }
                            rows={3}
                            maxLength={2000}
                            placeholder="e.g. 20% clearance, moved 15 units to outlet"
                            className="border-input min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm outline-none"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setResolving(null)}
                            disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button onClick={submitResolve} disabled={busy}>
                            {busy ? 'Saving...' : 'Save Resolution'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Dead Stock', href: '/inventory/dead-stock' },
    ] satisfies BreadcrumbItem[],
};
