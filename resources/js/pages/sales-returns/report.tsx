import { Link, router } from '@inertiajs/react';
import { ArrowLeft, BarChart3, Download } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { BreadcrumbItem } from '@/types/navigation';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

type GroupRow = {
    label: string;
    count: number;
    qty: number;
    amount: string;
    refunded: string;
};

type Report = {
    count: number;
    qty: number;
    amount: string;
    refundable: string;
    refunded: string;
    due_reduced: string;
    credit: string;
    by_product: GroupRow[];
    by_reason: GroupRow[];
    by_customer: GroupRow[];
    by_branch: GroupRow[];
    by_cashier: GroupRow[];
};

export default function Report({
    filters,
    report,
    branches,
}: {
    filters: { from: string; to: string; branch_id: number | null };
    report: Report;
    branches: { id: number; name: string }[];
}) {
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/sales-returns/report',
            {
                from,
                to,
                branch_id: filters.branch_id ?? undefined,
                ...patch,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const cards: [string, string][] = [
        ['Total Returns', String(report.count)],
        ['Return Quantity', money(report.qty)],
        ['Return Amount', money(report.amount)],
        ['Refunded', money(report.refunded)],
        ['Due Reduced', money(report.due_reduced)],
        ['Shop Credit Held', money(report.credit)],
    ];

    const exportHref = `/sales-returns/export?${new URLSearchParams(
        Object.fromEntries(
            Object.entries({
                from,
                to,
                branch_id: filters.branch_id ?? undefined,
            }).filter(([, v]) => v !== undefined && v !== ''),
        ) as Record<string, string>,
    ).toString()}`;

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <BarChart3 className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Sales · Sales Returns
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Return Reports
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Aggregated in the database — cancelled returns
                            excluded.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DatePicker
                        id="from"
                        value={from}
                        onChange={setFrom}
                        onBlur={() => apply({})}
                        placeholder="From date"
                        className="w-40"
                    />
                    <DatePicker
                        id="to"
                        value={to}
                        onChange={setTo}
                        onBlur={() => apply({})}
                        placeholder="To date"
                        className="w-40"
                    />
                    <select
                        value={String(filters.branch_id ?? '')}
                        onChange={(event) =>
                            apply({
                                branch_id: event.target.value || undefined,
                            })
                        }
                        className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                        <option value="">All branches</option>
                        {branches.map((branch) => (
                            <option key={branch.id} value={branch.id}>
                                {branch.name}
                            </option>
                        ))}
                    </select>
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <a href={exportHref}>
                            <Download className="size-4" />
                            Export CSV
                        </a>
                    </Button>
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/sales-returns">
                            <ArrowLeft className="size-4" />
                            All Returns
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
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

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <GroupCard
                    title="Returns by Product"
                    rows={report.by_product}
                />
                <GroupCard title="Returns by Reason" rows={report.by_reason} />
                <GroupCard
                    title="Returns by Customer"
                    rows={report.by_customer}
                />
                <GroupCard title="Returns by Branch" rows={report.by_branch} />
                <GroupCard
                    title="Returns by Cashier"
                    rows={report.by_cashier}
                />
            </div>
        </main>
    );
}

function GroupCard({ title, rows }: { title: string; rows: GroupRow[] }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                        No returns in this period.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                    <th className="py-2 pr-3 font-medium">
                                        Name
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Count
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Qty
                                    </th>
                                    <th className="py-2 pr-3 text-right font-medium">
                                        Amount
                                    </th>
                                    <th className="py-2 text-right font-medium">
                                        Refunded
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, index) => (
                                    <tr
                                        key={index}
                                        className="border-b border-slate-50 last:border-0"
                                    >
                                        <td className="py-2 pr-3">
                                            {row.label}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {row.count}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {money(row.qty)}
                                        </td>
                                        <td className="py-2 pr-3 text-right font-mono">
                                            {money(row.amount)}
                                        </td>
                                        <td className="py-2 text-right font-mono">
                                            {money(row.refunded)}
                                        </td>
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

Report.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
        { title: 'Return Reports', href: '#' },
    ] satisfies BreadcrumbItem[],
};
