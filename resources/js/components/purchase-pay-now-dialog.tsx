import { useForm } from '@inertiajs/react';
import { LoaderCircle, Wallet } from 'lucide-react';
import { type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PAYMENT_METHOD_LABELS, type Purchase } from '@/types/purchase';

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

const PAY_NOW_METHODS = ['cash', 'bank', 'mobile', 'card'];

function formatMoney(value: string | number): string {
    return Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export function PurchasePayNowDialog({
    open,
    purchase,
    onOpenChange,
}: {
    open: boolean;
    purchase: Purchase | null;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="[&>button:last-child]:text-primary-foreground overflow-hidden p-0 sm:max-w-lg">
                {purchase && (
                    <PayNowForm
                        key={purchase.id}
                        purchase={purchase}
                        onClose={() => onOpenChange(false)}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function PayNowForm({
    purchase,
    onClose,
}: {
    purchase: Purchase;
    onClose: () => void;
}) {
    const due = Number(purchase.due_amount ?? 0);
    const form = useForm({
        amount: due.toFixed(2),
        payment_method: 'cash',
        note: '',
    });
    const amount = Number(form.data.amount);
    const invalidAmount = !(amount > 0 && amount <= due);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        form.post(`/purchases/${purchase.id}/payments`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    }

    return (
        <form onSubmit={submit}>
            <div className="bg-primary text-primary-foreground flex items-center gap-4 px-6 py-5 pr-14">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <Wallet className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <DialogTitle className="text-lg font-semibold">
                        Pay Now
                    </DialogTitle>
                    <DialogDescription className="text-primary-foreground/80 mt-0.5 truncate text-sm">
                        {purchase.supplier?.name ?? 'Supplier'} ·{' '}
                        {purchase.purchase_no}
                    </DialogDescription>
                </div>
            </div>
            <div className="grid gap-5 p-6">
                <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-100 p-4 text-sm">
                    <SummaryItem
                        label="Grand Total"
                        value={formatMoney(purchase.total ?? 0)}
                    />
                    <SummaryItem
                        label="Paid"
                        value={formatMoney(purchase.paid_amount ?? 0)}
                        valueClassName="text-emerald-700"
                    />
                    <SummaryItem
                        label="Due"
                        value={formatMoney(due)}
                        valueClassName="text-red-600"
                    />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="pay_now_amount"
                        label="Amount"
                        required
                        error={form.errors.amount}
                    >
                        <Input
                            id="pay_now_amount"
                            type="number"
                            min="0.01"
                            max={due}
                            step="0.01"
                            inputMode="decimal"
                            value={form.data.amount}
                            onChange={(event) =>
                                form.setData('amount', event.target.value)
                            }
                            className="font-mono"
                        />
                    </FormField>
                    <FormField
                        id="pay_now_method"
                        label="Payment Type"
                        error={form.errors.payment_method}
                    >
                        <select
                            id="pay_now_method"
                            value={form.data.payment_method}
                            onChange={(event) =>
                                form.setData(
                                    'payment_method',
                                    event.target.value,
                                )
                            }
                            className={selectClassName}
                        >
                            <option value="">Not set</option>
                            {PAY_NOW_METHODS.map((value) => (
                                <option key={value} value={value}>
                                    {PAYMENT_METHOD_LABELS[value]}
                                </option>
                            ))}
                        </select>
                    </FormField>
                    <FormField
                        id="pay_now_note"
                        label="Payment Note"
                        className="sm:col-span-2"
                        error={form.errors.note}
                    >
                        <Input
                            id="pay_now_note"
                            value={form.data.note}
                            onChange={(event) =>
                                form.setData('note', event.target.value)
                            }
                        />
                    </FormField>
                </div>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Close
                    </Button>
                    <Button
                        type="submit"
                        disabled={form.processing || invalidAmount}
                    >
                        {form.processing && (
                            <LoaderCircle className="size-4 animate-spin" />
                        )}
                        Save Payment
                    </Button>
                </DialogFooter>
            </div>
        </form>
    );
}

function SummaryItem({
    label,
    value,
    valueClassName,
}: {
    label: string;
    value: string;
    valueClassName?: string;
}) {
    return (
        <div className="grid gap-0.5">
            <span className="text-xs text-slate-500">{label}</span>
            <span
                className={`font-semibold text-slate-900 tabular-nums ${valueClassName ?? ''}`}
            >
                {value}
            </span>
        </div>
    );
}
