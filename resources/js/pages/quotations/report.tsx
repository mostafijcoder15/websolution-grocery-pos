import { Link, router } from '@inertiajs/react';
import { ArrowLeft, FileText } from 'lucide-react';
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
    quoted: string;
    converted: string;
};

type Report = {
    total_count: number;
    total_value: string;
    by_status: Record<string, { count: number; value: string }>;
    conversion_rate: number;
    by_customer: GroupRow[];
    by_salesperson: GroupRow[];
    expiring_soon: {
        id: number;
        quote_no: string;
        customer: string;
        valid_until: string;
        total: string;
        status: string;
    }[];
};

const STATUS_LABELS: Record<string, string> = {
    draft: 'Draft',
    sent: 'Sent',
    accepted: 'Accepted',
    rejected: 'Rejected',
    expired: 'Expired',
    converted: 'Converted',
    cancelled: 'Cancelled',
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
            '/quotations/report',
            {
                from,
                to,
                branch_id: filters.branch_id ?? undefined,
                ...patch,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <FileText className="size-5" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Sales · Quotations
                        </p>
                        <h1 className="mt-1 text-2xl font-bold text-slate-900">
                            Quotation Reports
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Aggregated in the database.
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
                        <Link href="/quotations">
                            <ArrowLeft className="size-4" />
                            All Quotations
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card>
                    <CardContent className="py-3">
                        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Total Quotations
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                            {report.total_count}
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="py-3">
                        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Total Quoted Value
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                            {money(report.total_value)}
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="py-3">
                        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Converted Value
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                            {money(report.by_status.converted?.value)}
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="py-3">
                        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Conversion Rate
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                            {report.conversion_rate}%
                        </p>
                    </CardContent>
                </Card>
            </section>

            <Card>
                <CardHeader>
                    <CardTitle>Status Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                        {Object.entries(STATUS_LABELS).map(
                            ([status, label]) => (
                                <div
                                    key={status}
                                    className="rounded-lg border border-slate-100 px-3 py-2"
                                >
                                    <p className="text-xs font-medium text-slate-500">
                                        {label}
                                    </p>
                                    <p className="mt-0.5 font-mono text-base font-bold">
                                        {report.by_status[status]?.count ?? 0}
                                    </p>
                                    <p className="font-mono text-xs text-slate-500">
                                        {money(report.by_status[status]?.value)}
                                    </p>
                                </div>
                            ),
                        )}
                    </div>
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <GroupCard
                    title="Customer-wise"
                    rows={report.by_customer}
                    showConversion
                />
                <GroupCard
                    title="Salesperson-wise"
                    rows={report.by_salesperson}
                    showConversion
                />
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Expiring Soon (7 days)</CardTitle>
                </CardHeader>
                <CardContent>
                    {report.expiring_soon.length === 0 ? (
                        <p className="py-4 text-center text-sm text-slate-500">
                            Nothing expiring in the next 7 days.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                        <th className="py-2 pr-3 font-medium">
                                            Quote No
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Customer
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Expires
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Amount
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Status
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.expiring_soon.map((row) => (
                                        <tr
                                            key={row.id}
                                            className="border-b border-slate-50 last:border-0"
                                        >
                                            <td className="py-2 pr-3">
                                                <Link
                                                    href={`/quotations/${row.id}`}
                                                    className="font-mono font-medium hover:text-[#1e3a5f]"
                                                >
                                                    {row.quote_no}
                                                </Link>
                                            </td>
                                            <td className="py-2 pr-3">
                                                {row.customer}
                                            </td>
                                            <td className="py-2 pr-3 font-mono text-xs">
                                                {String(row.valid_until).slice(
                                                    0,
                                                    10,
                                                )}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(row.total)}
                                            </td>
                                            <td className="py-2 pr-3 text-xs">
                                                {row.status}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </main>
    );
}

function GroupCard({
    title,
    rows,
    showConversion,
}: {
    title: string;
    rows: GroupRow[];
    showConversion?: boolean;
}) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                        No quotations in this period.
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
                                        Quoted
                                    </th>
                                    {showConversion && (
                                        <th className="py-2 text-right font-medium">
                                            Conv. Rate
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, index) => {
                                    const rate =
                                        Number(row.quoted) > 0
                                            ? Math.round(
                                                  (Number(row.converted) /
                                                      Number(row.quoted)) *
                                                      100,
                                              )
                                            : 0;
                                    return (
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
                                                {money(row.quoted)}
                                            </td>
                                            {showConversion && (
                                                <td className="py-2 text-right font-mono">
                                                    {rate}%
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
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
        { title: 'Quotations', href: '/quotations' },
        { title: 'Quotation Reports', href: '#' },
    ] satisfies BreadcrumbItem[],
};
