import { router } from '@inertiajs/react';
import { Printer, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    FilterField,
    filterFieldClass,
} from '@/components/reports/filter-field';
import { useFormatters } from '@/lib/format';
import type { BreadcrumbItem } from '@/types/navigation';

type Option = { id: number; name: string };

type Filters = {
    from: string;
    to: string;
    branch_id: number | null;
    grain: string;
};

type Summary = {
    orders: number;
    gross_sales: string;
    discount: string;
    tax: string;
    net_sales: string;
    returns_count: number;
    returns: string;
    refunded: string;
    due_reduced: string;
    net_revenue: string;
    collected: string;
    receivable: string;
    cogs: string;
    gross_profit: string;
    gross_margin: number;
    expenses: string;
    net_profit: string;
};

type Props = {
    filters: Filters;
    summary: Summary;
    previous: Summary | null;
    trend: {
        period: string;
        orders: number;
        gross_sales: string;
        net_sales: string;
    }[];
    expensesByCategory: { category: string; amount: string; entries: number }[];
    expensesByBranch: { branch: string; amount: string }[];
    byProduct: {
        product_id: number;
        product_name: string;
        sku: string | null;
        qty: number;
        revenue: string;
        cost: string;
        profit: string;
        margin: number;
    }[];
    branches: Option[];
};

const selectClass = filterFieldClass;

