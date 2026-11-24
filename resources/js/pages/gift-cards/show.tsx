import { Form, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Ban,
    CheckCircle,
    LoaderCircle,
    RefreshCw,
    Undo2,
} from 'lucide-react';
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
    reference_note: string | null;
    notes: string | null;
    sale_id: number | null;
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
    card,
    transactions,
    totals,
    reconciliation,
    branchOptions,
    canRecharge,
    canRedeem,
    canBlock,
    canRefund,
    canDelete,
}: {
    card: Record<string, unknown> & {
        id: number;
        card_number: string;
        gift_card_code: string | null;
        initial_value: string;
        current_balance: string;
        status: string;
        effective_status: string;
        issued_at: string | null;
        expires_at: string | null;
        notes: string | null;
        customer: { name: string } | null;
        issuedToCustomer: { name: string } | null;
        branch: { name: string } | null;
    };
    transactions: Paginated<LedgerRow>;
    totals: { redeemed: string; recharged: string; refunded: string };
    reconciliation: { cached: string; ledger: string; in_sync: boolean };
    branchOptions: { id: number; name: string }[];
    canRecharge: boolean;
    canRedeem: boolean;
    canBlock: boolean;
    canRefund: boolean;
    canDelete: boolean;
}) {
    const [confirmDelete, setConfirmDelete] = useState(false);
    const blocked = card.status === 'blocked';

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Gift Card · {card.effective_status}
                    </p>
                    <h1 className="mt-0.5 font-mono text-xl font-bold tracking-tight text-slate-900">
                        {card.card_number}
                    </h1>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/gift-cards">
                        <ArrowLeft className="size-4" /> Back
                    </Link>
                </Button>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                {[
                    ['Current Balance', money(card.current_balance)],
                    ['Initial Value', money(card.initial_value)],
                    ['Total Redeemed', money(totals.redeemed)],
                    ['Total Recharged', money(totals.recharged)],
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
                    <CardTitle>Card information</CardTitle>
                    <CardDescription>
                        Customer{' '}
                        {card.customer?.name ??
                            card.issuedToCustomer?.name ??
                            '—'}{' '}
                        · Branch {card.branch?.name ?? '—'}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm">
                    <dl className="grid gap-2 sm:grid-cols-2">
                        <div>
                            <dt className="text-xs text-slate-500">
                                Card code
                            </dt>
                            <dd className="font-mono">
                                {card.gift_card_code ?? '—'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500">Issued</dt>
                            <dd>
                                {card.issued_at
                                    ? new Date(card.issued_at).toLocaleString(
                                          'en-GB',
                                      )
                                    : '—'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500">Expires</dt>
                            <dd>
                                {card.expires_at
                                    ? new Date(
                                          card.expires_at,
                                      ).toLocaleDateString('en-GB')
                                    : 'No expiry'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500">
                                Ledger check
                            </dt>
                            <dd>
                                {reconciliation.in_sync
                                    ? `In sync (${money(reconciliation.ledger)})`
                                    : `MISMATCH: cached ${money(reconciliation.cached)} vs ledger ${money(reconciliation.ledger)}`}
                            </dd>
                        </div>
                    </dl>
                    {card.notes && (
                        <p className="rounded-lg bg-slate-50 p-3 text-slate-700">
                            {card.notes}
                        </p>
                    )}

                    <div className="mt-2 flex flex-wrap gap-2">
                        {canRecharge && (
                            <Dialog>
                                <DialogTrigger asChild>
                                    <Button size="sm" className="h-9">
                                        <RefreshCw className="size-4" />{' '}
                                        Recharge
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Recharge gift card
                                        </DialogTitle>
                                        <DialogDescription>
                                            Top up the balance. A ledger entry
                                            is created.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <Form
                                        action={`/gift-cards/${card.id}/recharge`}
                                        method="post"
                                        className="grid gap-3"
                                    >
                                        {({ processing, errors }) => (
                                            <>
                                                <Input
                                                    name="amount"
                                                    inputMode="decimal"
                                                    required
                                                    placeholder="Amount"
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
                                                    name="notes"
                                                    placeholder="Notes (optional)"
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
                                                        Confirm Recharge
                                                    </Button>
                                                </DialogFooter>
                                            </>
                                        )}
                                    </Form>
                                </DialogContent>
                            </Dialog>
                        )}
                        {canRedeem && (
                            <Dialog>
                                <DialogTrigger asChild>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-9"
                                    >
                                        <CheckCircle className="size-4" />{' '}
                                        Redeem at POS
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Redeem against sale
                                        </DialogTitle>
                                        <DialogDescription>
                                            Applies the card balance to an open
                                            sale. Partial payment supported.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <Form
                                        action={`/gift-cards/${card.id}/redeem`}
                                        method="post"
                                        className="grid gap-3"
                                    >
                                        {({ processing, errors }) => (
                                            <>
                                                <Input
                                                    name="sale_id"
                                                    inputMode="numeric"
                                                    required
                                                    placeholder="Sale ID"
                                                />
                                                <Input
                                                    name="amount"
                                                    inputMode="decimal"
                                                    placeholder="Amount (optional = sale due)"
                                                />
                                                <Input
                                                    name="pin"
                                                    inputMode="numeric"
                                                    placeholder="Card PIN (if required)"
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
                                                <DialogFooter>
                                                    <Button
                                                        type="submit"
                                                        size="sm"
                                                        disabled={processing}
                                                    >
                                                        {processing && (
                                                            <LoaderCircle className="size-4 animate-spin" />
                                                        )}{' '}
                                                        Confirm Redemption
                                                    </Button>
                                                </DialogFooter>
                                            </>
                                        )}
                                    </Form>
                                </DialogContent>
                            </Dialog>
                        )}
                        {canRefund && (
                            <Dialog>
                                <DialogTrigger asChild>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-9"
                                    >
                                        <Undo2 className="size-4" /> Refund to
                                        Card
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Refund return to card
                                        </DialogTitle>
                                        <DialogDescription>
                                            Restores the refunded amount.
                                            Duplicate refunds for the same
                                            return are blocked.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <Form
                                        action={`/gift-cards/${card.id}/refund`}
                                        method="post"
                                        className="grid gap-3"
                                    >
                                        {({ processing }) => (
                                            <>
                                                <Input
                                                    name="return_id"
                                                    inputMode="numeric"
                                                    required
                                                    placeholder="Sales return ID"
                                                />
                                                <Input
                                                    name="amount"
                                                    inputMode="decimal"
                                                    required
                                                    placeholder="Refund amount"
                                                />
                                                <Input
                                                    name="notes"
                                                    placeholder="Notes (optional)"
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
                                                        Post Refund
                                                    </Button>
                                                </DialogFooter>
                                            </>
                                        )}
                                    </Form>
                                </DialogContent>
                            </Dialog>
                        )}
                        {canBlock && !blocked && (
                            <Form
                                action={`/gift-cards/${card.id}/block`}
                                method="post"
                            >
                                <Button
                                    type="submit"
                                    size="sm"
                                    variant="outline"
                                    className="h-9 text-red-600"
                                >
                                    <Ban className="size-4" /> Block
                                </Button>
                            </Form>
                        )}
                        {canBlock && blocked && (
                            <Form
                                action={`/gift-cards/${card.id}/unblock`}
                                method="post"
                            >
                                <Button
                                    type="submit"
                                    size="sm"
                                    variant="outline"
                                    className="h-9"
                                >
                                    <CheckCircle className="size-4" /> Unblock
                                </Button>
                            </Form>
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
                                action={`/gift-cards/${card.id}`}
                                method="delete"
                                className="flex items-center gap-2"
                            >
                                <span className="text-sm text-slate-600">
                                    Only cards without history can be deleted.
                                    Confirm?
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
                    <p className="hidden">{branchOptions.length}</p>
                </CardContent>
            </Card>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Amount</ListHeadCell>
                        <ListHeadCell>Before → After</ListHeadCell>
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
                                        {row.reference_note ||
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
