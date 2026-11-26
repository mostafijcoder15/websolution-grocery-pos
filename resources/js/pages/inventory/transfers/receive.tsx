import { Link, router } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { BreadcrumbItem } from '@/types/navigation';
import type { StockTransfer, TransferItem } from '@/types/stock-transfer';

function newIdempotencyKey(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function remainingOf(item: TransferItem): number {
    return (
        Number(item.quantity) -
        Number(item.received_quantity ?? 0) -
        Number(item.damaged_quantity ?? 0)
    );
}

export default function Receive({ transfer }: { transfer: StockTransfer }) {
    const items = transfer.items ?? [];
    const [received, setReceived] = useState<Record<number, string>>({});
    const [damaged, setDamaged] = useState<Record<number, string>>({});
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    // Receiving can legitimately run several times (partial deliveries), so
    // the key is rotated after every success and reused only for retries.
    const receiveKey = useRef(newIdempotencyKey());

    const errorFor = (key: string): string | undefined => formErrors[key];

    const submit = (): void => {
        const payload = items
            .filter((item) => remainingOf(item) > 0)
            .map((item) => ({
                transfer_item_id: item.id,
                received_quantity:
                    received[item.id] === undefined || received[item.id] === ''
                        ? String(remainingOf(item))
                        : received[item.id],
                damaged_quantity:
                    damaged[item.id] === undefined || damaged[item.id] === ''
                        ? '0'
                        : damaged[item.id],
            }))
            .filter((entry) => Number(entry.received_quantity) > 0);

        if (payload.length === 0) {
            toast.error('Enter at least one received quantity.');
            return;
        }

        setBusy(true);
        setFormErrors({});
        router.post(
            `/inventory/transfers/${transfer.id}/receive`,
            { items: payload },
            {
                preserveScroll: true,
                headers: { 'X-Idempotency-Key': receiveKey.current },
                onSuccess: () => {
                    receiveKey.current = newIdempotencyKey();
                    toast.success('Receiving recorded.');
                },
                onError: (errors) => {
                    const mapped: Record<string, string> = {};
                    for (const [key, value] of Object.entries(errors)) {
                        mapped[key] = Array.isArray(value)
                            ? String(value[0])
                            : String(value);
                    }
                    setFormErrors(mapped);
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Receiving could not be recorded.',
                    );
                },
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href={`/inventory/transfers/${transfer.id}`}>
                        <ArrowLeft className="size-4" /> Back to transfer
                    </Link>
                </Button>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    Receive{' '}
                    <span className="font-mono">{transfer.transfer_no}</span>
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    {transfer.from_warehouse?.name} →{' '}
                    {transfer.to_warehouse?.name} · Received stock is added to
                    the destination; damaged quantities are recorded and never
                    added to stock.
                </p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Receiving Lines</CardTitle>
                    <CardDescription>
                        Quantities default to the full remaining per line —
                        adjust down for partial receiving and record any damaged
                        units separately.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                    {items.filter((item) => remainingOf(item) > 0).length ===
                        0 && (
                        <p className="py-8 text-center text-sm text-slate-500">
                            Nothing left to receive on this transfer.
                        </p>
                    )}
                    {items
                        .filter((item) => remainingOf(item) > 0)
                        .map((item, index) => (
                            <div
                                key={item.id}
                                className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-4"
                            >
                                <div className="min-w-0 lg:col-span-2">
                                    <p className="truncate text-sm font-medium text-slate-900">
                                        {item.product?.name ??
                                            `#${item.product_id}`}
                                        {item.batch?.batch_no && (
                                            <span className="font-mono text-xs text-slate-400">
                                                {' '}
                                                · {item.batch.batch_no}
                                            </span>
                                        )}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        Dispatched{' '}
                                        {Number(item.quantity).toLocaleString(
                                            'en-US',
                                            { maximumFractionDigits: 3 },
                                        )}{' '}
                                        · Received{' '}
                                        {Number(
                                            item.received_quantity ?? 0,
                                        ).toLocaleString('en-US', {
                                            maximumFractionDigits: 3,
                                        })}{' '}
                                        · Damaged{' '}
                                        {Number(
                                            item.damaged_quantity ?? 0,
                                        ).toLocaleString('en-US', {
                                            maximumFractionDigits: 3,
                                        })}{' '}
                                        · Remaining{' '}
                                        <span className="font-mono font-semibold text-slate-900">
                                            {remainingOf(item).toLocaleString(
                                                'en-US',
                                                { maximumFractionDigits: 3 },
                                            )}
                                        </span>
                                    </p>
                                    {(errorFor(
                                        `items.${index}.received_quantity`,
                                    ) ||
                                        errorFor(
                                            `items.${index}.damaged_quantity`,
                                        )) && (
                                        <p className="mt-1 text-xs text-red-600">
                                            {errorFor(
                                                `items.${index}.received_quantity`,
                                            ) ??
                                                errorFor(
                                                    `items.${index}.damaged_quantity`,
                                                )}
                                        </p>
                                    )}
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor={`receive-${item.id}`}>
                                        Receive qty *
                                    </Label>
                                    <Input
                                        id={`receive-${item.id}`}
                                        type="number"
                                        min="0"
                                        step="0.001"
                                        value={received[item.id] ?? ''}
                                        placeholder={String(remainingOf(item))}
                                        inputMode="decimal"
                                        onChange={(event) =>
                                            setReceived((prev) => ({
                                                ...prev,
                                                [item.id]: event.target.value,
                                            }))
                                        }
                                        className="h-10 text-right font-mono"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor={`damaged-${item.id}`}>
                                        Damaged qty
                                    </Label>
                                    <Input
                                        id={`damaged-${item.id}`}
                                        type="number"
                                        min="0"
                                        step="0.001"
                                        value={damaged[item.id] ?? ''}
                                        placeholder="0"
                                        inputMode="decimal"
                                        onChange={(event) =>
                                            setDamaged((prev) => ({
                                                ...prev,
                                                [item.id]: event.target.value,
                                            }))
                                        }
                                        className="h-10 text-right font-mono"
                                    />
                                </div>
                            </div>
                        ))}
                </CardContent>
            </Card>
            <div className="flex justify-end gap-2">
                <Button variant="outline" asChild>
                    <Link href={`/inventory/transfers/${transfer.id}`}>
                        Cancel
                    </Link>
                </Button>
                <Button
                    onClick={submit}
                    disabled={busy}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                    <CheckCircle2 className="size-4" />
                    {busy ? 'Saving...' : 'Confirm Receiving'}
                </Button>
            </div>
        </main>
    );
}

Receive.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Transfers', href: '/inventory/transfers' },
        { title: 'Receive Transfer', href: '#' },
    ] satisfies BreadcrumbItem[],
};
