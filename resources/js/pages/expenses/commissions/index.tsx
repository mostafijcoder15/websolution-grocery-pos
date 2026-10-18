import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    Eye,
    FileDown,
    MoreHorizontal,
    Plus,
    Search,
    Trash2,
    TriangleAlert,
    Wallet,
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DatePicker } from '@/components/date-picker';
import { Input } from '@/components/ui/input';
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
import type {
    CommissionBranchOption,
    CommissionEmployeeOption,
    CommissionFilters,
    CommissionSummary,
    EmployeeCommission,
    EmployeeCommissionPage,
} from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

const statusStyles: Record<
    string,
    { dot: string; text: string; label: string }
> = {
    pending: { dot: 'bg-amber-500', text: 'text-amber-700', label: 'Pending' },
    approved: { dot: 'bg-sky-500', text: 'text-sky-700', label: 'Approved' },
    paid: { dot: 'bg-emerald-500', text: 'text-emerald-700', label: 'Paid' },
};

function money(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function Index({
    commissions,
    filters,
    summary,
    branchOptions,
    employeeOptions,
    statuses,
    types,
    canCreate,
    canUpdate,
    canDelete,
    canApprove,
    canPay,
    canExport,
}: {
    commissions: EmployeeCommissionPage;
    filters: CommissionFilters;
    summary: CommissionSummary;
    branchOptions: CommissionBranchOption[];
    employeeOptions: CommissionEmployeeOption[];
    statuses: string[];
    types: string[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canApprove: boolean;
    canPay: boolean;
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<EmployeeCommission | null>(null);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/expenses/commissions',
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
            if (search !== (filters.search ?? '')) {
                apply({});
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const queryParams = (
        extra?: Record<string, string>,
    ): Record<string, string> => {
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries({ ...filters, search })) {
            if (value) {
                params[key] = String(value);
            }
        }
        return { ...params, ...extra };
    };

    const pageHref = (page: number) =>
        `/expenses/commissions?${new URLSearchParams(queryParams({ page: String(page) })).toString()}`;

    const exportUrl = () =>
        `/expenses/commissions/export?${new URLSearchParams(queryParams()).toString()}`;

    const transition = (
        commission: EmployeeCommission,
        suffix: 'approve' | 'pay',
    ) => {
        router.patch(
            `/expenses/commissions/${commission.id}/${suffix}`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (errors.status as string) ??
                            (errors.commission as string) ??
                            (Object.values(errors)[0] as string) ??
                            'Action could not be completed.',
                    ),
            },
        );
    };

    const confirmDelete = () => {
        if (!deleting) {
            return;
        }
        router.delete(`/expenses/commissions/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.commission as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Commission could not be deleted.',
                ),
        });
    };

    const isPending = (commission: EmployeeCommission) =>
        commission.status === 'pending';
    const isApproved = (commission: EmployeeCommission) =>
        commission.status === 'approved';

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Expenses
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Employee Commissions
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Record, approve and pay staff sales commissions.
                    </p>
                </div>
                <div className="flex gap-2">
                    {canExport && (
                        <Button variant="outline" asChild>
                            <a href={exportUrl()}>
                                <FileDown className="size-4" /> Export CSV
                            </a>
                        </Button>
                    )}
                    {canCreate && (
                        <Button
                            asChild
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            <Link href="/expenses/commissions/create">
                                <Plus className="size-4" /> Record Commission
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <Summary
                    label="Pending"
                    value={money(summary.cards.pending)}
                    highlight="amber"
                />
                <Summary
                    label="Approved"
                    value={money(summary.cards.approved)}
                    highlight="sky"
                />
                <Summary label="Paid Out" value={money(summary.cards.paid)} />
                <Summary
                    label="Pending Count"
                    value={String(summary.cards.pending_count)}
                />
                <Summary
                    label="Approved Count"
                    value={String(summary.cards.approved_count)}
                />
                <Summary
                    label="Paid Count"
                    value={String(summary.cards.paid_count)}
                />
            </section>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search employee code or designation..."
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
                        value={filters.status ?? ''}
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        options={[
                            ['', 'All statuses'],
                            ...statuses.map(
                                (status) =>
                                    [
                                        status,
                                        statusStyles[status]?.label ?? status,
                                    ] as string[],
                            ),
                        ]}
                    />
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
                        value={filters.employee ?? ''}
                        onChange={(value) =>
                            apply({ employee: value || undefined })
                        }
                        options={[
                            ['', 'All employees'],
                            ...employeeOptions.map(
                                (employee) =>
                                    [
                                        String(employee.id),
                                        employee.employee_code,
                                    ] as string[],
                            ),
                        ]}
                    />
                    <Select
                        value={filters.commission_type ?? ''}
                        onChange={(value) =>
                            apply({ commission_type: value || undefined })
                        }
                        options={[
                            ['', 'All types'],
                            ...types.map((type) => [type, type] as string[]),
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
                    <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={filters.min_amount ?? ''}
                        onChange={(event) =>
                            apply({
                                min_amount: event.target.value || undefined,
                            })
                        }
                        placeholder="Min amount"
                        className="h-9"
                    />
                    <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={filters.max_amount ?? ''}
                        onChange={(event) =>
                            apply({
                                max_amount: event.target.value || undefined,
                            })
                        }
                        placeholder="Max amount"
                        className="h-9"
                    />
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Employee</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Basis</ListHeadCell>
                        <ListHeadCell>Commission</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {commissions.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No commissions found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Record a commission or adjust your
                                        filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            commissions.data.map((commission) => {
                                const style = statusStyles[
                                    String(commission.status)
                                ] ?? {
                                    dot: 'bg-slate-400',
                                    text: 'text-slate-600',
                                    label: String(commission.status),
                                };
                                return (
                                    <ListRow key={commission.id}>
                                        <ListCell>
                                            {String(
                                                commission.created_at,
                                            ).slice(0, 10)}
                                        </ListCell>
                                        <ListCell primary>
                                            <Link
                                                href={`/expenses/commissions/${commission.id}`}
                                                className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {commission.employee
                                                    ?.employee_code ??
                                                    `#${commission.id}`}
                                            </Link>
                                        </ListCell>
                                        <ListCell>
                                            {commission.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {commission.commission_type ===
                                            'percentage' ? (
                                                <span>
                                                    {money(
                                                        commission.sale_amount ??
                                                            0,
                                                    )}{' '}
                                                    ×{' '}
                                                    {Number(
                                                        commission.commission_rate ??
                                                            0,
                                                    ).toLocaleString('en-US', {
                                                        maximumFractionDigits: 2,
                                                    })}
                                                    %
                                                </span>
                                            ) : (
                                                <span className="capitalize">
                                                    Fixed
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {money(
                                                    commission.commission_amount,
                                                )}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={style.dot}
                                                textClassName={style.text}
                                            >
                                                {style.label}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                    >
                                                        <MoreHorizontal className="size-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>
                                                        Commission actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/expenses/commissions/${commission.id}`}
                                                        >
                                                            <Eye className="size-4" />{' '}
                                                            View details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {canUpdate &&
                                                        isPending(
                                                            commission,
                                                        ) && (
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={`/expenses/commissions/${commission.id}/edit`}
                                                                >
                                                                    <Edit3 className="size-4" />{' '}
                                                                    Edit
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        )}
                                                    {canApprove &&
                                                        isPending(
                                                            commission,
                                                        ) && (
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    transition(
                                                                        commission,
                                                                        'approve',
                                                                    )
                                                                }
                                                            >
                                                                <Wallet className="size-4" />{' '}
                                                                Approve
                                                            </DropdownMenuItem>
                                                        )}
                                                    {canPay &&
                                                        isApproved(
                                                            commission,
                                                        ) && (
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    transition(
                                                                        commission,
                                                                        'pay',
                                                                    )
                                                                }
                                                            >
                                                                <Wallet className="size-4" />{' '}
                                                                Mark as paid
                                                            </DropdownMenuItem>
                                                        )}
                                                    {canDelete &&
                                                        isPending(
                                                            commission,
                                                        ) && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        setDeleting(
                                                                            commission,
                                                                        )
                                                                    }
                                                                    className="text-red-600"
                                                                >
                                                                    <Trash2 className="size-4" />{' '}
                                                                    Delete
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {commissions.from ?? 0}–{commissions.to ?? 0} of{' '}
                        {commissions.total} commissions
                    </span>
                    <span className="flex gap-1">
                        <Page
                            href={
                                commissions.current_page > 1
                                    ? pageHref(commissions.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                commissions.current_page < commissions.last_page
                                    ? pageHref(commissions.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>

            <Dialog
                open={deleting !== null}
                onOpenChange={(open) => !open && setDeleting(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Commission?</DialogTitle>
                                <DialogDescription>
                                    Only pending commissions can be deleted.
                                    Approved and paid entries are locked.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleting(null)}
                        >
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={confirmDelete}>
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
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
    highlight?: 'amber' | 'sky';
}) {
    const color =
        highlight === 'amber'
            ? 'text-amber-700'
            : highlight === 'sky'
              ? 'text-sky-700'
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

Index.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Employee Commissions', href: '/expenses/commissions' },
    ] satisfies BreadcrumbItem[],
};
