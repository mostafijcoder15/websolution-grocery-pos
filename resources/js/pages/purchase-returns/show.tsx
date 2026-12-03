import { Link, router } from '@inertiajs/react';
import { AlertTriangle, ArrowLeft, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DownloadPdfButton } from '@/components/download-pdf-button';
import { PurchaseReturnDocument } from '@/components/purchase-return-document';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type { BreadcrumbItem } from '@/types/navigation';
import type { PurchaseReturn } from '@/types/purchase';

export default function Show({
    return: purchaseReturn,
    canCancel,
}: {
    return: PurchaseReturn;
    canCancel: boolean;
}) {
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [busy, setBusy] = useState(false);

    const confirmCancel = (): void => {
        setBusy(true);
        router.patch(
            `/purchase-returns/${purchaseReturn.id}/cancel`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCancelDialog(false);
                    toast.success('Return cancelled and reversed.');
                },
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Return could not be cancelled.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="flex w-full flex-1 flex-col gap-4 p-4 sm:p-6 print:gap-0 print:p-0">
            <div className="app-print-hidden flex flex-wrap items-center justify-between gap-3 print:hidden">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Undo2 className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Purchases · Purchase Returns
                        </p>
                        <p className="text-sm text-slate-500">
                            Against{' '}
                            <Link
                                href={`/purchases/${purchaseReturn.purchase_id}`}
                                className="font-mono font-medium text-slate-700 hover:text-[#1e3a5f]"
                            >
                                {purchaseReturn.purchase?.purchase_no ??
                                    `#${purchaseReturn.purchase_id}`}
                            </Link>
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/purchase-returns">
                            <ArrowLeft className="size-4" />
                            Back to Returns
                        </Link>
                    </Button>
                    <DownloadPdfButton
                        href={`/purchase-returns/${purchaseReturn.id}/print?print=1`}
                        title="Download this purchase return as PDF"
                        className="h-9"
                    />
                    {canCancel && (
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-9"
                            onClick={() => setShowCancelDialog(true)}
                        >
                            Cancel Return
                        </Button>
                    )}
                </div>
            </div>

            <PurchaseReturnDocument purchaseReturn={purchaseReturn} />

            <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Cancel Return?</DialogTitle>
                                <DialogDescription>
                                    Cancelling reverses this return's stock,
                                    totals and supplier dues.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowCancelDialog(false)}
                        >
                            Keep Return
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmCancel}
                        >
                            {busy ? 'Reversing...' : 'Cancel Return'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Purchase Returns', href: '/purchase-returns' },
        { title: 'Return Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
