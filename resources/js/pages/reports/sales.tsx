import { Head, router } from "@inertiajs/react";
import {
    ArrowDownRight,
    ArrowUpRight,
    BarChart3,
    Info,
    Minus,
    Package,
    Printer,
    ReceiptText,
    RotateCcw,
    ShoppingBag,
    Sparkles,
    Store,
    TrendingUp,
    Users,
    Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import {
    ChartCard,
    ChartEmpty,
    LineAreaChart,
    MiniSparkline,
    RangeTabs,
} from "@/components/dashboard/charts";
import type { LineSeries } from "@/components/dashboard/charts";
import { DatePicker } from "@/components/date-picker";
import { FilterField, filterFieldClass } from "@/components/reports/filter-field";
import {
    InitialsAvatar,
    PaymentDonut,
    RankBadge,
    ShareBar,
} from "@/components/reports/sales-visuals";
import type { DonutSlice } from "@/components/reports/sales-visuals";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useFormatters } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BreadcrumbItem } from "@/types/navigation";

type Option = { id: number; name: string };

type Filters = {
    from: string;
    to: string;
    branch_id: number | null;
    cashier_id: number | null;
    payment_status: string;
    grain: string;
    warehouse_id?: number | null;
    customer_id?: number | null;
    product_id?: number | null;
    channel?: string;
};

type Summary = {
    orders: number;
    lines: number;
    items_sold: number;
    gross_sales: string;
    discount: string;
    tax: string;
    net_sales: string;
    paid: string;
    due: string;
    returns_count: number;
    returns_amount: string;
    refunded: string;
    net_revenue: string;
};

type TrendRow = {
    period: string;
    orders: number;
    net: string;
    paid: string;
    due: string;
};

type PreviousPeriod = {
    from: string;
    to: string;
    length: number;
    summary: Summary;
};

type ProductRow = {
    product_id: number;
    product_name: string;
    sku?: string | null;
    qty: number;
    net: string;
    discount: string;
    tax: string;
};

type CategoryRow = { category: string; qty: number; net: string };

type CustomerRow = {
    customer: string;
    orders: number;
    net: string;
    paid: string;
    due: string;
};

type CashierRow = {
    cashier: string;
    orders: number;
    net: string;
    discount: string;
};

type BranchRow = {
    branch: string;
    orders: number;
    net: string;
    paid: string;
    due: string;
};

type PaymentMethodRow = { method: string; payments: number; amount: string };

type ReturnsSummary = {
    count: number;
    qty: number;
    amount: string;
    refunded: string;
    by_reason: { reason: string; count: number; amount: string }[];
};

type Props = {
    filters: Filters;
    summary: Summary;
    previous: PreviousPeriod | null;
    trend: TrendRow[];
    byProduct: ProductRow[];
    byCategory: CategoryRow[];
    byCustomer: CustomerRow[];
    byCashier: CashierRow[];
    byBranch: BranchRow[];
    byPaymentMethod: PaymentMethodRow[];
    returns: ReturnsSummary;
    branches: Option[];
    cashiers: Option[];
};

type DatePreset = { label: string; from: string; to: string };

const PAYMENT_COLORS = ["#1b5bb5", "#0f9f6e", "#0284c7", "#d97706", "#7c3aed", "#e11d48"];

const GRAIN_OPTIONS: { label: string; value: string }[] = [
    { label: "Daily", value: "day" },
    { label: "Weekly", value: "week" },
    { label: "Monthly", value: "month" },
];

const PAYMENT_STATUS_OPTIONS: { label: string; value: string }[] = [
    { label: "Any payment status", value: "" },
    { label: "Paid", value: "paid" },
    { label: "Partial", value: "partial" },
    { label: "Unpaid", value: "unpaid" },
    { label: "Overpaid", value: "overpaid" },
];

const GRAIN_NOUN: Record<string, string> = {
    day: "day",
    week: "week",
    month: "month",
};

const DAY_MS = 86_400_000;

function toIsoDate(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");

    return year + "-" + month + "-" + day;
}

function buildPresets(): DatePreset[] {
    const now = new Date();
    const today = toIsoDate(now);

    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 6);

    const month30 = new Date(now);
    month30.setDate(now.getDate() - 29);

    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);

    return [
        { label: "Today", from: today, to: today },
        { label: "7D", from: toIsoDate(weekStart), to: today },
        { label: "30D", from: toIsoDate(month30), to: today },
        { label: "This month", from: toIsoDate(monthStart), to: today },
        {
            label: "Last month",
            from: toIsoDate(lastMonthStart),
            to: toIsoDate(lastMonthEnd),
        },
    ];
}

function daysBetween(from: string, to: string): number {
    const start = Date.parse(from + "T00:00:00Z");
    const end = Date.parse(to + "T00:00:00Z");

    if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
        return 1;
    }

    return Math.round((end - start) / DAY_MS) + 1;
}

