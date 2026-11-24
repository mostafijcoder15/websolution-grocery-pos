import { Form, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    ChevronLeft,
    ChevronRight,
    LoaderCircle,
    Undo2,
    Wallet,
} from 'lucide-react';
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
import { EmptyState } from '@/components/ui/empty-state';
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
} from '@/components/ui/list-card';

type Voucher = {
    id: number;
    code: string;
    current_amount: string;
    status: string;
    expires_at: string | null;
};
type LedgerRow = {
    id: number;
    type: string;
    amount: string;
    balance_before: string;
    balance_after: string;
    reference_number: string | null;
    notes: string | null;
    created_at: string;
    storeCredit: { id: number; code: string } | null;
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

export default function WalletPage({
    customer,
    wallet,
    vouchers,
    transactions,
    branchOptions,
    canCreate,
}: {
    customer: { id: number; name: string; phone: string | null };
    wallet: {
        balance: string;
        total_credited: string;
        total_used: string;
        vouchers: number;
    };
    vouchers: Voucher[];
    transactions: Paginated<LedgerRow>;
    branchOptions: { id: number; name: string }[];
    canCreate: boolean;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Store Credit · Wallet
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                        {customer.name}
                    </h1>
                    <p className="text-sm text-slate-500">
                        {customer.phone ?? ''}
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/store-credits">
                        <ArrowLeft className="size-4" /> All Credits
                    </Link>
                </Button>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                {[
                    ['Current Credit', money(wallet.balance)],
                    ['Total Credited', money(wallet.total_credited)],
                    ['Total Used', money(wallet.total_used)],
                    ['Active Vouchers', String(wallet.vouchers)],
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
                    <CardTitle>POS actions</CardTitle>
                    <CardDescription>
                        Apply wallet credit to an open sale, or refund a return
                        as credit.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                    <Dialog>
                        <DialogTrigger asChild>
                            <Button size="sm" className="h-9">
                                <Wallet className="size-4" /> Use at POS
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>
                                    Apply store credit to sale
                                </DialogTitle>
                                <DialogDescription>
                                    Supports partial payment — the remainder
                                    stays on the invoice.
                                </DialogDescription>
                            </DialogHeader>
                            <Form
                                action={`/store-credits/wallet/${customer.id}/use`}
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
                                            placeholder={`Amount (optional, max ${money(wallet.balance)})`}
                                        />
                                        {(errors as Record<string, string>)
                                            .amount && (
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
                                                Apply Credit
                                            </Button>
                                        </DialogFooter>
                                    </>
                                )}
                            </Form>
                        </DialogContent>
                    </Dialog>
                    <Dialog>
                        <DialogTrigger asChild>
                            <Button size="sm" variant="outline" className="h-9">
                                <Undo2 className="size-4" /> Refund Return
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>
                                    Refund return as credit
                                </DialogTitle>
                                <DialogDescription>
                                    Each return can only be credited once.
                                </DialogDescription>
                            </DialogHeader>
                            <Form
                                action={`/store-credits/wallet/${customer.id}/refund`}
                                method="post"
                                className="grid gap-3"
                            >
                                {({ processing, errors }) => (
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
                                        {(errors as Record<string, string>)
                                            .amount && (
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
                                                Post Refund
                                            </Button>
                                        </DialogFooter>
                                    </>
                                )}
                            </Form>
                        </DialogContent>
                    </Dialog>
                    {canCreate && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link href="/store-credits/create">Add Credit</Link>
                        </Button>
                    )}
                    <p className="hidden">{branchOptions.length}</p>
                </CardContent>
            </Card>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Voucher</ListHeadCell>
                        <ListHeadCell>Balance</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Expires</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {vouchers.map((voucher) => (
                            <ListRow key={voucher.id}>
                                <ListCell>
                                    <Link
                                        href={`/store-credits/${voucher.id}`}
                                        className="font-mono font-semibold text-[#1e3a5f] hover:underline"
                                    >
                                        {voucher.code}
                                    </Link>
                                </ListCell>
                                <ListCell>
                                    {money(voucher.current_amount)}
                                </ListCell>
                                <ListCell>{voucher.status}</ListCell>
                                <ListCell>
                                    {voucher.expires_at
                                        ? new Date(
                                              voucher.expires_at,
                                          ).toLocaleDateString('en-GB')
                                        : 'No expiry'}
                                </ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
                {vouchers.length === 0 && (
                    <EmptyState
                        icon={Wallet}
                        title="No vouchers"
                        description="This customer has no store credit vouchers yet."
                    />
                )}
            </ListCard>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Amount</ListHeadCell>
                        <ListHeadCell>Before → After</ListHeadCell>
                        <ListHeadCell>Reference</ListHeadCell>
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
                                            row.storeCredit?.code ||
                                            '—'}
                                    </p>
                                </ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Total {transactions.total.toLocaleString()}
                    </span>
                    <span className="flex gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            disabled={!transactions.prev_page_url}
                            asChild={!!transactions.prev_page_url}
                        >
                            {transactions.prev_page_url ? (
                                <Link
                                    href={transactions.prev_page_url}
                                    preserveScroll
                                >
                                    <ChevronLeft className="size-4" />
                                </Link>
                            ) : (
                                <ChevronLeft className="size-4" />
                            )}
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            disabled={!transactions.next_page_url}
                            asChild={!!transactions.next_page_url}
                        >
                            {transactions.next_page_url ? (
                                <Link
                                    href={transactions.next_page_url}
                                    preserveScroll
                                >
                                    <ChevronRight className="size-4" />
                                </Link>
                            ) : (
                                <ChevronRight className="size-4" />
                            )}
                        </Button>
                    </span>
                </ListFooter>
            </ListCard>
        </main>
    );
}
