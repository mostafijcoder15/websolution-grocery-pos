import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Edit3, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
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
    ListBody,
    ListCard,
    ListCell,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
    StatusDot,
} from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { Expense, ExpenseCategory } from '@/types/expense';

function money(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function Show({
    category,
    recentExpenses,
    canUpdate,
    canDelete,
}: {
    category: ExpenseCategory;
    recentExpenses: Expense[];
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const toggleStatus = () => {
        router.patch(
            `/expense-categories/${category.id}/status`,
            { is_active: !category.is_active },
            {
                preserveScroll: true,
                onError: () =>
                    toast.error('Category status could not be changed.'),
            },
        );
    };

    const confirmDelete = () => {
        router.delete(`/expense-categories/${category.id}`, {
            onSuccess: () => setConfirmingDelete(false),
            onError: (errors) =>
                toast.error(
                    (errors.category as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Category could not be deleted.',
                ),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Expenses · Category #{category.id}
                    </p>
                    <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
                        {category.name}
                        <StatusDot
                            dotClassName={
                                category.is_active
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-400'
                            }
                            textClassName={
                                category.is_active
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                            }
                        >
                            {category.is_active ? 'Active' : 'Inactive'}
                        </StatusDot>
                    </h1>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/expense-categories">
                        <ArrowLeft className="size-4" />
                        Back to Categories
                    </Link>
                </Button>
            </header>

            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 sm:p-6">
                <InfoItem
                    label="Type"
                    value={
                        category.type
                            ? category.type.charAt(0).toUpperCase() +
                              category.type.slice(1)
                            : null
                    }
                />
                <InfoItem
                    label="Branch Scope"
                    value={category.branch?.name ?? 'Company-wide'}
                />
                <InfoItem label="Company" value={category.company?.name} />
                <InfoItem
                    label="Linked Expenses"
                    value={String(
                        category.expenses_count ?? recentExpenses.length,
                    )}
                />
            </section>

            <section className="flex flex-wrap gap-2">
                {canUpdate && (
                    <>
                        <Button
                            asChild
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            <Link
                                href={`/expense-categories/${category.id}/edit`}
                            >
                                <Edit3 className="size-4" /> Edit
                            </Link>
                        </Button>
                        <Button variant="outline" onClick={toggleStatus}>
                            {category.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                    </>
                )}
                {canDelete && (
                    <Button
                        variant="destructive"
                        onClick={() => setConfirmingDelete(true)}
                    >
                        <Trash2 className="size-4" /> Delete
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <div className="border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                        Recent Expenses
                    </h2>
                </div>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Reference</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Amount</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {recentExpenses.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-8 text-center text-sm text-slate-500"
                                >
                                    No expenses linked to this category yet.
                                </td>
                            </tr>
                        ) : (
                            recentExpenses.map((expense) => (
                                <ListRow key={expense.id}>
                                    <ListCell>
                                        {String(expense.expense_date).slice(
                                            0,
                                            10,
                                        )}
                                    </ListCell>
                                    <ListCell primary>
                                        <Link
                                            href={`/expenses/${expense.id}`}
                                            className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {expense.reference ??
                                                `#${expense.id}`}
                                        </Link>
                                    </ListCell>
                                    <ListCell>
                                        {expense.branch?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {money(expense.amount)}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                expense.status === 'approved'
                                                    ? 'bg-emerald-500'
                                                    : expense.status ===
                                                        'pending_approval'
                                                      ? 'bg-amber-500'
                                                      : expense.status ===
                                                          'rejected'
                                                        ? 'bg-red-500'
                                                        : 'bg-slate-400'
                                            }
                                            textClassName="text-slate-600"
                                        >
                                            {String(expense.status)}
                                        </StatusDot>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
            </ListCard>

            <Dialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Category?</DialogTitle>
                                <DialogDescription>
                                    Categories linked to expenses cannot be
                                    deleted.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setConfirmingDelete(false)}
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

Show.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Expense Categories', href: '/expense-categories' },
        { title: 'Category Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
