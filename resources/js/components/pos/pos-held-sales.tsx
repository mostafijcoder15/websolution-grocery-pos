import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type { PosHeldSale } from '@/types/pos';
import { money } from '@/types/pos';

export default function PosHeldSales({
    open,
    sales,
    loading,
    onClose,
    onResume,
    onVoid,
}: {
    open: boolean;
    sales: PosHeldSale[];
    loading: boolean;
    onClose: () => void;
    onResume: (id: number) => void;
    onVoid: (id: number) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Hold Sales ({sales.length})</DialogTitle>
                </DialogHeader>
                <div className="max-h-[50vh] space-y-2 overflow-y-auto">
                    {loading && (
                        <p className="py-6 text-center text-sm text-slate-400">
                            Loading…
                        </p>
                    )}
                    {!loading && sales.length === 0 && (
                        <p className="py-6 text-center text-sm text-slate-400">
                            No hold sales for this branch.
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
                                    {s.customer?.name ?? 'Walk-in'} ·{' '}
                                    {s.items_count} items · {s.held_by ?? ''}
                                    {s.hold_reason ? ` · ${s.hold_reason}` : ''}
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <span className="font-mono text-sm font-bold">
                                    ৳{money(s.total)}
                                </span>
                                <Button
                                    size="sm"
                                    onClick={() => onResume(s.id)}
                                >
                                    Resume
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-rose-600"
                                    onClick={() => onVoid(s.id)}
                                >
                                    Void
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
