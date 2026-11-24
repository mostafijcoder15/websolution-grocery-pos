import { useMemo } from 'react';
import { toast } from 'sonner';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    buildReceiptHtml,
    printReceipt,
    type ReceiptWidth,
} from './pos-receipt-doc';
import type { PosSaleResult } from '@/types/pos';

export type { ReceiptWidth };

export default function PosReceiptModal({
    sale,
    width,
    onClose,
    onNewSale,
}: {
    sale: PosSaleResult | null;
    width: ReceiptWidth;
    onClose: () => void;
    onNewSale: () => void;
}) {
    const html = useMemo(
        () => (sale ? buildReceiptHtml(sale, width) : ''),
        [sale, width],
    );

    const print = () => {
        if (!sale) return;
        const ok = printReceipt(sale, width);
        if (!ok) {
            toast.error('Popup blocked — allow popups for this site to print.');
        }
    };

    return (
        <Dialog open={sale !== null} onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle className="text-emerald-700">
                        {sale
                            ? `Sale Completed · ${sale.sale_no}`
                            : 'Sale Completed ✓'}
                    </DialogTitle>
                </DialogHeader>
                {sale && (
                    <iframe
                        title={`Receipt ${sale.sale_no}`}
                        srcDoc={html}
                        className="max-h-[55vh] w-full rounded-lg border border-slate-200 bg-white"
                    />
                )}
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={print}>
                        <Printer className="size-4" /> Print ({width})
                    </Button>
                    <Button onClick={onNewSale} className="flex-1">
                        Add Sale (F2)
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
