import { Link, router } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, PackageCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { PurchaseReceiving } from '@/types/purchase-receiving';

export default function Show({
    receiving,
    canComplete,
}: {
    receiving: PurchaseReceiving;
    canComplete: boolean;
}) {
    const [busy, setBusy] = useState(false);
    const items = receiving.items ?? [];
    const completed = receiving.status === 'completed';

    const confirmComplete = () => {
        setBusy(true);
        router.patch(
            `/purchase-receivings/${receiving.id}/complete`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Receiving completed.'),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Receiving could not be completed.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <PackageCheck className="size-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Purchases · Goods Receiving
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold text-slate-900">
                                {receiving.purchase?.purchase_no ??
                                    `#${receiving.purchase_id}`}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    completed
                                        ? 'bg-emerald-500'
                                        : 'bg-amber-500'
                                }
                                textClassName={
                                    completed
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                }
                            >
                                {completed ? 'Completed' : 'In Progress'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {receiving.warehouse?.name} ·{' '}
                            {receiving.branch?.name} · Received{' '}
                            {String(receiving.received_date).slice(0, 10)}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/purchase-receivings">
                            <ArrowLeft className="size-4" /> Back
                        </Link>
                    </Button>
                    {canComplete && (
                        <Button
                            size="sm"
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                            disabled={busy}
                            onClick={confirmComplete}
                        >
                            <CheckCircle2 className="size-4" /> Mark Completed
                        </Button>
                    )}
                </div>
            </header>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>Received Items</CardTitle>
                        <CardDescription>
                            {items.length} line{items.length === 1 ? '' : 's'}{' '}
                            with batch numbers.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                        <th className="py-2 pr-3 font-medium">
                                            Product
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Batch
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Qty
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Unit Cost
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((item) => (
                                        <tr
                                            key={item.id}
                                            className="border-b border-slate-50 last:border-0"
                                        >
                                            <td className="py-2 pr-3">
                                                <span className="font-medium text-slate-900">
                                                    {item.product?.name ??
                                                        `#${item.product_id}`}
                                                </span>
                                                {item.product?.code && (
                                                    <code className="block text-xs text-slate-400">
                                                        {item.product.code}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="py-2 pr-3 font-mono text-xs">
                                                {item.batch?.batch_no ?? '—'}
                                                {item.batch?.expiry_date && (
                                                    <span className="block text-slate-400">
                                                        exp{' '}
                                                        {String(
                                                            item.batch
                                                                .expiry_date,
                                                        ).slice(0, 10)}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {String(item.received_quantity)}
                                            </td>
                                            <td className="py-2 text-right font-mono">
                                                {String(item.unit_cost ?? 0)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>

                <aside className="grid gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Truck className="size-4 text-[#1e3a5f]" />
                                Receiving Info
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Purchase"
                                value={receiving.purchase?.purchase_no}
                            />
                            <InfoItem
                                label="Supplier"
                                value={receiving.purchase?.supplier?.name}
                            />
                            <InfoItem
                                label="Warehouse"
                                value={receiving.warehouse?.name}
                            />
                            <InfoItem
                                label="Branch"
                                value={receiving.branch?.name}
                            />
                            <InfoItem
                                label="Received By"
                                value={
                                    receiving.receivedBy?.name ??
                                    receiving.received_by_user?.name
                                }
                            />
                            <InfoItem label="Status" value={receiving.status} />
                            <InfoItem label="Notes" value={receiving.note} />
                        </CardContent>
                    </Card>
                </aside>
            </div>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Goods Receiving', href: '/purchase-receivings' },
        { title: 'Receiving Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
