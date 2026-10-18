import { Link, router } from '@inertiajs/react';
import {
    Calendar,
    CalendarRange,
    ChevronDown,
    LayoutDashboard,
    Plus,
    Store,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DatePicker } from '@/components/date-picker';
import type { DashboardFilters, DashboardPeriod } from '@/types';

const periodOptions: { label: string; value: DashboardPeriod }[] = [
    { label: 'Today', value: 'today' },
    { label: 'Yesterday', value: 'yesterday' },
    { label: 'Last 7 Days', value: 'last_7_days' },
    { label: 'Last 30 Days', value: 'last_30_days' },
    { label: 'This Month', value: 'this_month' },
    { label: 'Last Month', value: 'last_month' },
    { label: 'This Year', value: 'this_year' },
];

function formatToday(): string {
    return new Date().toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

export function DashboardHeader({ filters }: { filters: DashboardFilters }) {
    const currentBranch =
        filters.branches.find((b) => b.id === filters.branch_id) ?? null;
    const [customOpen, setCustomOpen] = useState(false);
    const [customStart, setCustomStart] = useState(filters.start_date);
    const [customEnd, setCustomEnd] = useState(filters.end_date);

    const reload = (params: Record<string, string | number | undefined>) => {
        const branchId = filters.branch_id ?? undefined;
        router.get(
            '/dashboard',
            {
                branch_id: branchId,
                period: filters.period,
                start_date:
                    filters.period === 'custom'
                        ? filters.start_date
                        : undefined,
                end_date:
                    filters.period === 'custom' ? filters.end_date : undefined,
                ...params,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const switchBranch = (branchId: number | null) => {
        reload({ branch_id: branchId ?? undefined });
    };

    const switchPeriod = (period: DashboardPeriod) => {
        setCustomOpen(false);
        reload({ period, start_date: undefined, end_date: undefined });
    };

    const applyCustom = () => {
        if (!customStart || !customEnd) {
            return;
        }
        setCustomOpen(false);
        reload({
            period: 'custom',
            start_date: customStart,
            end_date: customEnd,
        });
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3.5">
                    <div className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f] text-white sm:flex">
                        <LayoutDashboard className="size-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                            Smart POS · {filters.period_label}
                        </p>
                        <h1 className="text-xl font-bold tracking-tight text-slate-900">
                            Dashboard
                        </h1>
                        <p className="text-[13px] text-slate-500">
                            Business overview
                            {currentBranch
                                ? ` · ${currentBranch.name}`
                                : ' · All branches'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="hidden h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-600 md:flex">
                        <Calendar className="size-4 text-slate-400" />
                        <span className="whitespace-nowrap">
                            {formatToday()}
                        </span>
                    </div>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                className="h-9 gap-2 rounded-lg border-slate-200"
                            >
                                <CalendarRange className="size-4 text-slate-500" />
                                <span className="text-[13px] font-medium text-slate-700">
                                    {filters.period_label}
                                </span>
                                <ChevronDown className="size-4 text-slate-400" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                            {periodOptions.map((option) => (
                                <DropdownMenuItem
                                    key={option.value}
                                    onClick={() => switchPeriod(option.value)}
                                >
                                    {option.label}
                                </DropdownMenuItem>
                            ))}
                            <button
                                type="button"
                                onClick={() => setCustomOpen((v) => !v)}
                                className="w-full rounded-md px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100"
                            >
                                Custom Range…
                            </button>
                            {customOpen && (
                                <div
                                    className="flex flex-col gap-2 border-t border-slate-100 p-2"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <DatePicker
                                        id="dashboard-start"
                                        value={customStart}
                                        max={
                                            customEnd === ''
                                                ? undefined
                                                : customEnd
                                        }
                                        onChange={setCustomStart}
                                        className="text-[13px]"
                                    />
                                    <DatePicker
                                        id="dashboard-end"
                                        value={customEnd}
                                        min={
                                            customStart === ''
                                                ? undefined
                                                : customStart
                                        }
                                        onChange={setCustomEnd}
                                        className="text-[13px]"
                                    />
                                    <Button
                                        size="sm"
                                        onClick={applyCustom}
                                        className="h-8 bg-[#1e3a5f] text-white hover:bg-[#17304f] hover:text-white"
                                    >
                                        Apply
                                    </Button>
                                </div>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    {filters.branches.length > 1 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    className="h-9 gap-2 rounded-lg border-slate-200"
                                >
                                    <Store className="size-4 text-slate-500" />
                                    <span className="max-w-32 truncate text-[13px] font-medium text-slate-700">
                                        {currentBranch
                                            ? currentBranch.name
                                            : 'All Branches'}
                                    </span>
                                    <ChevronDown className="size-4 text-slate-400" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onClick={() => switchBranch(null)}
                                >
                                    All Branches
                                </DropdownMenuItem>
                                {filters.branches.map((branch) => (
                                    <DropdownMenuItem
                                        key={branch.id}
                                        onClick={() => switchBranch(branch.id)}
                                    >
                                        {branch.name}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

                    <Button
                        asChild
                        className="h-9 shrink-0 rounded-lg bg-[#1e3a5f] px-4 text-[13px] font-semibold text-white shadow-sm hover:bg-[#17304f] hover:text-white"
                    >
                        <Link href="/pos">
                            <Plus className="size-4 text-white!" />
                            New Sale
                        </Link>
                    </Button>
                </div>
            </div>
        </div>
    );
}
