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
import type { Employee, EmployeeCommission } from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

function money(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function Show({
    employee,
    recentCommissions,
    totals,
    canUpdate,
    canDelete,
}: {
    employee: Employee;
    recentCommissions: EmployeeCommission[];
    totals: {
        pending: string | number;
        approved: string | number;
        paid: string | number;
    };
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const toggleStatus = () => {
        router.patch(
            `/employees/${employee.id}/status`,
            { is_active: !employee.is_active },
            {
                preserveScroll: true,
                onError: () =>
                    toast.error('Employee status could not be changed.'),
            },
        );
    };

    const confirmDelete = () => {
        router.delete(`/employees/${employee.id}`, {
            onSuccess: () => setConfirmingDelete(false),
            onError: (errors) =>
                toast.error(
                    (errors.employee as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Employee could not be deleted.',
                ),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management · {employee.employee_code}
                    </p>
                    <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
                        {employee.user?.name ?? employee.employee_code}
                        <StatusDot
                            dotClassName={
                                employee.is_active
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-400'
                            }
                            textClassName={
                                employee.is_active
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                            }
                        >
                            {employee.is_active ? 'Active' : 'Inactive'}
                        </StatusDot>
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {employee.designation ?? 'No designation'}
                        {employee.department ? ` · ${employee.department}` : ''}
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/employees">
                        <ArrowLeft className="size-4" />
                        Back to Employees
                    </Link>
                </Button>
            </header>

            <section className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Pending
                    </span>
                    <span className="block font-mono text-lg font-bold text-amber-700">
                        {money(totals.pending)}
                    </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">
                        Approved
                    </span>
                    <span className="block font-mono text-lg font-bold text-emerald-700">
                        {money(totals.approved)}
                    </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                    <span className="block text-xs text-slate-500">Paid</span>
                    <span className="block font-mono text-lg font-bold text-slate-900">
                        {money(totals.paid)}
                    </span>
                </div>
            </section>

            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 sm:p-6">
                <InfoItem
                    label="Employee Code"
                    value={employee.employee_code}
                    mono
                />
                <InfoItem label="Branch" value={employee.branch?.name} />
                <InfoItem label="Linked Login" value={employee.user?.name} />
                <InfoItem
                    label="Hire Date"
                    value={
                        employee.hire_date
                            ? String(employee.hire_date).slice(0, 10)
                            : null
                    }
                />
                <InfoItem
                    label="Default Rate %"
                    value={
                        employee.commission_rate !== null
                            ? String(employee.commission_rate)
                            : null
                    }
                    mono
                />
                <InfoItem label="Company" value={employee.company?.name} />
            </section>

            <section className="flex flex-wrap gap-2">
                {canUpdate && (
                    <>
                        <Button
                            asChild
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href={`/employees/${employee.id}/edit`}>
                                <Edit3 className="size-4" /> Edit
                            </Link>
                        </Button>
                        <Button variant="outline" onClick={toggleStatus}>
                            {employee.is_active ? 'Deactivate' : 'Activate'}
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
                        Recent Commissions
                    </h2>
                </div>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Amount</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {recentCommissions.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={4}
                                    className="px-5 py-8 text-center text-sm text-slate-500"
                                >
                                    No commissions recorded yet.
                                </td>
                            </tr>
                        ) : (
                            recentCommissions.map((commission) => (
                                <ListRow key={commission.id}>
                                    <ListCell>
                                        {String(commission.created_at).slice(
                                            0,
                                            10,
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        <span className="capitalize">
                                            {commission.commission_type ?? '—'}
                                        </span>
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
                                            dotClassName={
                                                commission.status === 'paid'
                                                    ? 'bg-emerald-500'
                                                    : commission.status ===
                                                        'approved'
                                                      ? 'bg-sky-500'
                                                      : 'bg-amber-500'
                                            }
                                            textClassName="text-slate-600"
                                        >
                                            {String(commission.status)}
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
                                <DialogTitle>Delete Employee?</DialogTitle>
                                <DialogDescription>
                                    Employees with unpaid commissions cannot be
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
        { title: 'Management', href: '/employees' },
        { title: 'Employees', href: '/employees' },
        { title: 'Employee Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
