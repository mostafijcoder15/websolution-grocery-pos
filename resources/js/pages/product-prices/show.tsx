import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    CheckCircle2,
    Edit3,
    Trash2,
    TriangleAlert,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    PriceHistoryEntry,
    ProductPrice,
    ProductPriceStatus,
} from '@/types/product-price';

const STATUS_STYLES: Record<
    ProductPriceStatus,
    { dot: string; text: string; label: string }
> = {
    draft: { dot: 'bg-slate-400', text: 'text-slate-500', label: 'Draft' },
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

export default function Show({
    price,
    history,
    canUpdate,
    canDelete,
    canApprove,
}: {
    price: ProductPrice;
    history: PriceHistoryEntry[];
    canUpdate: boolean;
    canDelete: boolean;
    canApprove: boolean;
}) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [confirmingReject, setConfirmingReject] = useState(false);
    const [rejectReason, setRejectReason] = useState('');
    const style = STATUS_STYLES[price.status];

    const approve = () =>
        router.patch(
            `/product-prices/${price.id}/approve`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string) ??
                            'Price could not be approved.',
                    ),
            },
        );
    const confirmReject = () => {
        setConfirmingReject(false);
        router.patch(
            `/product-prices/${price.id}/reject`,
            { change_reason: rejectReason || undefined },
            {
                preserveScroll: true,
                onSuccess: () => setRejectReason(''),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string) ??
                            'Price could not be rejected.',
                    ),
            },
        );
    };
    const confirmDelete = () => {
        setConfirmingDelete(false);
        router.delete(`/product-prices/${price.id}`, {
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string) ??
                        'Price could not be deleted.',
                ),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products · Pricing
                    </p>
                    <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                        {price.product?.name ?? `Price #${price.id}`}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {price.product?.code}
                        {price.product?.sku ? ` · ${price.product.sku}` : ''}
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/product-prices">
                        <ArrowLeft className="size-4" /> Back to Pricing
                    </Link>
                </Button>
            </header>

            <ListCard className="rounded-xl shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div className="flex items-center gap-3">
                        <StatusDot
                            dotClassName={style.dot}
                            textClassName={style.text}
                        >
                            {style.label}
                        </StatusDot>
                        <Badge variant="outline" className="capitalize">
                            {price.price_type}
                        </Badge>
                    </div>
                    <span className="font-mono text-2xl font-bold text-slate-900">
                        {Number(price.price).toLocaleString('en-US', {
                            maximumFractionDigits: 4,
                        })}
                    </span>
                </div>
                <dl className="grid gap-x-8 gap-y-3 px-5 py-4 text-sm sm:grid-cols-2">
                    <Detail
                        label="Branch"
                        value={price.branch?.name ?? 'Company-wide'}
                    />
                    <Detail
                        label="Effective From"
                        value={price.effective_from ?? 'Immediate'}
                    />
                    <Detail
                        label="Effective To"
                        value={price.effective_to ?? 'Open-ended'}
                    />
                    <Detail
                        label="Approved By"
                        value={price.approver?.name ?? '—'}
                    />
                    <Detail
                        label="Created By"
                        value={price.creator?.name ?? '—'}
                    />
                    <Detail
                        label="Last Updated"
                        value={new Date(price.updated_at).toLocaleString()}
                    />
                </dl>
                <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-4">
                    {canApprove && price.status === 'pending_approval' && (
                        <>
                            <Button
                                size="sm"
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                                onClick={approve}
                            >
                                <CheckCircle2 className="size-4" /> Approve
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setConfirmingReject(true)}
                            >
                                <XCircle className="size-4" /> Reject
                            </Button>
                        </>
                    )}
                    {canUpdate && (
                        <Button size="sm" variant="outline" asChild>
                            <Link href={`/product-prices/${price.id}/edit`}>
                                <Edit3 className="size-4" /> Edit
                            </Link>
                        </Button>
                    )}
                    {canDelete && price.status !== 'approved' && (
                        <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setConfirmingDelete(true)}
                        >
                            <Trash2 className="size-4" /> Delete
                        </Button>
                    )}
                </div>
            </ListCard>

            <section>
                <h2 className="mb-2 text-sm font-semibold text-slate-800">
                    Price History
                </h2>
                <ListCard className="rounded-xl shadow-sm">
                    <ListTable>
                        <ListHead>
                            <ListHeadCell>Changed</ListHeadCell>
                            <ListHeadCell>Old → New</ListHeadCell>
                            <ListHeadCell>Reason</ListHeadCell>
                            <ListHeadCell>By</ListHeadCell>
                        </ListHead>
                        <ListBody>
                            {history.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="px-5 py-10 text-center text-sm text-slate-500"
                                    >
                                        No price changes recorded yet.
                                    </td>
                                </tr>
                            ) : (
                                history.map((entry) => (
                                    <ListRow key={entry.id}>
                                        <ListCell>
                                            {entry.effective_date ??
                                                new Date(
                                                    entry.created_at,
                                                ).toLocaleDateString()}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {Number(
                                                    entry.old_price,
                                                ).toLocaleString('en-US', {
                                                    maximumFractionDigits: 4,
                                                })}{' '}
                                                →{' '}
                                                {Number(
                                                    entry.new_price,
                                                ).toLocaleString('en-US', {
                                                    maximumFractionDigits: 4,
                                                })}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {entry.change_reason ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {entry.changedBy?.name ?? '—'}
                                        </ListCell>
                                    </ListRow>
                                ))
                            )}
                        </ListBody>
                    </ListTable>
                </ListCard>
            </section>

            <Dialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Price?</DialogTitle>
                                <DialogDescription>
                                    This price entry will be permanently
                                    removed.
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
            <Dialog open={confirmingReject} onOpenChange={setConfirmingReject}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Reject Price?</DialogTitle>
                        <DialogDescription>
                            Optionally record why this price was rejected.
                        </DialogDescription>
                    </DialogHeader>
                    <Input
                        value={rejectReason}
                        maxLength={1000}
                        onChange={(event) =>
                            setRejectReason(event.target.value)
                        }
                        placeholder="Rejection reason (optional)"
                        className="h-9"
                    />
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setConfirmingReject(false)}
                        >
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={confirmReject}>
                            Reject
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{value}</dd>
        </div>
    );
}
Show.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Product Pricing', href: '/product-prices' },
        { title: 'Price Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
