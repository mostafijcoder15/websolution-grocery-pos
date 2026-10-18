import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowDownToLine,
    ArrowUpFromLine,
    Lock,
    TriangleAlert,
    Wallet,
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
import { Input } from '@/components/ui/input';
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
    CashRegisterSession,
    RegisterTransaction,
    SessionBreakdown,
    SessionLinkedExpense,
} from '@/types/cash-register';
import type { BreadcrumbItem } from '@/types/navigation';

const movementLabels: Record<string, string> = {
    cash_in: 'Cash In',
    cash_out: 'Cash Out',
    cash_drop: 'Cash Drop',
    cash_replenishment: 'Replenishment',
    expense: 'Expense',
    sale_cash: 'Cash Sale',
    refund: 'Refund',
};

const movementSign: Record<string, 1 | -1> = {
    cash_in: 1,
    cash_replenishment: 1,
    sale_cash: 1,
    cash_out: -1,
    cash_drop: -1,
    expense: -1,
    refund: -1,
};

function money(value: string | number | null | undefined): string {
    if (value === null || value === undefined) {
        return '—';
    }
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function Show({
    session,
    breakdown,
    movements,
    linkedExpenses,
    movementTypes,
    canMove,
    canClose,
}: {
    session: CashRegisterSession;
    breakdown: SessionBreakdown;
    movements: RegisterTransaction[];
    linkedExpenses: SessionLinkedExpense[];
    movementTypes: string[];
    canMove: boolean;
    canClose: boolean;
}) {
    const [moving, setMoving] = useState(false);
    const [moveType, setMoveType] = useState('cash_in');
    const [moveAmount, setMoveAmount] = useState('');
    const [moveNote, setMoveNote] = useState('');
    const [closing, setClosing] = useState(false);
    const [actualCash, setActualCash] = useState('');
    const [closeNote, setCloseNote] = useState('');

    const isOpen = session.status === 'open';
    const expected = Number(breakdown.expected_cash);
    const actual = actualCash.trim() === '' ? null : Number(actualCash);
    const difference =
        actual === null || Number.isNaN(actual)
            ? null
            : actual - (Number.isNaN(expected) ? 0 : expected);

    const confirmMovement = () => {
        if (moveAmount.trim() === '' || Number(moveAmount) <= 0) {
            toast.error('Enter an amount greater than zero.');
            return;
        }
        router.post(
            `/cash-registers/sessions/${session.id}/movements`,
            {
                type: moveType,
                amount: moveAmount,
                note: moveNote || undefined,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setMoving(false);
                    setMoveAmount('');
                    setMoveNote('');
                },
                onError: (errors) =>
                    toast.error(
                        (errors.amount as string) ??
                            (errors.session as string) ??
                            (Object.values(errors)[0] as string) ??
                            'Movement could not be recorded.',
                    ),
            },
        );
    };

    const confirmClose = () => {
        if (actualCash.trim() === '' || Number(actualCash) < 0) {
            toast.error('Enter the counted cash amount.');
            return;
        }
        router.patch(
            `/cash-registers/sessions/${session.id}/close`,
            { actual_cash: actualCash, note: closeNote || undefined },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setClosing(false);
                    setActualCash('');
                    setCloseNote('');
                },
                onError: (errors) =>
                    toast.error(
                        (errors.actual_cash as string) ??
                            (errors.session as string) ??
                            (Object.values(errors)[0] as string) ??
                            'Session could not be closed.',
                    ),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales · Session #{session.id}
                    </p>
                    <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
                        {session.register?.name ?? 'Session'}
                        <StatusDot
                            dotClassName={
                                isOpen ? 'bg-amber-500' : 'bg-slate-400'
                            }
                            textClassName={
                                isOpen ? 'text-amber-700' : 'text-slate-500'
                            }
                        >
                            {String(session.status)}
                        </StatusDot>
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Opened{' '}
                        {String(session.opened_at ?? '')
                            .slice(0, 16)
                            .replace('T', ' ')}{' '}
                        by {session.openedBy?.name ?? '—'}
                        {!isOpen &&
                            ` · Closed ${String(session.closed_at ?? '')
                                .slice(0, 16)
                                .replace(
                                    'T',
                                    ' ',
                                )} by ${session.closedBy?.name ?? '—'}`}
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/cash-registers">
                        <ArrowLeft className="size-4" />
                        Back to Registers
                    </Link>
                </Button>
            </header>

            <ListCard className="rounded-xl shadow-sm">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                        {isOpen ? 'Live Drawer Position' : 'Closing Z-Report'}
                    </h2>
                    {!isOpen && session.difference !== null && (
                        <span
                            className={`font-mono text-sm font-bold ${Number(session.difference) < 0 ? 'text-red-600' : Number(session.difference) > 0 ? 'text-emerald-600' : 'text-slate-600'}`}
                        >
                            {Number(session.difference) === 0
                                ? 'Balanced'
                                : `Diff ${money(session.difference)}`}
                        </span>
                    )}
                </div>
                <div className="grid gap-px bg-slate-100 sm:grid-cols-2">
                    <BreakdownRow
                        label="Opening cash"
                        value={money(breakdown.opening_cash)}
                    />
                    <BreakdownRow
                        label="Cash sales"
                        value={`+ ${money(breakdown.cash_sales)}`}
                        positive
                    />
                    <BreakdownRow
                        label="Cash refunds"
                        value={`− ${money(breakdown.cash_refunds)}`}
                        negative
                    />
                    <BreakdownRow
                        label="Cash in"
                        value={`+ ${money(breakdown.cash_in)}`}
                        positive
                    />
                    <BreakdownRow
                        label="Cash out"
                        value={`− ${money(breakdown.cash_out)}`}
                        negative
                    />
                    <BreakdownRow
                        label="Replenishment"
                        value={`+ ${money(breakdown.cash_replenishment)}`}
                        positive
                    />
                    <BreakdownRow
                        label="Cash drops"
                        value={`− ${money(breakdown.cash_drop)}`}
                        negative
                    />
                    <BreakdownRow
                        label="Cash expenses"
                        value={`− ${money(breakdown.expenses)}`}
                        negative
                    />
                    <BreakdownRow
                        label="Expected in drawer"
                        value={money(breakdown.expected_cash)}
                        bold
                    />
                    <BreakdownRow
                        label="Non-cash (card / mobile / bank)"
                        value={`${money(breakdown.card_sales)} / ${money(breakdown.mobile_sales)} / ${money(breakdown.bank_sales)}`}
                    />
                    <BreakdownRow
                        label="Sales count"
                        value={String(breakdown.sales_count)}
                    />
                    {!isOpen && (
                        <>
                            <BreakdownRow
                                label="Counted cash"
                                value={money(session.actual_cash)}
                                bold
                            />
                        </>
                    )}
                </div>
            </ListCard>

            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-3 sm:p-6">
                <InfoItem label="Branch" value={session.branch?.name} />
                <InfoItem label="Company" value={session.company?.name} />
                <InfoItem label="Session Note" value={session.note} />
            </section>

            {isOpen && (canMove || canClose) && (
                <section className="flex flex-wrap gap-2">
                    {canMove && (
                        <Button
                            variant="outline"
                            onClick={() => setMoving(true)}
                        >
                            <Wallet className="size-4" /> Record Cash Movement
                        </Button>
                    )}
                    {canClose && (
                        <Button
                            onClick={() => setClosing(true)}
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            <Lock className="size-4" /> Close & Reconcile
                        </Button>
                    )}
                </section>
            )}

            <ListCard className="rounded-xl shadow-sm">
                <div className="border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                        Cash Movements ({movements.length})
                    </h2>
                </div>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Time</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Note</ListHeadCell>
                        <ListHeadCell>By</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Amount
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {movements.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-8 text-center text-sm text-slate-500"
                                >
                                    No manual movements recorded.
                                </td>
                            </tr>
                        ) : (
                            movements.map((movement) => {
                                const sign = movementSign[movement.type] ?? 1;
                                return (
                                    <ListRow key={movement.id}>
                                        <ListCell>
                                            {String(movement.created_at)
                                                .slice(5, 16)
                                                .replace('T', ' ')}
                                        </ListCell>
                                        <ListCell>
                                            <span className="inline-flex items-center gap-1.5">
                                                {sign === 1 ? (
                                                    <ArrowDownToLine className="size-3.5 text-emerald-600" />
                                                ) : (
                                                    <ArrowUpFromLine className="size-3.5 text-red-500" />
                                                )}
                                                {movementLabels[
                                                    movement.type
                                                ] ?? movement.type}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {movement.note ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {movement.creator?.name ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <span
                                                className={`font-mono ${sign === 1 ? 'text-emerald-700' : 'text-red-600'}`}
                                            >
                                                {sign === 1 ? '+' : '−'}
                                                {money(movement.amount)}
                                            </span>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
            </ListCard>

            {linkedExpenses.length > 0 && (
                <ListCard className="rounded-xl shadow-sm">
                    <div className="border-b border-slate-100 px-5 py-3">
                        <h2 className="text-sm font-semibold text-slate-900">
                            Linked Cash Expenses ({linkedExpenses.length})
                        </h2>
                    </div>
                    <ListTable>
                        <ListHead>
                            <ListHeadCell>Date</ListHeadCell>
                            <ListHeadCell>Reference</ListHeadCell>
                            <ListHeadCell>Category</ListHeadCell>
                            <ListHeadCell>Status</ListHeadCell>
                            <ListHeadCell className="text-right">
                                Amount
                            </ListHeadCell>
                        </ListHead>
                        <ListBody>
                            {linkedExpenses.map((expense) => (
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
                                        {expense.category?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>{expense.status ?? '—'}</ListCell>
                                    <ListCell className="text-right">
                                        <span className="font-mono text-red-600">
                                            −{money(expense.amount)}
                                        </span>
                                    </ListCell>
                                </ListRow>
                            ))}
                        </ListBody>
                    </ListTable>
                </ListCard>
            )}

            <Dialog open={moving} onOpenChange={setMoving}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Record Cash Movement</DialogTitle>
                        <DialogDescription>
                            Posts a ledger row against this open session.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="move-type"
                                className="text-sm font-medium text-slate-700"
                            >
                                Movement type
                            </label>
                            <select
                                id="move-type"
                                value={moveType}
                                onChange={(event) =>
                                    setMoveType(event.target.value)
                                }
                                className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm"
                            >
                                {movementTypes.map((type) => (
                                    <option key={type} value={type}>
                                        {movementLabels[type] ?? type}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="move-amount"
                                className="text-sm font-medium text-slate-700"
                            >
                                Amount
                            </label>
                            <Input
                                id="move-amount"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={moveAmount}
                                inputMode="decimal"
                                placeholder="e.g. 1000.00"
                                onChange={(event) =>
                                    setMoveAmount(event.target.value)
                                }
                                className="h-9 font-mono"
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="move-note"
                                className="text-sm font-medium text-slate-700"
                            >
                                Note
                            </label>
                            <Input
                                id="move-note"
                                value={moveNote}
                                maxLength={1000}
                                placeholder="Optional note..."
                                onChange={(event) =>
                                    setMoveNote(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setMoving(false)}
                        >
                            Cancel
                        </Button>
                        <Button onClick={confirmMovement}>
                            Record Movement
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={closing} onOpenChange={setClosing}>
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-amber-600" />
                            <div>
                                <DialogTitle>Close & Reconcile</DialogTitle>
                                <DialogDescription>
                                    Expected {money(breakdown.expected_cash)}.
                                    Closed sessions cannot be reopened.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="actual-cash"
                                className="text-sm font-medium text-slate-700"
                            >
                                Counted cash
                            </label>
                            <Input
                                id="actual-cash"
                                type="number"
                                min="0"
                                step="0.01"
                                value={actualCash}
                                inputMode="decimal"
                                placeholder="e.g. 15480.00"
                                onChange={(event) =>
                                    setActualCash(event.target.value)
                                }
                                className="h-9 font-mono"
                            />
                        </div>
                        {difference !== null && (
                            <p
                                className={`rounded-lg px-3 py-2 font-mono text-sm font-bold ${difference < 0 ? 'bg-red-50 text-red-700' : difference > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}
                            >
                                {difference === 0
                                    ? 'Balanced — no difference.'
                                    : `Difference: ${difference > 0 ? '+' : '−'}${money(Math.abs(difference))}`}
                            </p>
                        )}
                        <div className="grid gap-1.5">
                            <label
                                htmlFor="close-note"
                                className="text-sm font-medium text-slate-700"
                            >
                                Closing note
                            </label>
                            <Input
                                id="close-note"
                                value={closeNote}
                                maxLength={1000}
                                placeholder="Optional note..."
                                onChange={(event) =>
                                    setCloseNote(event.target.value)
                                }
                                className="h-9"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setClosing(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={confirmClose}
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            Close Session
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function BreakdownRow({
    label,
    value,
    positive,
    negative,
    bold,
}: {
    label: string;
    value: string;
    positive?: boolean;
    negative?: boolean;
    bold?: boolean;
}) {
    return (
        <div className="flex items-center justify-between gap-2 bg-white px-5 py-2.5">
            <span className="text-sm text-slate-500">{label}</span>
            <span
                className={`font-mono text-sm ${bold ? 'font-bold text-slate-900' : positive ? 'text-emerald-700' : negative ? 'text-red-600' : 'text-slate-700'}`}
            >
                {value}
            </span>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/cash-registers' },
        { title: 'Cash Registers', href: '/cash-registers' },
        { title: 'Sessions', href: '/cash-registers/sessions' },
        { title: 'Session Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
