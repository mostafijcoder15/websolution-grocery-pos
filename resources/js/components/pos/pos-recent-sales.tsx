import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type { PosRecentSale } from '@/types/pos';
import { money } from '@/types/pos';

export default function PosRecentSales({
    open,
    sales,
    loading,
    onClose,
    onReprint,
}: {
    open: boolean;
    sales: PosRecentSale[];
    loading: boolean;
    onClose: () => void;
    onReprint: (id: number) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Recent Sales ({sales.length})</DialogTitle>
                </DialogHeader>
                <div className="max-h-[50vh] space-y-2 overflow-y-auto">
                    {loading && (
                        <p className="py-6 text-center text-sm text-slate-400">
                            Loading…
                        </p>
                    )}
                    {!loading && sales.length === 0 && (
                        <p className="py-6 text-center text-sm text-slate-400">
                            No completed sales yet on this branch today.
                        </p>
                    )}
                    {sales.map((s) => (
                        <div
                            key={s.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                        >
                            <div className="min-w-0">
                                <p className="font-mono text-sm font-bold">
                                    {s.sale_no}
                                </p>
                                <p className="truncate text-xs text-slate-500">
                                    {s.customer} ·{' '}
                                    {new Date(s.created_at).toLocaleTimeString(
                                        'en-GB',
                                        { hour: '2-digit', minute: '2-digit' },
                                    )}
                                    {Number(s.due) > 0 && (
                                        <span className="font-semibold text-amber-700">
                                            {' '}
                                            · Due ৳{money(s.due)}
                                        </span>
                                    )}
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <span className="font-mono text-sm font-bold">
                                    ৳{money(s.total)}
                                </span>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => onReprint(s.id)}
                                >
                                    <Printer className="size-3.5" /> Receipt
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
