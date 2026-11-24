import { Form, Link } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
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
} from '@/components/ui/list-card';

type LedgerRow = {
    id: number;
    type: string;
    amount: string;
    balance_before: string;
    balance_after: string;
    reference_number: string | null;
    notes: string | null;
    sale_id: number | null;
    return_id: number | null;
    created_at: string;
    creator: { id: number; name: string } | null;
};

type Paginated<T> = {
    data: T[];
    prev_page_url: string | null;
    next_page_url: string | null;
    total: number;
};

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

export default function Show({
    credit,
    transactions,
    wallet,
    canAdjust,
    canUse,
    canRefund,
    canDelete,
}: {
    credit: {
        id: number;
        code: string;
        initial_amount: string;
        current_amount: string;
        status: string;
        reason: string | null;
        issued_at: string | null;
        expires_at: string | null;
        customer: { id: number; name: string; phone: string | null } | null;
        branch: { id: number; name: string } | null;
        issuedBy: { name: string } | null;
    };
    transactions: Paginated<LedgerRow>;
    wallet: {
        balance: string;
        total_credited: string;
        total_used: string;
        vouchers: number;
    };
    canAdjust: boolean;
    canUse: boolean;
    canRefund: boolean;
    canDelete: boolean;
}) {
    const [confirmDelete, setConfirmDelete] = useState(false);

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Store Credit · {credit.status}
                    </p>
                    <h1 className="mt-0.5 font-mono text-xl font-bold tracking-tight text-slate-900">
                        {credit.code}
                    </h1>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/store-credits">
                        <ArrowLeft className="size-4" /> Back
                    </Link>
                </Button>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                {[
                    ['Voucher Balance', money(credit.current_amount)],
                    ['Initial Amount', money(credit.initial_amount)],
                    ['Wallet Balance', money(wallet.balance)],
                    ['Wallet Used', money(wallet.total_used)],
                ].map(([label, value]) => (
                    <div
                        key={label}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
                    >
                        <span className="block text-xs text-slate-500">
                            {label}
                        </span>
                        <span className="block text-lg font-bold text-slate-900">
                            {value}
                        </span>
                    </div>
                ))}
            </section>

            <Card>
                <CardHeader>
                    <CardTitle>Voucher information</CardTitle>
                    <CardDescription>
                        {credit.customer ? (
                            <>
                                Customer{' '}
                                <Link
                                    href={`/store-credits/wallet/${credit.customer.id}`}
                                    className="font-semibold text-[#1e3a5f] hover:underline"
                                >
                                    {credit.customer.name}
                                </Link>{' '}
                                ·{' '}
                            </>
                        ) : null}
                        Branch {credit.branch?.name ?? '—'}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm">
                    {credit.reason && (
                        <p className="rounded-lg bg-slate-50 p-3 text-slate-700">
                            {credit.reason}
                        </p>
                    )}
                    <div className="mt-1 flex flex-wrap gap-2">
                        {canAdjust && (
                            <Dialog>
                                <DialogTrigger asChild>
                                    <Button size="sm" className="h-9">
                                        Adjust Balance
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Manual adjustment
                                        </DialogTitle>
                                        <DialogDescription>
                                            Positive adds credit, negative
                                            removes it. A reason is required.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <Form
                                        action={`/store-credits/${credit.id}/adjust`}
                                        method="post"
                                        className="grid gap-3"
                                    >
                                        {({ processing, errors }) => (
                                            <>
                                                <Input
                                                    name="amount"
                                                    inputMode="decimal"
                                                    required
                                                    placeholder="e.g. 500 or -200"
                                                />
                                                {(
                                                    errors as Record<
                                                        string,
                                                        string
                                                    >
                                                ).amount && (
                                                    <p className="text-xs text-red-600">
                                                        {
                                                            (
                                                                errors as Record<
                                                                    string,
                                                                    string
                                                                >
                                                            ).amount
                                                        }
                                                    </p>
                                                )}
                                                <Input
                                                    name="reason"
                                                    required
                                                    placeholder="Adjustment reason"
                                                />
                                                <DialogFooter>
                                                    <Button
                                                        type="submit"
                                                        size="sm"
                                                        disabled={processing}
                                                    >
                                                        {processing && (
                                                            <LoaderCircle className="size-4 animate-spin" />
                                                        )}{' '}
                                                        Post Adjustment
                                                    </Button>
                                                </DialogFooter>
                                            </>
                                        )}
                                    </Form>
                                </DialogContent>
                            </Dialog>
                        )}
                        {canUse && credit.customer && (
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-9"
                                asChild
                            >
                                <Link
                                    href={`/store-credits/wallet/${credit.customer.id}`}
                                >
                                    Open Wallet
                                </Link>
                            </Button>
                        )}
                        {canRefund && (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                                <Undo2 className="size-3.5" /> Refunds are
                                posted from the customer wallet.
                            </span>
                        )}
                        {canDelete && !confirmDelete && (
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-9 text-red-600"
                                onClick={() => setConfirmDelete(true)}
                            >
                                Delete
                            </Button>
                        )}
                        {canDelete && confirmDelete && (
                            <Form
                                action={`/store-credits/${credit.id}`}
                                method="delete"
                                className="flex items-center gap-2"
                            >
                                <span className="text-sm text-slate-600">
                                    Only vouchers without usage history can be
                                    deleted. Confirm?
                                </span>
                                <Button
                                    type="submit"
                                    size="sm"
                                    className="h-9 bg-red-600 hover:bg-red-700"
                                >
                                    Confirm
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-9"
                                    onClick={() => setConfirmDelete(false)}
                                >
                                    Cancel
                                </Button>
                            </Form>
                        )}
                    </div>
                </CardContent>
            </Card>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Amount</ListHeadCell>
                        <ListHeadCell>Wallet Before → After</ListHeadCell>
                        <ListHeadCell>Reference</ListHeadCell>
                        <ListHeadCell>By</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {transactions.data.map((row) => (
                            <ListRow key={row.id}>
                                <ListCell>
                                    <span className="font-semibold">
                                        {row.type}
                                    </span>
                                    <p className="text-[11px] text-slate-400">
                                        {new Date(
                                            row.created_at,
                                        ).toLocaleString('en-GB')}
                                    </p>
                                </ListCell>
                                <ListCell>{money(row.amount)}</ListCell>
                                <ListCell>
                                    {money(row.balance_before)} →{' '}
                                    {money(row.balance_after)}
                                </ListCell>
                                <ListCell>
                                    <p className="max-w-56 truncate text-xs">
                                        {row.notes ||
                                            row.reference_number ||
                                            '—'}
                                    </p>
                                </ListCell>
                                <ListCell>{row.creator?.name ?? '—'}</ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
            </ListCard>
        </main>
    );
}