export default function ProfitLossReport({
    filters,
    summary,
    previous,
    trend,
    expensesByCategory,
    expensesByBranch,
    byProduct,
    branches,
}: Props) {
    const { money, number, qty, percent } = useFormatters();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const apply = (patch: Record<string, string | number | undefined> = {}) =>
        router.get(
            '/reports/profit-loss',
            {
                from,
                to,
                branch_id: filters.branch_id ?? undefined,
                grain: filters.grain,
                ...patch,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const delta = (current: string, before: string | undefined) => {
        if (before === undefined) {
            return null;
        }

        const now = Number(current);
        const was = Number(before);

        if (was === 0) {
            return null;
        }

        return ((now - was) / Math.abs(was)) * 100;
    };

    const cards: [string, string, number | null][] = [
        [
            'Net Revenue',
            money(summary.net_revenue),
            delta(summary.net_revenue, previous?.net_revenue),
        ],
        [
            'Gross Profit',
            money(summary.gross_profit),
            delta(summary.gross_profit, previous?.gross_profit),
        ],
        [
            'Gross Margin',
            percent(summary.gross_margin),
            delta(
                String(summary.gross_margin),
                previous ? String(previous.gross_margin) : undefined,
            ),
        ],
        [
            'Net Profit',
            money(summary.net_profit),
            delta(summary.net_profit, previous?.net_profit),
        ],
        [
            'Revenue',
            money(summary.net_sales),
            delta(summary.net_sales, previous?.net_sales),
        ],
        ['COGS', money(summary.cogs), delta(summary.cogs, previous?.cogs)],
        [
            'Returns',
            `${number(summary.returns_count)} · ${money(summary.returns)}`,
            null,
        ],
        [
            'Operating Expenses',
            money(summary.expenses),
            delta(summary.expenses, previous?.expenses),
        ],
        ['Collected', money(summary.collected), null],
        ['Receivable', money(summary.receivable), null],
    ];

    const maxTrend = Math.max(1, ...trend.map((row) => Number(row.net_sales)));

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <TrendingUp className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Reports
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Profit &amp; Loss
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Management basis — revenue net of returns, less cost
                            frozen at sale and approved operating expenses.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" onClick={() => window.print()}>
                        <Printer className="size-4" /> Print
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
                <FilterField label="From date">
                    <DatePicker
                        id="from"
                        value={from}
                        onChange={setFrom}
                        onBlur={() => apply()}
                        placeholder="From date"
                        inputClassName={filterFieldClass}
                    />
                </FilterField>

                <FilterField label="To date">
                    <DatePicker
                        id="to"
                        value={to}
                        onChange={setTo}
                        onBlur={() => apply()}
                        placeholder="To date"
                        inputClassName={filterFieldClass}
                    />
                </FilterField>

                <FilterField label="Branch">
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
                </FilterField>

                <FilterField label="Period">
                    <select
                        value={filters.grain}
                        onChange={(event) =>
                            apply({ grain: event.target.value })
                        }
                        className={selectClass}
                    >
                        <option value="day">Daily</option>
                        <option value="week">Weekly</option>
                        <option value="month">Monthly</option>
                    </select>
                </FilterField>
            </section>

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {cards.map(([label, value, change]) => (
                    <Card key={label}>
                        <CardContent className="py-3">
                            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                                {label}
                            </p>
                            <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                                {value}
                            </p>
                            {change !== null && (
                                <p
                                    className={`mt-0.5 text-[11px] font-semibold ${change >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}
                                >
                                    {change >= 0 ? '▲' : '▼'}{' '}
                                    {percent(Math.abs(change))} vs previous
                                    period
                                </p>
                            )}
                        </CardContent>
                    </Card>
                ))}
            </section>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Statement</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-0.5">
                        <Line
                            label="Gross Sales"
                            value={money(summary.gross_sales)}
                        />
                        <Line
                            label="Less: Discount"
                            value={`- ${money(summary.discount)}`}
                            muted
                        />
                        <Line
                            label="Add: Tax"
                            value={money(summary.tax)}
                            muted
                        />
                        <Line
                            label="Net Sales"
                            value={money(summary.net_sales)}
                            bold
                        />
                        <Line
                            label={`Less: Returns (${number(summary.returns_count)})`}
                            value={`- ${money(summary.returns)}`}
                            muted
                        />
                        <Line
                            label="Net Revenue"
                            value={money(summary.net_revenue)}
                            bold
                        />
                        <Line
                            label="Less: Cost of Goods Sold"
                            value={`- ${money(summary.cogs)}`}
                            muted
                        />
                        <Line
                            label="Gross Profit"
                            value={money(summary.gross_profit)}
                            bold
                            accent
                        />
                        <Line
                            label="Less: Operating Expenses"
                            value={`- ${money(summary.expenses)}`}
                            muted
                        />
                        <Line
                            label="Net Profit"
                            value={money(summary.net_profit)}
                            bold
                            accent
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Returns Detail</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-0.5">
                        <Line
                            label="Return Count"
                            value={number(summary.returns_count)}
                        />
                        <Line
                            label="Returned Value"
                            value={money(summary.returns)}
                        />
                        <Line
                            label="Refunded in Cash"
                            value={money(summary.refunded)}
                        />
                        <Line
                            label="Customer Due Reduced"
                            value={money(summary.due_reduced)}
                        />
                        <p className="pt-3 text-xs text-slate-500">
                            Cost of goods sold is already net of returned
                            quantity, so returned stock is not deducted twice.
                        </p>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Revenue Trend</CardTitle>
                </CardHeader>
                <CardContent>
                    {trend.length === 0 ? (
                        <p className="py-4 text-center text-sm text-slate-500">
                            No sales in this period.
                        </p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {trend.slice(-20).map((row) => (
                                <div
                                    key={row.period}
                                    className="flex items-center gap-3"
                                >
                                    <span className="w-24 shrink-0 font-mono text-xs text-slate-500">
                                        {row.period}
                                    </span>
                                    <div className="h-2 flex-1 overflow-hidden rounded bg-slate-100">
                                        <div
                                            className="h-full rounded bg-[#1e3a5f]"
                                            style={{
                                                width: `${Math.min(100, (Number(row.net_sales) / maxTrend) * 100)}%`,
                                            }}
                                        />
                                    </div>
                                    <span className="w-28 shrink-0 text-right font-mono text-xs text-slate-700">
                                        {money(row.net_sales)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <ReportTable
                    title="Expenses by Category"
                    head={['Category', 'Entries', 'Amount']}
                    rows={expensesByCategory.map((row) => [
                        row.category,
                        number(row.entries),
                        money(row.amount),
                    ])}
                    empty="No approved expenses in this period."
                />

                <ReportTable
                    title="Expenses by Branch"
                    head={['Branch', 'Amount']}
                    rows={expensesByBranch.map((row) => [
                        row.branch,
                        money(row.amount),
                    ])}
                    empty="No approved expenses in this period."
                />

                <ReportTable
                    title="Gross Profit by Product"
                    head={[
                        'Product',
                        'Qty',
                        'Revenue',
                        'Cost',
                        'Profit',
                        'Margin',
                    ]}
                    rows={byProduct
                        .slice(0, 20)
                        .map((row) => [
                            `${row.product_name}${row.sku ? ` (${row.sku})` : ''}`,
                            qty(row.qty),
                            money(row.revenue),
                            money(row.cost),
                            money(row.profit),
                            percent(row.margin),
                        ])}
                    empty="No product sales in this period."
                />
            </div>
        </main>
    );
}

ProfitLossReport.layout = {
    breadcrumbs: [
        { title: 'Reports', href: '/reports/profit-loss' },
        { title: 'Profit & Loss', href: '/reports/profit-loss' },
    ] satisfies BreadcrumbItem[],
};

function Line({
    label,
    value,
    bold,
    muted,
    accent,
}: {
    label: string;
    value: string;
    bold?: boolean;
    muted?: boolean;
    accent?: boolean;
}) {
    return (
        <div
            className={`flex items-center justify-between gap-4 rounded px-2 py-1.5 ${
                accent
                    ? 'mt-1 bg-[#1b5bb5] text-white'
                    : muted
                      ? 'text-slate-500'
                      : 'text-slate-700'
            } ${bold ? 'font-semibold' : ''}`}
        >
            <span className="text-sm">{label}</span>
            <span className="font-mono text-sm tabular-nums">{value}</span>
        </div>
    );
}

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
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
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
