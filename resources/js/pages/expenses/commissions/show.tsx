import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Edit3, Trash2, TriangleAlert, Wallet } from 'lucide-react';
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
import type { EmployeeCommission } from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

const statusStyles: Record<
    string,
    { dot: string; text: string; label: string }
> = {
    pending: { dot: 'bg-amber-500', text: 'text-amber-700', label: 'Pending' },
    approved: { dot: 'bg-sky-500', text: 'text-sky-700', label: 'Approved' },
    paid: { dot: 'bg-emerald-500', text: 'text-emerald-700', label: 'Paid' },
};

function money(value: string | number | null): string {
    if (value === null || value === undefined) {
        return '—';
    }
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function Show({
    commission,
    canUpdate,
    canDelete,
    canApprove,
    canPay,
}: {
    commission: EmployeeCommission;
    canUpdate: boolean;
    canDelete: boolean;
    canApprove: boolean;
    canPay: boolean;
}) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const style = statusStyles[String(commission.status)] ?? {
        dot: 'bg-slate-400',
        text: 'text-slate-600',
        label: String(commission.status),
    };

    const transition = (suffix: 'approve' | 'pay') => {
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
        router.delete(`/expenses/commissions/${commission.id}`, {
            onSuccess: () => setConfirmingDelete(false),
            onError: (errors) =>
                toast.error(
                    (errors.commission as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Commission could not be deleted.',
                ),
        });
    };

    const period =
        commission.period_start || commission.period_end
            ? `${String(commission.period_start ?? '').slice(0, 10)} → ${String(commission.period_end ?? '').slice(0, 10)}`
            : null;

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Expenses · Commission #{commission.id}
                    </p>
                    <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
                        {commission.employee?.employee_code ?? 'Commission'}
                        <StatusDot
                            dotClassName={style.dot}
                            textClassName={style.text}
                        >
                            {style.label}
                        </StatusDot>
                    </h1>
                    <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                        {money(commission.commission_amount)}{' '}
                        <span className="text-sm font-normal text-slate-500">
                            {commission.company?.currency ?? ''}
                        </span>
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/expenses/commissions">
                        <ArrowLeft className="size-4" />
                        Back to Commissions
                    </Link>
                </Button>
            </header>

            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 sm:p-6">
                <InfoItem
                    label="Employee"
                    value={commission.employee?.employee_code}
                    mono
                />
                <InfoItem label="Branch" value={commission.branch?.name} />
                <InfoItem
                    label="Type"
                    value={
                        commission.commission_type
                            ? commission.commission_type
                                  .charAt(0)
                                  .toUpperCase() +
                              commission.commission_type.slice(1)
                            : null
                    }
                />
                <InfoItem
                    label="Linked Sale"
                    value={
                        commission.sale
                            ? `${commission.sale.sale_no} (#${commission.sale.id})`
                            : null
                    }
                    mono
                />
                <InfoItem
                    label="Sale Amount"
                    value={
                        commission.sale_amount !== null
                            ? money(commission.sale_amount)
                            : null
                    }
                    mono
                />
                <InfoItem
                    label="Rate %"
                    value={
                        commission.commission_rate !== null
                            ? String(commission.commission_rate)
                            : null
                    }
                    mono
                />
                <InfoItem label="Pay Period" value={period} />
                <InfoItem
                    label="Approved By"
                    value={commission.approver?.name}
                />
                <InfoItem
                    label="Paid At"
                    value={
                        commission.paid_at
                            ? String(commission.paid_at)
                                  .slice(0, 16)
                                  .replace('T', ' ')
                            : null
                    }
                    mono
                />
                <InfoItem
                    label="Recorded"
                    value={String(commission.created_at)
                        .slice(0, 16)
                        .replace('T', ' ')}
                    mono
                />
            </section>

            <section className="flex flex-wrap gap-2">
                {canUpdate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link
                            href={`/expenses/commissions/${commission.id}/edit`}
                        >
                            <Edit3 className="size-4" /> Edit
                        </Link>
                    </Button>
                )}
                {canApprove && (
                    <Button
                        variant="outline"
                        onClick={() => transition('approve')}
                    >
                        <Wallet className="size-4" /> Approve
                    </Button>
                )}
                {canPay && (
                    <Button variant="outline" onClick={() => transition('pay')}>
                        <Wallet className="size-4" /> Mark as Paid
                    </Button>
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

            <Dialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Commission?</DialogTitle>
                                <DialogDescription>
                                    Only pending commissions can be deleted.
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
        { title: 'Employee Commissions', href: '/expenses/commissions' },
        { title: 'Commission Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
