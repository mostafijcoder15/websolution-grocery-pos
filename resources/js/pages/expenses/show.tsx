import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Edit3,
    Receipt,
    Repeat,
    Send,
    ThumbsDown,
    ThumbsUp,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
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
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { Expense } from '@/types/expense';

const statusStyles: Record<
    string,
    { dot: string; text: string; label: string }
> = {
    draft: { dot: 'bg-slate-400', text: 'text-slate-600', label: 'Draft' },
    pending_approval: {
        dot: 'bg-amber-500',
        text: 'text-amber-700',
        label: 'Pending Approval',
    },
    approved: {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700',
        label: 'Approved',
    },
    rejected: { dot: 'bg-red-500', text: 'text-red-700', label: 'Rejected' },
};

function money(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function Show({
    expense,
    canUpdate,
    canDelete,
    canSubmit,
    canApprove,
}: {
    expense: Expense;
    canUpdate: boolean;
    canDelete: boolean;
    canSubmit: boolean;
    canApprove: boolean;
}) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [rejecting, setRejecting] = useState(false);
    const [rejectionReason, setRejectionReason] = useState('');

    const style = statusStyles[String(expense.status)] ?? {
        dot: 'bg-slate-400',
        text: 'text-slate-600',
        label: String(expense.status),
    };

    const patch = (suffix: string, data: Record<string, string> = {}) => {
        router.patch(`/expenses/${expense.id}/${suffix}`, data, {
            preserveScroll: true,
            onSuccess: () => {
                setRejecting(false);
                setRejectionReason('');
            },
            onError: (errors) =>
                toast.error(
                    (errors.status as string) ??
                        (errors.expense as string) ??
                        (errors.rejection_reason as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Action could not be completed.',
                ),
        });
    };

    const confirmReject = () => {
        if (rejectionReason.trim() === '') {
            toast.error('A rejection reason is required.');
            return;
        }
        patch('reject', { rejection_reason: rejectionReason.trim() });
    };

    const confirmDelete = () => {
        router.delete(`/expenses/${expense.id}`, {
            onSuccess: () => setConfirmingDelete(false),
            onError: (errors) =>
                toast.error(
                    (errors.expense as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Expense could not be deleted.',
                ),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Expenses · #{expense.id}
                    </p>
                    <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
                        {expense.reference ?? `Expense #${expense.id}`}
                        <StatusDot
                            dotClassName={style.dot}
                            textClassName={style.text}
                        >
                            {style.label}
                        </StatusDot>
                        {expense.recurring && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                                <Repeat className="size-3" />
                                Recurring
                            </span>
                        )}
                    </h1>
                    <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                        {money(expense.amount)}{' '}
                        <span className="text-sm font-normal text-slate-500">
                            {expense.company?.currency ?? ''}
                        </span>
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/expenses">
                        <ArrowLeft className="size-4" />
                        Back to Expenses
                    </Link>
                </Button>
            </header>

            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 sm:p-6">
                <InfoItem
                    label="Expense Date"
                    value={String(expense.expense_date).slice(0, 10)}
                />
                <InfoItem label="Category" value={expense.category?.name} />
                <InfoItem label="Branch" value={expense.branch?.name} />
                <InfoItem
                    label="Payment Method"
                    value={expense.payment_method}
                />
                <InfoItem
                    label="Register Session"
                    value={
                        expense.register_session_id
                            ? `#${expense.register_session_id} · ${expense.registerSession?.status ?? ''}`
                            : null
                    }
                />
                <InfoItem label="Reference" value={expense.reference} mono />
                <InfoItem label="Created By" value={expense.creator?.name} />
                <InfoItem label="Reviewed By" value={expense.approver?.name} />
                <div className="sm:col-span-2">
                    <InfoItem label="Notes" value={expense.note} />
                </div>
                {expense.receipt_image && (
                    <div className="sm:col-span-2">
                        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                            Receipt
                        </p>
                        <a
                            href={`/expenses/${expense.id}/receipt`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-[#1e3a5f] hover:bg-slate-50"
                        >
                            <Receipt className="size-4" />
                            View receipt
                        </a>
                    </div>
                )}
            </section>

            <section className="flex flex-wrap gap-2">
                {canUpdate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href={`/expenses/${expense.id}/edit`}>
                            <Edit3 className="size-4" /> Edit
                        </Link>
                    </Button>
                )}
                {canSubmit && (
                    <Button variant="outline" onClick={() => patch('submit')}>
                        <Send className="size-4" /> Submit for Approval
                    </Button>
                )}
                {canApprove && (
                    <>
                        <Button
                            variant="outline"
                            onClick={() => patch('approve')}
                        >
                            <ThumbsUp className="size-4" /> Approve
                        </Button>
                        <Button
                            variant="outline"
                            className="text-red-600"
                            onClick={() => setRejecting(true)}
                        >
                            <ThumbsDown className="size-4" /> Reject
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

            <Dialog open={rejecting} onOpenChange={setRejecting}>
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
                                setRejecting(false);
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

            <Dialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Expense?</DialogTitle>
                                <DialogDescription>
                                    This expense will be soft-deleted and kept
                                    for history.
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
        { title: 'All Expenses', href: '/expenses' },
        { title: 'Expense Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
