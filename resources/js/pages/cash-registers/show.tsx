import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    DoorOpen,
    Edit3,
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
import type {
    CashRegister,
    CashRegisterSessionPage,
} from '@/types/cash-register';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Show({
    register,
    sessions,
    canUpdate,
    canDelete,
    canOpen,
}: {
    register: CashRegister;
    sessions: CashRegisterSessionPage;
    canUpdate: boolean;
    canDelete: boolean;
    canOpen: boolean;
}) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const toggleStatus = () => {
        router.patch(
            `/cash-registers/${register.id}/status`,
            { is_active: !register.is_active },
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (errors.register as string) ??
                            'Register status could not be changed.',
                    ),
            },
        );
    };

    const confirmDelete = () => {
        router.delete(`/cash-registers/${register.id}`, {
            onSuccess: () => setConfirmingDelete(false),
            onError: (errors) =>
                toast.error(
                    (errors.register as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Register could not be deleted.',
                ),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales · {register.code}
                    </p>
                    <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
                        {register.name}
                        <StatusDot
                            dotClassName={
                                register.is_active
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-400'
                            }
                            textClassName={
                                register.is_active
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                            }
                        >
                            {register.is_active ? 'Active' : 'Inactive'}
                        </StatusDot>
                    </h1>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/cash-registers">
                        <ArrowLeft className="size-4" />
                        Back to Registers
                    </Link>
                </Button>
            </header>

            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 sm:p-6">
                <InfoItem label="Branch" value={register.branch?.name} />
                <InfoItem label="Location" value={register.location} />
                <InfoItem
                    label="Assigned Cashier"
                    value={register.assignedUser?.name}
                />
                <InfoItem label="Company" value={register.company?.name} />
            </section>

            <section className="flex flex-wrap gap-2">
                {canUpdate && (
                    <>
                        <Button
                            asChild
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href={`/cash-registers/${register.id}/edit`}>
                                <Edit3 className="size-4" /> Edit
                            </Link>
                        </Button>
                        <Button variant="outline" onClick={toggleStatus}>
                            {register.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                    </>
                )}
                {canOpen && register.is_active && (
                    <Button variant="outline" asChild>
                        <Link href="/cash-registers/sessions/create">
                            <DoorOpen className="size-4" /> Open Session
                        </Link>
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

            <ListCard className="rounded-xl shadow-sm">
                <div className="border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                        Session History
                    </h2>
                </div>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Session</ListHeadCell>
                        <ListHeadCell>Opened</ListHeadCell>
                        <ListHeadCell>Expected</ListHeadCell>
                        <ListHeadCell>Actual</ListHeadCell>
                        <ListHeadCell>Difference</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {sessions.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-8 text-center text-sm text-slate-500"
                                >
                                    No sessions recorded on this register yet.
                                </td>
                            </tr>
                        ) : (
                            sessions.data.map((session) => (
                                <ListRow key={session.id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/cash-registers/sessions/${session.id}`}
                                            className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            #{session.id}
                                        </Link>
                                        <span className="block text-xs text-slate-400">
                                            {session.openedBy?.name ?? '—'}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {String(session.opened_at ?? '')
                                            .slice(0, 16)
                                            .replace('T', ' ')}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {session.expected_cash !== null
                                                ? Number(
                                                      session.expected_cash,
                                                  ).toLocaleString('en-US', {
                                                      minimumFractionDigits: 2,
                                                      maximumFractionDigits: 2,
                                                  })
                                                : '—'}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {session.actual_cash !== null
                                                ? Number(
                                                      session.actual_cash,
                                                  ).toLocaleString('en-US', {
                                                      minimumFractionDigits: 2,
                                                      maximumFractionDigits: 2,
                                                  })
                                                : '—'}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {session.difference !== null ? (
                                            <span
                                                className={`font-mono font-semibold ${Number(session.difference) < 0 ? 'text-red-600' : Number(session.difference) > 0 ? 'text-emerald-600' : 'text-slate-600'}`}
                                            >
                                                {Number(
                                                    session.difference,
                                                ).toLocaleString('en-US', {
                                                    minimumFractionDigits: 2,
                                                    maximumFractionDigits: 2,
                                                })}
                                            </span>
                                        ) : (
                                            '—'
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                session.status === 'open'
                                                    ? 'bg-amber-500'
                                                    : 'bg-slate-400'
                                            }
                                            textClassName={
                                                session.status === 'open'
                                                    ? 'text-amber-700'
                                                    : 'text-slate-500'
                                            }
                                        >
                                            {String(session.status)}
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
                                <DialogTitle>Delete Register?</DialogTitle>
                                <DialogDescription>
                                    Registers with recorded sessions cannot be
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
        { title: 'Sales', href: '/cash-registers' },
        { title: 'Cash Registers', href: '/cash-registers' },
        { title: 'Register Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
