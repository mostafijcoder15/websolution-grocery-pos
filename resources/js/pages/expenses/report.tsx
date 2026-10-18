import { router } from '@inertiajs/react';
import { BarChart3, FileDown, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
    ListCell,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
} from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    ExpenseBranchOption,
    ExpenseCategoryOption,
    ExpenseFilters,
    ExpenseGroupRow,
    ExpenseSummary,
    ExpenseUserOption,
} from '@/types/expense';

function money(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function Report({
    filters,
    summary,
    branchOptions,
    categoryOptions,
    userOptions,
    paymentMethods,
    canExport,
}: {
    filters: ExpenseFilters;
    summary: ExpenseSummary;
    branchOptions: ExpenseBranchOption[];
    categoryOptions: ExpenseCategoryOption[];
    userOptions: ExpenseUserOption[];
    paymentMethods: string[];
    statuses: string[];
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/expenses/report',
            { ...filters, search: search || undefined, ...patch },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) {
                apply({});
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const exportUrl = () => {
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries({ ...filters, search })) {
            if (value) {
                params[key] = String(value);
            }
        }
        return `/expenses/export?${new URLSearchParams(params).toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Expenses
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Expense Reports
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Approved expenditure only — pending, draft and rejected
                        amounts are reported separately.
                    </p>
                </div>
                {canExport && (
                    <Button variant="outline" asChild>
                        <a href={exportUrl()}>
                            <FileDown className="size-4" /> Export CSV
                        </a>
                    </Button>
                )}
            </header>

            <section className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <Summary
                    label="Spent Today"
                    value={money(summary.cards.today)}
                />
                <Summary
                    label="Spent This Month"
                    value={money(summary.cards.month)}
                />
                <Summary
                    label="Pending Approval"
                    value={money(summary.cards.pending)}
                    highlight="amber"
                />
                <Summary
                    label="Approved This Month"
                    value={money(summary.cards.approved_month)}
                    highlight="emerald"
                />
                <Summary
                    label="Rejected This Month"
                    value={money(summary.cards.rejected_month)}
                    highlight="red"
                />
                <Summary
                    label="Approved Count"
                    value={String(summary.cards.count)}
                />
            </section>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search reference or note..."
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    <Select
                        value={filters.branch ?? ''}
                        onChange={(value) =>
                            apply({ branch: value || undefined })
                        }
                        options={[
                            ['', 'All branches'],
                            ...branchOptions.map(
                                (branch) =>
                                    [
                                        String(branch.id),
                                        branch.name,
                                    ] as string[],
                            ),
                        ]}
                    />
                    <Select
                        value={filters.category ?? ''}
                        onChange={(value) =>
                            apply({ category: value || undefined })
                        }
                        options={[
                            ['', 'All categories'],
                            ...categoryOptions.map(
                                (category) =>
                                    [
                                        String(category.id),
                                        category.name,
                                    ] as string[],
                            ),
                        ]}
                    />
                    <Select
                        value={filters.payment_method ?? ''}
                        onChange={(value) =>
                            apply({ payment_method: value || undefined })
                        }
                        options={[
                            ['', 'All payment methods'],
                            ...paymentMethods.map(
                                (method) => [method, method] as string[],
                            ),
                        ]}
                    />
                    <Select
                        value={filters.created_by ?? ''}
                        onChange={(value) =>
                            apply({ created_by: value || undefined })
                        }
                        options={[
                            ['', 'All creators'],
                            ...userOptions.map(
                                (user) =>
                                    [String(user.id), user.name] as string[],
                            ),
                        ]}
                    />
                    <Select
                        value={filters.recurring ?? ''}
                        onChange={(value) =>
                            apply({ recurring: value || undefined })
                        }
                        options={[
                            ['', 'All types'],
                            ['1', 'Recurring'],
                            ['0', 'One-time'],
                        ]}
                    />
                    <DatePicker
                        id="filter-from"
                        value={filters.from ?? ''}
                        max={filters.to ?? undefined}
                        onChange={(value) =>
                            apply({ from: value || undefined })
                        }
                        placeholder="From date"
                    />
                    <DatePicker
                        id="filter-to"
                        value={filters.to ?? ''}
                        min={filters.from ?? undefined}
                        onChange={(value) => apply({ to: value || undefined })}
                        placeholder="To date"
                    />
                </div>
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
                <GroupTable
                    title="By Category"
                    rows={summary.by_category}
                    empty="No expenses in this range."
                />
                <GroupTable
                    title="By Branch"
                    rows={summary.by_branch}
                    empty="No expenses in this range."
                />
                <GroupTable
                    title="By Payment Method"
                    rows={summary.by_payment_method}
                    empty="No expenses in this range."
                />
                <GroupTable
                    title="By Creator"
                    rows={summary.by_creator}
                    empty="No expenses in this range."
                />
                <GroupTable
                    title="Fixed vs Operational"
                    rows={summary.by_type}
                    empty="No expenses in this range."
                />
                <GroupTable
                    title="By Status"
                    rows={summary.by_status}
                    empty="No expenses in this range."
                />
            </section>
        </main>
    );
}

function Summary({
    label,
    value,
    highlight,
}: {
    label: string;
    value: string;
    highlight?: 'amber' | 'emerald' | 'red';
}) {
    const color =
        highlight === 'amber'
            ? 'text-amber-700'
            : highlight === 'emerald'
              ? 'text-emerald-700'
              : highlight === 'red'
                ? 'text-red-700'
                : 'text-slate-900';
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className={`block font-mono text-lg font-bold ${color}`}>
                {value}
            </span>
        </div>
    );
}

function GroupTable({
    title,
    rows,
    empty,
}: {
    title: string;
    rows: ExpenseGroupRow[];
    empty: string;
}) {
    const total = rows.reduce((sum, row) => sum + Number(row.total), 0);
    return (
        <ListCard className="rounded-xl shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <BarChart3 className="size-4 text-slate-400" />
                    {title}
                </h2>
                <span className="font-mono text-sm font-bold text-slate-900">
                    {money(total)}
                </span>
            </div>
            <ListTable>
                <ListHead>
                    <ListHeadCell>Name</ListHeadCell>
                    <ListHeadCell>Entries</ListHeadCell>
                    <ListHeadCell className="text-right">Total</ListHeadCell>
                </ListHead>
                <ListBody>
                    {rows.length === 0 ? (
                        <tr>
                            <td
                                colSpan={3}
                                className="px-5 py-8 text-center text-sm text-slate-500"
                            >
                                {empty}
                            </td>
                        </tr>
                    ) : (
                        rows.map((row, index) => (
                            <ListRow key={`${row.key ?? 'null'}-${index}`}>
                                <ListCell primary>{row.label ?? '—'}</ListCell>
                                <ListCell>{row.count}</ListCell>
                                <ListCell className="text-right">
                                    <span className="font-mono">
                                        {money(row.total)}
                                    </span>
                                </ListCell>
                            </ListRow>
                        ))
                    )}
                </ListBody>
            </ListTable>
        </ListCard>
    );
}

function Select({
    value,
    onChange,
    options,
}: {
    value: string;
    onChange: (value: string) => void;
    options: string[][];
}) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            {options.map(([option, label]) => (
                <option key={option} value={option}>
                    {label}
                </option>
            ))}
        </select>
    );
}

Report.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Expense Reports', href: '/expenses/report' },
    ] satisfies BreadcrumbItem[],
};