function parsePeriod(period: string): Date | null {
    const [year, month, day] = period.split("-").map(Number);

    if (!year || !month) {
        return null;
    }

    return new Date(Date.UTC(year, month - 1, day ?? 1));
}

function periodLabel(period: string, grain: string, locale: string, long: boolean): string {
    const parsed = parsePeriod(period);

    if (!parsed) {
        return period;
    }

    if (grain === "month") {
        return new Intl.DateTimeFormat(locale, {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
        }).format(parsed);
    }

    return new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "short",
        ...(long ? { year: "numeric" } : {}),
        timeZone: "UTC",
    }).format(parsed);
}

function tooltipLabel(period: string, grain: string, locale: string): string {
    const label = periodLabel(period, grain, locale, true);

    return grain === "week" ? "Week of " + label : label;
}

function relativeChange(current: number, previous?: number | null): number | null {
    if (previous === undefined || previous === null || previous === 0) {
        return null;
    }

    return ((current - previous) / Math.abs(previous)) * 100;
}

function ratio(value: number): string {
    return value.toFixed(1) + "%";
}

function titleCase(value: string): string {
    return value.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function DeltaBadge({
    change,
    invert = false,
    className,
}: {
    change: number | null;
    invert?: boolean;
    className?: string;
}) {
    if (change === null) {
        return (
            <span className={cn("text-[11px] font-medium text-slate-400", className)}>
                No prior data
            </span>
        );
    }

    const flat = Math.abs(change) < 0.05;
    const good = invert ? change < 0 : change > 0;
    const Icon = flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;

    return (
        <span
            className={cn(
                "inline-flex items-center gap-1 text-[11px] font-semibold",
                flat ? "text-slate-400" : good ? "text-emerald-600" : "text-rose-600",
                className,
            )}
        >
            <Icon className="size-3.5" />
            {Math.abs(change).toFixed(1)}%
            <span className="font-normal text-slate-400">vs prev.</span>
        </span>
    );
}

function KpiTile({
    label,
    value,
    sub,
    icon: Icon,
    iconClass,
    delta,
    invert,
    emphasize = false,
}: {
    label: string;
    value: string;
    sub: string;
    icon: LucideIcon;
    iconClass: string;
    delta?: number | null;
    invert?: boolean;
    emphasize?: boolean;
}) {
    return (
        <Card className="gap-0 overflow-hidden py-0 shadow-sm print:break-inside-avoid">
            <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                        {label}
                    </p>
                    <span
                        className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg",
                            iconClass,
                        )}
                    >
                        <Icon className="size-4" />
                    </span>
                </div>
                <div>
                    <p
                        className={cn(
                            "truncate font-mono text-xl font-bold tracking-tight text-slate-900",
                            emphasize && "text-amber-700",
                        )}
                    >
                        {value}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{sub}</p>
                    {delta !== undefined && (
                        <DeltaBadge change={delta} invert={invert} className="mt-1.5" />
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

function BridgeCell({ label, value, tone }: { label: string; value: string; tone?: string }) {
    return (
        <div className="bg-white px-4 py-3">
            <p className="truncate text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                {label}
            </p>
            <p
                className={cn(
                    "mt-0.5 truncate font-mono text-[15px] font-bold",
                    tone ?? "text-slate-900",
                )}
            >
                {value}
            </p>
        </div>
    );
}

function PulseItem({
    label,
    value,
    suffix,
    tone = "normal",
}: {
    label: string;
    value: string;
    suffix: string;
    tone?: "normal" | "warn" | "bad";
}) {
    return (
        <p className="text-[13px] text-slate-500 sm:border-l sm:border-slate-200 sm:pl-5">
            {label}{" "}
            <span
                className={cn(
                    "font-mono font-bold",
                    tone === "bad" && "text-rose-600",
                    tone === "warn" && "text-amber-700",
                    tone === "normal" && "text-slate-900",
                )}
            >
                {value}
            </span>{" "}
            {suffix}
        </p>
    );
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: string }) {
    return (
        <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5">
            <p className="text-[10px] font-semibold tracking-[0.1em] text-slate-400 uppercase">
                {label}
            </p>
            <p
                className={cn(
                    "mt-0.5 truncate font-mono text-[13px] font-bold",
                    tone ?? "text-slate-900",
                )}
            >
                {value}
            </p>
        </div>
    );
}

export default function SalesReport({
    filters,
    summary,
    previous,
    trend,
    byProduct,
    byCategory,
    byCustomer,
    byCashier,
    byBranch,
    byPaymentMethod,
    returns,
    branches,
    cashiers,
}: Props) {
    const { money, number, qty, date, context } = useFormatters();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const presets = useMemo(() => buildPresets(), []);

    const apply = (patch: Record<string, string | number | undefined> = {}) => {
        router.get(
            "/reports/sales",
            {
                from: from || undefined,
                to: to || undefined,
                branch_id: filters.branch_id ?? undefined,
                cashier_id: filters.cashier_id ?? undefined,
                payment_status: filters.payment_status || undefined,
                grain: filters.grain,
                warehouse_id: filters.warehouse_id ?? undefined,
                customer_id: filters.customer_id ?? undefined,
                product_id: filters.product_id ?? undefined,
                channel: filters.channel || undefined,
                ...patch,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const choosePreset = (preset: DatePreset) => {
        setFrom(preset.from);
        setTo(preset.to);
        apply({ from: preset.from, to: preset.to });
    };

    const resetFilters = () => {
        setFrom("");
        setTo("");
        router.get(
            "/reports/sales",
            {},
            {
                preserveState: false,
                preserveScroll: false,
                replace: true,
            },
        );
    };

    const days = daysBetween(filters.from, filters.to);
    const activePreset = presets.find(
        (preset) => preset.from === filters.from && preset.to === filters.to,
    );
    const activeBranch =
        branches.find((branch) => branch.id === filters.branch_id)?.name ?? "All branches";
    const activeCashier = filters.cashier_id
        ? cashiers.find((cashier) => cashier.id === filters.cashier_id)?.name
        : null;

    const previousSummary = previous?.summary ?? null;
    const currentAverageTicket =
        summary.orders > 0 ? Number(summary.net_sales) / summary.orders : 0;
    const previousAverageTicket =
        previousSummary && previousSummary.orders > 0
            ? Number(previousSummary.net_sales) / previousSummary.orders
            : null;

    const netRevenueDelta = relativeChange(
        Number(summary.net_revenue),
        previousSummary ? Number(previousSummary.net_revenue) : null,
    );
    const ordersDelta = relativeChange(summary.orders, previousSummary?.orders);
    const averageTicketDelta = relativeChange(currentAverageTicket, previousAverageTicket);
    const itemsSoldDelta = relativeChange(summary.items_sold, previousSummary?.items_sold);
    const dueDelta = relativeChange(
        Number(summary.due),
        previousSummary ? Number(previousSummary.due) : null,
    );

    const grossSales = Number(summary.gross_sales);
    const netSales = Number(summary.net_sales);
    const dueAmount = Number(summary.due);
    const discountRate = grossSales > 0 ? (Number(summary.discount) / grossSales) * 100 : 0;
    const returnRate = netSales > 0 ? (Number(returns.amount) / netSales) * 100 : 0;
    const dueShare = netSales > 0 ? (dueAmount / netSales) * 100 : 0;
    const itemsPerOrder = summary.orders > 0 ? summary.items_sold / summary.orders : 0;

    const grainNoun = GRAIN_NOUN[filters.grain] ?? "day";
    const trendSeries: LineSeries[] = [
        {
            key: "net",
            label: "Net sales",
            color: "#1e3a5f",
            values: trend.map((row) => Number(row.net)),
        },
        {
            key: "paid",
            label: "Collected",
            color: "#0f9f6e",
            values: trend.map((row) => Number(row.paid)),
        },
    ];
    const bestPeriod =
        trend.length > 0
            ? trend.reduce((best, row) => (Number(row.net) > Number(best.net) ? row : best))
            : null;
    const averagePerPeriod = trend.length > 0 ? netSales / trend.length : 0;
    const netSparkline = trend.map((row) => Number(row.net));

    const paymentSlices: DonutSlice[] = [...byPaymentMethod]
        .filter((row) => Number(row.amount) > 0)
        .sort((left, right) => Number(right.amount) - Number(left.amount))
        .map((row, index) => ({
            key: row.method,
            label: titleCase(row.method),
            value: Number(row.amount),
            color: PAYMENT_COLORS[index % PAYMENT_COLORS.length] ?? "#1b5bb5",
            meta: number(row.payments) + " payments",
        }));
    const paymentsTotal = paymentSlices.reduce((carry, slice) => carry + slice.value, 0);

    const maxProductNet = Math.max(1, ...byProduct.map((row) => Number(row.net)));
    const maxCategoryNet = Math.max(1, ...byCategory.map((row) => Number(row.net)));
    const maxBranchNet = Math.max(1, ...byBranch.map((row) => Number(row.net)));
    const maxCashierNet = Math.max(1, ...byCashier.map((row) => Number(row.net)));
    const maxReasonAmount = Math.max(1, ...returns.by_reason.map((row) => Number(row.amount)));

    const hasActivity = summary.orders > 0 || returns.count > 0;

    return (
        <>
            <Head title="Sales Report" />

            <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6 print:gap-3 print:p-0">
                <header className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="relative flex flex-wrap items-start justify-between gap-4 px-5 py-5">
                        <div className="pointer-events-none absolute -top-24 -right-16 size-56 rounded-full bg-[#1b5bb5]/5 blur-2xl print:hidden" />

                        <div className="relative flex items-start gap-3.5">
                            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#1b5bb5] text-white shadow-sm">
                                <BarChart3 className="size-5" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                                    Reports · Sales
                                </p>
                                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                                    Sales report
                                </h1>
                                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-500">
                                    <span className="font-medium text-slate-700">
                                        {date(filters.from)} – {date(filters.to)}
                                    </span>
                                    <span aria-hidden="true" className="text-slate-300">
                                        ·
                                    </span>
                                    <span>
                                        {days} {days === 1 ? "day" : "days"}
                                    </span>
                                    <span aria-hidden="true" className="text-slate-300">
                                        ·
                                    </span>
                                    <span>{activeBranch}</span>
                                    {activeCashier && (
                                        <>
                                            <span aria-hidden="true" className="text-slate-300">
                                                ·
                                            </span>
                                            <span>{activeCashier}</span>
                                        </>
                                    )}
                                    {previous && (
                                        <>
                                            <span aria-hidden="true" className="text-slate-300">
                                                ·
                                            </span>
                                            <span>
                                                vs {date(previous.from)} – {date(previous.to)}
                                            </span>
                                        </>
                                    )}
                                </p>
                            </div>
                        </div>

                        <div className="relative flex items-center gap-2 print:hidden">
                            <Button variant="outline" size="sm" onClick={() => window.print()}>
                                <Printer className="size-4" />
                                Print
                            </Button>
                        </div>
                    </div>

                    <div className="border-t border-slate-100 px-5 py-3.5 print:hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div
                                role="group"
                                aria-label="Quick date ranges"
                                className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
                            >
                                {presets.map((preset) => (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        aria-pressed={activePreset?.label === preset.label}
                                        onClick={() => choosePreset(preset)}
                                        className={cn(
                                            "rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors",
                                            activePreset?.label === preset.label
                                                ? "bg-white text-slate-900 shadow-sm"
                                                : "text-slate-500 hover:text-slate-800",
                                        )}
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>

                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={resetFilters}
                                className="text-slate-500"
                            >
                                <RotateCcw className="size-3.5" />
                                Reset
                            </Button>
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                            <FilterField label="From">
                                <DatePicker
                                    id="from"
                                    value={from}
                                    onChange={setFrom}
                                    onBlur={() => apply()}
                                />
                            </FilterField>
                            <FilterField label="To">
                                <DatePicker
                                    id="to"
                                    value={to}
                                    onChange={setTo}
                                    onBlur={() => apply()}
                                />
                            </FilterField>
                            <FilterField label="Branch">
                                <select
                                    value={String(filters.branch_id ?? "")}
                                    onChange={(event) =>
                                        apply({
                                            branch_id: event.target.value
                                                ? Number(event.target.value)
                                                : undefined,
                                        })
                                    }
                                    className={filterFieldClass}
                                >
                                    <option value="">All branches</option>
                                    {branches.map((branch) => (
                                        <option key={branch.id} value={branch.id}>
                                            {branch.name}
                                        </option>
                                    ))}
                                </select>
                            </FilterField>
                            <FilterField label="Cashier">
                                <select
                                    value={String(filters.cashier_id ?? "")}
                                    onChange={(event) =>
                                        apply({
                                            cashier_id: event.target.value
                                                ? Number(event.target.value)
                                                : undefined,
                                        })
                                    }
                                    className={filterFieldClass}
                                >
                                    <option value="">All cashiers</option>
                                    {cashiers.map((cashier) => (
                                        <option key={cashier.id} value={cashier.id}>
                                            {cashier.name}
                                        </option>
                                    ))}
                                </select>
                            </FilterField>
                            <FilterField label="Payment status">
                                <select
                                    value={filters.payment_status}
                                    onChange={(event) =>
                                        apply({
                                            payment_status: event.target.value || undefined,
                                        })
                                    }
                                    className={filterFieldClass}
                                >
                                    {PAYMENT_STATUS_OPTIONS.map((option) => (
                                        <option key={option.label} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </FilterField>
                        </div>
                    </div>
                </header>

                {!hasActivity ? (
                    <Card className="gap-0 py-0 shadow-sm">
                        <EmptyState
                            icon={BarChart3}
                            title="No sales in this period"
                            description="Try a wider date range, or clear the branch, cashier and payment filters."
                            action={
                                <Button variant="outline" size="sm" onClick={resetFilters}>
                                    <RotateCcw className="size-3.5" />
                                    Reset filters
                                </Button>
                            }
                        />
                    </Card>
                ) : (
                    <>
                        <section
                            aria-label="Key sales metrics"
                            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6"
                        >
                            <Card className="gap-0 overflow-hidden py-0 shadow-sm sm:col-span-2 print:break-inside-avoid">
                                <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                                                Net revenue
                                            </p>
                                            <p className="mt-1 truncate font-mono text-3xl font-bold tracking-tight text-slate-900">
                                                {money(summary.net_revenue)}
                                            </p>
                                        </div>
                                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                                            <TrendingUp className="size-4" />
                                        </span>
                                    </div>

                                    <div className="flex items-end justify-between gap-3">
                                        <div className="min-w-0">
                                            <DeltaBadge change={netRevenueDelta} />
                                            <p className="mt-1 truncate text-xs text-slate-500">
                                                Net sales {money(summary.net_sales)} · returns{" "}
                                                {money(returns.amount)}
                                            </p>
                                        </div>
                                        {netSparkline.length > 1 && (
                                            <MiniSparkline
                                                values={netSparkline}
                                                color="#1b5bb5"
                                                width={118}
                                                height={36}
                                            />
                                        )}
                                    </div>
                                </CardContent>
                            </Card>

                            <KpiTile
                                label="Orders"
                                value={number(summary.orders)}
                                sub="Invoices in period"
                                icon={ReceiptText}
                                iconClass="bg-sky-50 text-sky-700"
                                delta={ordersDelta}
                            />
                            <KpiTile
                                label="Average ticket"
                                value={money(currentAverageTicket)}
                                sub="Per invoice"
                                icon={ShoppingBag}
                                iconClass="bg-violet-50 text-violet-700"
                                delta={averageTicketDelta}
                            />
                            <KpiTile
                                label="Items sold"
                                value={qty(summary.items_sold)}
                                sub={itemsPerOrder.toFixed(1) + " per order"}
                                icon={Package}
                                iconClass="bg-emerald-50 text-emerald-700"
                                delta={itemsSoldDelta}
                            />
                            <KpiTile
                                label="Outstanding"
                                value={money(summary.due)}
                                sub={ratio(dueShare) + " of net sales"}
                                icon={Wallet}
                                iconClass="bg-amber-50 text-amber-700"
                                delta={dueDelta}
                                invert
                                emphasize={dueAmount > 0}
                            />
                        </section>

                        <section
                            aria-label="Period insights"
                            className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
                        >
                            <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">
                                <Sparkles className="size-3.5 text-[#1b5bb5]" />
                                Period pulse
                            </span>
                            <PulseItem
                                label="Discounts"
                                value={ratio(discountRate)}
                                suffix="of gross"
                                tone={discountRate >= 5 ? "bad" : "normal"}
                            />
                            <PulseItem
                                label="Returns"
                                value={ratio(returnRate)}
                                suffix="of net"
                                tone={returnRate >= 2 ? "bad" : "normal"}
                            />
                            <PulseItem
                                label="Outstanding"
                                value={ratio(dueShare)}
                                suffix="of net"
                                tone={dueShare > 0 ? "warn" : "normal"}
                            />
                        </section>

                        <Card className="gap-0 overflow-hidden py-0 shadow-sm print:break-inside-avoid">
                            <CardContent className="p-0">
                                <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-3 lg:grid-cols-6">
                                    <BridgeCell
                                        label="Gross sales"
                                        value={money(summary.gross_sales)}
                                    />
                                    <BridgeCell
                                        label="Less discounts"
                                        value={"− " + money(summary.discount)}
                                        tone="text-rose-600"
                                    />
                                    <BridgeCell
                                        label="Plus tax"
                                        value={"+ " + money(summary.tax)}
                                        tone="text-sky-700"
                                    />
                                    <BridgeCell
                                        label="Net sales"
                                        value={money(summary.net_sales)}
                                    />
                                    <BridgeCell
                                        label="Less returns"
                                        value={"− " + money(returns.amount)}
                                        tone="text-rose-600"
                                    />
                                    <BridgeCell
                                        label="Net revenue"
                                        value={money(summary.net_revenue)}
                                        tone="text-[#1e3a5f]"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
                                    <span>
                                        Collected{" "}
                                        <span className="font-mono font-bold text-emerald-700">
                                            {money(summary.paid)}
                                        </span>
                                    </span>
                                    <span>
                                        Refunded{" "}
                                        <span className="font-mono font-bold text-slate-700">
                                            {money(returns.refunded)}
                                        </span>
                                    </span>
                                    <span>
                                        Outstanding{" "}
                                        <span
                                            className={cn(
                                                "font-mono font-bold",
                                                dueAmount > 0 ? "text-amber-700" : "text-slate-700",
                                            )}
                                        >
                                            {money(summary.due)}
                                        </span>
                                    </span>
                                    <span className="ml-auto hidden text-[11px] text-slate-400 sm:block">
                                        Completed sales only · cancelled excluded
                                    </span>
                                </div>
                            </CardContent>
                        </Card>

                        <div className="grid gap-4 xl:grid-cols-5">
                            <ChartCard
                                eyebrow="Momentum"
                                title="Revenue trend"
                                description={
                                    trend.length + " periods · " + money(summary.net_sales) + " net"
                                }
                                legend={[
                                    { label: "Net sales", color: "#1e3a5f" },
                                    { label: "Collected", color: "#0f9f6e" },
                                ]}
                                actions={
                                    <RangeTabs
                                        options={GRAIN_OPTIONS}
                                        value={filters.grain}
                                        onChange={(value) => apply({ grain: value })}
                                    />
                                }
                                className="xl:col-span-3 print:break-inside-avoid"
                            >
                                {trend.length > 0 ? (
                                    <>
                                        <LineAreaChart
                                            labels={trend.map((row) =>
                                                periodLabel(
                                                    row.period,
                                                    filters.grain,
                                                    context.locale,
                                                    false,
                                                ),
                                            )}
                                            series={trendSeries}
                                            tooltipTitle={(index) => {
                                                const row = trend[index];

                                                return row
                                                    ? tooltipLabel(
                                                          row.period,
                                                          filters.grain,
                                                          context.locale,
                                                      )
                                                    : "";
                                            }}
                                            formatValue={money}
                                        />
                                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                                            <span className="flex items-center gap-1.5">
                                                <Sparkles className="size-3.5 text-[#1b5bb5]" />
                                                Best {grainNoun}{" "}
                                                <span className="font-semibold text-slate-800">
                                                    {bestPeriod
                                                        ? periodLabel(
                                                              bestPeriod.period,
                                                              filters.grain,
                                                              context.locale,
                                                              false,
                                                          )
                                                        : "—"}
                                                </span>
                                                <span className="font-mono font-bold text-slate-900">
                                                    {money(bestPeriod?.net ?? 0)}
                                                </span>
                                            </span>
                                            <span>
                                                Average{" "}
                                                <span className="font-mono font-semibold text-slate-700">
                                                    {money(averagePerPeriod)}
                                                </span>{" "}
                                                per {grainNoun}
                                            </span>
                                        </div>
                                    </>
                                ) : (
                                    <ChartEmpty message="No sales in this period." />
                                )}
                            </ChartCard>

                            <ChartCard
                                eyebrow="Collections"
                                title="Payment mix"
                                description="Share of payments collected"
                                className="xl:col-span-2 print:break-inside-avoid"
                            >
                                {paymentSlices.length > 0 ? (
                                    <PaymentDonut
                                        slices={paymentSlices}
                                        total={paymentsTotal}
                                        formatValue={money}
                                    />
                                ) : (
                                    <ChartEmpty message="No payments were collected in this period." />
                                )}
                            </ChartCard>
                        </div>

                        <div className="grid gap-4 xl:grid-cols-3">
                            <ChartCard
                                eyebrow="Assortment"
                                title="Top products"
                                description="Ranked by net revenue"
                                actions={
                                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                                        {number(byProduct.length)} products
                                    </span>
                                }
                                className="xl:col-span-2 print:break-inside-avoid"
                            >
                                {byProduct.length > 0 ? (
                                    <ol className="divide-y divide-slate-50">
                                        {byProduct.slice(0, 8).map((row, index) => {
                                            const share =
                                                netSales > 0
                                                    ? (Number(row.net) / netSales) * 100
                                                    : 0;

                                            return (
                                                <li
                                                    key={row.product_id}
                                                    className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
                                                >
                                                    <RankBadge rank={index + 1} />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-baseline justify-between gap-2">
                                                            <p className="truncate text-[13px] font-semibold text-slate-800">
                                                                {row.product_name}
                                                            </p>
                                                            <p className="shrink-0 font-mono text-[13px] font-bold text-slate-900">
                                                                {money(row.net)}
                                                            </p>
                                                        </div>
                                                        <div className="mt-1 flex items-center gap-2">
                                                            <ShareBar
                                                                value={Number(row.net)}
                                                                max={maxProductNet}
                                                                color="#1b5bb5"
                                                            />
                                                            <span className="w-20 shrink-0 text-right text-[11px] text-slate-400">
                                                                {qty(row.qty)} units
                                                            </span>
                                                        </div>
                                                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                                                            {row.sku || "No SKU"} · {ratio(share)}{" "}
                                                            of net sales
                                                        </p>
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ol>
                                ) : (
                                    <ChartEmpty message="No product sales in this period." />
                                )}
                            </ChartCard>

                            <ChartCard
                                eyebrow="Mix"
                                title="Category mix"
                                description="Net revenue by category"
                                className="print:break-inside-avoid"
                            >
                                {byCategory.length > 0 ? (
                                    <ul className="divide-y divide-slate-50">
                                        {byCategory.slice(0, 6).map((row) => {
                                            const share =
                                                netSales > 0
                                                    ? (Number(row.net) / netSales) * 100
                                                    : 0;

                                            return (
                                                <li
                                                    key={row.category}
                                                    className="py-2.5 first:pt-0 last:pb-0"
                                                >
                                                    <div className="flex items-baseline justify-between gap-2">
                                                        <p className="truncate text-[13px] font-semibold text-slate-800">
                                                            {row.category}
                                                        </p>
                                                        <p className="shrink-0 font-mono text-[13px] font-bold text-slate-900">
                                                            {money(row.net)}
                                                        </p>
                                                    </div>
                                                    <ShareBar
                                                        value={Number(row.net)}
                                                        max={maxCategoryNet}
                                                        color="#7c3aed"
                                                        className="mt-1.5"
                                                    />
                                                    <p className="mt-1 text-[11px] text-slate-400">
                                                        {qty(row.qty)} units · {ratio(share)} of net
                                                        sales
                                                    </p>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : (
                                    <ChartEmpty message="No category data in this period." />
                                )}
                            </ChartCard>
                        </div>

                        <div className="grid gap-4 xl:grid-cols-2">
                            <ChartCard
                                eyebrow="Network"
                                title="Branch performance"
                                description="Net sales by branch"
                                className="print:break-inside-avoid"
                            >
                                {byBranch.length > 0 ? (
                                    <table className="w-full text-sm">
                                        <caption className="sr-only">Net sales by branch</caption>
                                        <thead>
                                            <tr className="border-b border-slate-100 text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                                                <th
                                                    scope="col"
                                                    className="pb-2 text-left font-semibold"
                                                >
                                                    Branch
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="hidden pb-2 text-right font-semibold sm:table-cell"
                                                >
                                                    Orders
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pb-2 text-right font-semibold"
                                                >
                                                    Net sales
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="hidden pb-2 text-right font-semibold sm:table-cell"
                                                >
                                                    Due
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {byBranch.slice(0, 8).map((row, index) => (
                                                <tr
                                                    key={row.branch}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="py-2.5 pr-3">
                                                        <div className="flex items-center gap-2">
                                                            <Store className="size-3.5 shrink-0 text-slate-400" />
                                                            <span className="truncate font-semibold text-slate-800">
                                                                {row.branch}
                                                            </span>
                                                            {index === 0 && (
                                                                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-emerald-700 uppercase">
                                                                    Top
                                                                </span>
                                                            )}
                                                        </div>
                                                        <ShareBar
                                                            value={Number(row.net)}
                                                            max={maxBranchNet}
                                                            className="mt-1.5 max-w-40"
                                                        />
                                                    </td>
                                                    <td className="hidden py-2.5 text-right font-mono text-[13px] text-slate-500 sm:table-cell">
                                                        {number(row.orders)}
                                                    </td>
                                                    <td className="py-2.5 text-right font-mono text-[13px] font-bold text-slate-900">
                                                        {money(row.net)}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            "hidden py-2.5 text-right font-mono text-[13px] sm:table-cell",
                                                            Number(row.due) > 0
                                                                ? "font-semibold text-amber-700"
                                                                : "text-slate-400",
                                                        )}
                                                    >
                                                        {money(row.due)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <ChartEmpty message="No branch data in this period." />
                                )}
                            </ChartCard>

                            <ChartCard
                                eyebrow="Team"
                                title="Cashier performance"
                                description="Ranked by net sales"
                                className="print:break-inside-avoid"
                            >
                                {byCashier.length > 0 ? (
                                    <ul className="divide-y divide-slate-50">
                                        {byCashier.slice(0, 6).map((row, index) => {
                                            const average =
                                                row.orders > 0 ? Number(row.net) / row.orders : 0;

                                            return (
                                                <li
                                                    key={row.cashier}
                                                    className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                                                >
                                                    <InitialsAvatar name={row.cashier} />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-baseline justify-between gap-2">
                                                            <p className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                                                                <span className="truncate">
                                                                    {row.cashier}
                                                                </span>
                                                                {index === 0 && (
                                                                    <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-amber-700 uppercase">
                                                                        Top
                                                                    </span>
                                                                )}
                                                            </p>
                                                            <p className="shrink-0 font-mono text-[13px] font-bold text-slate-900">
                                                                {money(row.net)}
                                                            </p>
                                                        </div>
                                                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                                                            <span>
                                                                {number(row.orders)} orders · avg{" "}
                                                                {money(average)}
                                                            </span>
                                                            <span>Disc {money(row.discount)}</span>
                                                        </div>
                                                        <ShareBar
                                                            value={Number(row.net)}
                                                            max={maxCashierNet}
                                                            color="#0f9f6e"
                                                            className="mt-1.5"
                                                        />
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : (
                                    <ChartEmpty message="No cashier data in this period." />
                                )}
                            </ChartCard>
                        </div>

                        <div className="grid gap-4 xl:grid-cols-3">
                            <ChartCard
                                eyebrow="Customers"
                                title="Top customers"
                                description="Highest net value in this period"
                                className="xl:col-span-2 print:break-inside-avoid"
                            >
                                {byCustomer.length > 0 ? (
                                    <table className="w-full text-sm">
                                        <caption className="sr-only">
                                            Top customers by net sales
                                        </caption>
                                        <thead>
                                            <tr className="border-b border-slate-100 text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                                                <th
                                                    scope="col"
                                                    className="pb-2 text-left font-semibold"
                                                >
                                                    Customer
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="hidden pb-2 text-right font-semibold sm:table-cell"
                                                >
                                                    Orders
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pb-2 text-right font-semibold"
                                                >
                                                    Net
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="hidden pb-2 text-right font-semibold sm:table-cell"
                                                >
                                                    Paid
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pb-2 text-right font-semibold"
                                                >
                                                    Due
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {byCustomer.slice(0, 8).map((row) => (
                                                <tr
                                                    key={row.customer}
                                                    className="border-b border-slate-50 last:border-0"
                                                >
                                                    <td className="max-w-48 truncate py-2.5 pr-3 font-medium text-slate-800">
                                                        {row.customer}
                                                    </td>
                                                    <td className="hidden py-2.5 text-right font-mono text-[13px] text-slate-500 sm:table-cell">
                                                        {number(row.orders)}
                                                    </td>
                                                    <td className="py-2.5 text-right font-mono text-[13px] font-bold text-slate-900">
                                                        {money(row.net)}
                                                    </td>
                                                    <td className="hidden py-2.5 text-right font-mono text-[13px] text-slate-500 sm:table-cell">
                                                        {money(row.paid)}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            "py-2.5 text-right font-mono text-[13px]",
                                                            Number(row.due) > 0
                                                                ? "font-semibold text-amber-700"
                                                                : "text-slate-400",
                                                        )}
                                                    >
                                                        {money(row.due)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <ChartEmpty message="No customer data in this period." />
                                )}
                            </ChartCard>

                            <ChartCard
                                eyebrow="After-sales"
                                title="Returns & refunds"
                                description={
                                    number(returns.count) +
                                    " returns · " +
                                    qty(returns.qty) +
                                    " units"
                                }
                                className="print:break-inside-avoid"
                            >
                                {returns.count > 0 ? (
                                    <>
                                        <div className="grid grid-cols-2 gap-2">
                                            <MiniStat
                                                label="Returned value"
                                                value={money(returns.amount)}
                                                tone="text-rose-600"
                                            />
                                            <MiniStat
                                                label="Refunded"
                                                value={money(returns.refunded)}
                                            />
                                            <MiniStat
                                                label="Items returned"
                                                value={qty(returns.qty)}
                                            />
                                            <MiniStat
                                                label="Return rate"
                                                value={ratio(returnRate)}
                                            />
                                        </div>

                                        <div className="mt-4">
                                            <p className="text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                                                By reason
                                            </p>
                                            {returns.by_reason.length > 0 ? (
                                                <ul className="mt-2 space-y-2.5">
                                                    {returns.by_reason.slice(0, 5).map((reason) => (
                                                        <li key={reason.reason}>
                                                            <div className="flex items-baseline justify-between gap-2 text-[13px]">
                                                                <span className="truncate font-medium text-slate-700">
                                                                    {titleCase(reason.reason)}
                                                                </span>
                                                                <span className="shrink-0 font-mono font-bold text-slate-900">
                                                                    {money(reason.amount)}
                                                                </span>
                                                            </div>
                                                            <div className="mt-1 flex items-center gap-2">
                                                                <ShareBar
                                                                    value={Number(reason.amount)}
                                                                    max={maxReasonAmount}
                                                                    color="#e11d48"
                                                                />
                                                                <span className="shrink-0 text-[11px] text-slate-400">
                                                                    {number(reason.count)} returns
                                                                </span>
                                                            </div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="mt-2 text-xs text-slate-400">
                                                    No reason was recorded.
                                                </p>
                                            )}
                                        </div>

                                        <p className="mt-4 flex items-start gap-1.5 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-400">
                                            <Info className="mt-0.5 size-3.5 shrink-0" />
                                            Returns are netted out of net revenue so gross and net
                                            stay reconcilable.
                                        </p>
                                    </>
                                ) : (
                                    <ChartEmpty message="No returns recorded in this period." />
                                )}
                            </ChartCard>
                        </div>

                        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1 text-[11px] text-slate-400">
                            <span className="flex items-center gap-1.5">
                                <Info className="size-3.5" />
                                Completed sales only. Cancelled sales and cancelled returns are
                                excluded.
                            </span>
                            <span className="flex items-center gap-1.5">
                                <Users className="size-3.5" />
                                {number(summary.orders)} invoices · {number(returns.count)} returns
                            </span>
                        </footer>
                    </>
                )}
            </main>
        </>
    );
}

SalesReport.layout = {
    breadcrumbs: [
        {
            title: "Sales report",
            href: "/reports/sales",
        },
    ] satisfies BreadcrumbItem[],
};
