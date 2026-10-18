import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    Eye,
    FileDown,
    MoreHorizontal,
    Plus,
    Receipt,
    Repeat,
    Search,
    Send,
    ThumbsDown,
    ThumbsUp,
    Trash2,
    TriangleAlert,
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Expense,
    ExpenseBranchOption,
    ExpenseCategoryOption,
    ExpenseFilters,
    ExpensePage,
    ExpenseSummary,
    ExpenseUserOption,
} from '@/types/expense';

const statusStyles: Record<
    string,
    { dot: string; text: string; label: string }
> = {
    draft: { dot: 'bg-slate-400', text: 'text-slate-600', label: 'Draft' },
    pending_approval: {
        dot: 'bg-amber-500',
        text: 'text-amber-700',
        label: 'Pending',
    },
    approved: {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700',
        label: 'Approved',
    },
    rejected: { dot: 'bg-red-500', text: 'text-red-700', label: 'Rejected' },
};

const paymentLabels: Record<string, string> = {
    cash: 'Cash',
    bank: 'Bank',
    card: 'Card',
    mobile: 'Mobile',
};

function money(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function formatDate(value: string): string {
    return value.slice(0, 10);
}

export default function Index({
    expenses,
    filters,
    summary,
    branchOptions,
    categoryOptions,
    userOptions,
    paymentMethods,
    statuses,
    canCreate,
    canUpdate,
    canDelete,
    canSubmit,
    canApprove,
    canExport,
}: {
    expenses: ExpensePage;
    filters: ExpenseFilters;
    summary: ExpenseSummary;
    branchOptions: ExpenseBranchOption[];
    categoryOptions: ExpenseCategoryOption[];
    userOptions: ExpenseUserOption[];
    paymentMethods: string[];
    statuses: string[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canSubmit: boolean;
    canApprove: boolean;
    canExport: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<Expense | null>(null);
    const [rejecting, setRejecting] = useState<Expense | null>(null);
    const [rejectionReason, setRejectionReason] = useState('');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/expenses',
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
        `/expenses?${new URLSearchParams(queryParams({ page: String(page) })).toString()}`;

    const confirmDelete = () => {
        if (!deleting) {
            return;
        }
        router.delete(`/expenses/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.expense as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Expense could not be deleted.',
                ),
        });
    };

    const submitExpense = (expense: Expense) => {
        router.patch(
            `/expenses/${expense.id}/submit`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (errors.status as string) ??
                            (Object.values(errors)[0] as string) ??
                            'Expense could not be submitted.',
                    ),
            },
        );
    };

    const approveExpense = (expense: Expense) => {
        router.patch(
            `/expenses/${expense.id}/approve`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (errors.expense as string) ??
                            (errors.status as string) ??
                            (Object.values(errors)[0] as string) ??
                            'Expense could not be approved.',
                    ),
            },
        );
    };

    const confirmReject = () => {
        if (!rejecting) {
            return;
        }
        if (rejectionReason.trim() === '') {
            toast.error('A rejection reason is required.');
            return;
        }
        router.patch(
            `/expenses/${rejecting.id}/reject`,
            { rejection_reason: rejectionReason.trim() },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRejecting(null);
                    setRejectionReason('');
                },
                onError: (errors) =>
                    toast.error(
                        (errors.rejection_reason as string) ??
                            (errors.expense as string) ??
                            (Object.values(errors)[0] as string) ??
                            'Expense could not be rejected.',
                    ),
            },
        );
    };

    const exportUrl = () =>
        `/expenses/export?${new URLSearchParams(queryParams()).toString()}`;

    const isEditable = (expense: Expense) =>
        expense.status === 'draft' || expense.status === 'rejected';
    const isPending = (expense: Expense) =>
        expense.status === 'pending_approval';

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Expenses
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        All Expenses
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Track, approve and report branch expenditure.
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
                            <Link href="/expenses/create">
                                <Plus className="size-4" /> Add Expense
                            </Link>
                        </Button>
                    )}
                </div>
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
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
                                (method) =>
                                    [
                                        method,
                                        paymentLabels[method] ?? method,
                                    ] as string[],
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
                        <ListHeadCell>Reference</ListHeadCell>
                        <ListHeadCell>Category</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Method</ListHeadCell>
                        <ListHeadCell>Amount</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created By</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {expenses.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No expenses found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Record an expense or adjust your
                                        filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            expenses.data.map((expense) => {
                                const style = statusStyles[
                                    String(expense.status)
                                ] ?? {
                                    dot: 'bg-slate-400',
                                    text: 'text-slate-600',
                                    label: String(expense.status),
                                };
                                return (
                                    <ListRow key={expense.id}>
                                        <ListCell>
                                            {formatDate(
                                                typeof expense.expense_date ===
                                                    'string'
                                                    ? expense.expense_date
                                                    : '',
                                            )}
                                        </ListCell>
                                        <ListCell primary>
                                            <Link
                                                href={`/expenses/${expense.id}`}
                                                className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {expense.reference ?? (
                                                    <span className="font-mono text-slate-500">
                                                        #{expense.id}
                                                    </span>
                                                )}
                                            </Link>
                                            <span className="flex items-center gap-1.5">
                                                {expense.receipt_image && (
                                                    <Receipt className="size-3 text-slate-400" />
                                                )}
                                                {expense.recurring && (
                                                    <Repeat className="size-3 text-violet-500" />
                                                )}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {expense.category?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {expense.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {paymentLabels[
                                                String(expense.payment_method)
                                            ] ??
                                                expense.payment_method ??
                                                '—'}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {money(expense.amount)}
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
                                        <ListCell>
                                            {expense.creator?.name ?? '—'}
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
                                                        Expense actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/expenses/${expense.id}`}
                                                        >
                                                            <Eye className="size-4" />{' '}
                                                            View details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {canUpdate &&
                                                        isEditable(expense) && (
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={`/expenses/${expense.id}/edit`}
                                                                >
                                                                    <Edit3 className="size-4" />{' '}
                                                                    Edit
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        )}
                                                    {canSubmit &&
                                                        isEditable(expense) && (
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    submitExpense(
                                                                        expense,
                                                                    )
                                                                }
                                                            >
                                                                <Send className="size-4" />{' '}
                                                                Submit for
                                                                approval
                                                            </DropdownMenuItem>
                                                        )}
                                                    {canApprove &&
                                                        isPending(expense) && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        approveExpense(
                                                                            expense,
                                                                        )
                                                                    }
                                                                >
                                                                    <ThumbsUp className="size-4" />{' '}
                                                                    Approve
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        setRejecting(
                                                                            expense,
                                                                        )
                                                                    }
                                                                >
                                                                    <ThumbsDown className="size-4" />{' '}
                                                                    Reject
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                    {expense.receipt_image && (
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <a
                                                                href={`/expenses/${expense.id}/receipt`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                            >
                                                                <Receipt className="size-4" />{' '}
                                                                View receipt
                                                            </a>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {canDelete &&
                                                        isEditable(expense) && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        setDeleting(
                                                                            expense,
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
                        Showing {expenses.from ?? 0}–{expenses.to ?? 0} of{' '}
                        {expenses.total} expenses
                    </span>
                    <span className="flex gap-1">
                        <Page
                            href={
                                expenses.current_page > 1
                                    ? pageHref(expenses.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                expenses.current_page < expenses.last_page
                                    ? pageHref(expenses.current_page + 1)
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
                                <DialogTitle>Delete Expense?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete expense{' '}
                                    {deleting?.reference ?? `#${deleting?.id}`}{' '}
                                    of {deleting && money(deleting.amount)}?
                                    Only drafts and rejected expenses can be
                                    deleted.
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

            <Dialog
                open={rejecting !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setRejecting(null);
                        setRejectionReason('');
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-amber-600" />
                            <div>
                                <DialogTitle>Reject Expense?</DialogTitle>
                                <DialogDescription>
                                    A reason is required and will be kept in the
                                    audit log.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <textarea
                        value={rejectionReason}
                        onChange={(event) =>
                            setRejectionReason(event.target.value)
                        }
                        maxLength={1000}
                        rows={3}
                        placeholder="e.g. Duplicate claim, missing receipt..."
                        className="border-input focus-visible:ring-ring min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2"
                    />
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setRejecting(null);
                                setRejectionReason('');
                            }}
                        >
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={confirmReject}>
                            Reject Expense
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
        { title: 'All Expenses', href: '/expenses' },
    ] satisfies BreadcrumbItem[],
};
