import { Form, Link } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Customer,
    CustomerBranchOption,
    CustomerDueSale,
} from '@/types/customer';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

export default function Create({
    customer,
    dueSales,
    branchOptions,
    defaultBranchId,
}: {
    customer: Customer;
    dueSales: CustomerDueSale[];
    branchOptions: CustomerBranchOption[];
    defaultBranchId: number | null;
}) {
    const due = Number(customer.current_balance ?? 0);
    const [amount, setAmount] = useState(
        due > 0 ? String(Math.min(due, due)) : '',
    );
    const [method, setMethod] = useState('cash');
    const [branchId, setBranchId] = useState<string>(
        defaultBranchId ? String(defaultBranchId) : '',
    );
    const [note, setNote] = useState('');
    const [error, setError] = useState<string | null>(null);

    const amountNum = Number(amount);
    const invalid = !(amountNum > 0);
    const advance = due > 0 && amountNum - due > 0.005 ? amountNum - due : 0;

    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers · Collect Due
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                        {customer.name}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Due {money(customer.current_balance)} · payments
                        allocate to oldest sales first.
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/customers/${customer.id}`}>
                        <ArrowLeft className="size-4" /> Back
                    </Link>
                </Button>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Wallet className="size-4 text-[#1e3a5f]" />
                        Collect Payment
                    </CardTitle>
                    <CardDescription>
                        Partial payments allowed. Any excess over the due is
                        kept as an advance credit.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form
                        action={`/customers/${customer.id}/payments`}
                        method="post"
                        onError={() =>
                            setError(
                                'Payment could not be recorded. Check the amount.',
                            )
                        }
                        className="grid gap-4"
                    >
                        {({ processing, errors }) => (
                            <>
                                <div>
                                    <label
                                        htmlFor="amount"
                                        className="mb-1 block text-xs font-medium text-slate-600"
                                    >
                                        Amount (due{' '}
                                        {money(customer.current_balance)})
                                    </label>
                                    <Input
                                        id="amount"
                                        name="amount"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        inputMode="decimal"
                                        value={amount}
                                        onChange={(event) => {
                                            setAmount(event.target.value);
                                            setError(null);
                                        }}
                                        className="h-10"
                                        placeholder="0.00"
                                    />
                                    {(errors.amount as string | undefined) && (
                                        <p className="mt-1 text-xs text-red-600">
                                            {errors.amount as string}
                                        </p>
                                    )}
                                    {advance > 0 && (
                                        <p className="mt-1 text-xs text-amber-700">
                                            Includes {money(advance)} advance
                                            credit — kept on the customer
                                            account.
                                        </p>
                                    )}
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label
                                            htmlFor="payment_method"
                                            className="mb-1 block text-xs font-medium text-slate-600"
                                        >
                                            Method
                                        </label>
                                        <select
                                            id="payment_method"
                                            name="payment_method"
                                            value={method}
                                            onChange={(event) =>
                                                setMethod(event.target.value)
                                            }
                                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                                        >
                                            <option value="cash">Cash</option>
                                            <option value="mobile">
                                                Mobile Banking
                                            </option>
                                            <option value="card">Card</option>
                                            <option value="bank">
                                                Bank Transfer
                                            </option>
                                        </select>
                                        {(errors.payment_method as
                                            | string
                                            | undefined) && (
                                            <p className="mt-1 text-xs text-red-600">
                                                {
                                                    errors.payment_method as string
                                                }
                                            </p>
                                        )}
                                    </div>
                                    <div>
                                        <label
                                            htmlFor="branch_id"
                                            className="mb-1 block text-xs font-medium text-slate-600"
                                        >
                                            Branch
                                        </label>
                                        <select
                                            id="branch_id"
                                            name="branch_id"
                                            value={branchId}
                                            onChange={(event) =>
                                                setBranchId(event.target.value)
                                            }
                                            className="border-input h-10 w-full rounded-md border bg-white px-3 text-sm outline-none"
                                        >
                                            <option value="">Auto</option>
                                            {branchOptions.map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label
                                        htmlFor="note"
                                        className="mb-1 block text-xs font-medium text-slate-600"
                                    >
                                        Note (optional)
                                    </label>
                                    <Input
                                        id="note"
                                        name="note"
                                        value={note}
                                        maxLength={500}
                                        onChange={(event) =>
                                            setNote(event.target.value)
                                        }
                                        className="h-10"
                                        placeholder="e.g. Collected at counter"
                                    />
                                </div>
                                {error && (
                                    <p
                                        role="alert"
                                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                                    >
                                        {error}
                                    </p>
                                )}
                                <div className="flex justify-end gap-2">
                                    <Button variant="outline" asChild>
                                        <Link href="/customers/due">
                                            Cancel
                                        </Link>
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={processing || invalid}
                                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                                    >
                                        {processing && (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        )}
                                        Collect {amount ? money(amount) : ''}
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Open Sales ({dueSales.length})</CardTitle>
                    <CardDescription>
                        Oldest due sales are settled first.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {dueSales.length === 0 ? (
                        <p className="text-sm text-slate-500">
                            No open sales. This due comes from an opening
                            balance.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                        <th className="py-2 pr-3 font-medium">
                                            Invoice
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Total
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Paid
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Due
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {dueSales.map((sale) => (
                                        <tr
                                            key={sale.id}
                                            className="border-b border-slate-50 last:border-0"
                                        >
                                            <td className="py-2 pr-3 font-mono font-medium">
                                                {sale.sale_no}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(sale.total)}
                                            </td>
                                            <td className="py-2 pr-3 text-right font-mono">
                                                {money(sale.paid_amount)}
                                            </td>
                                            <td className="py-2 text-right font-mono font-medium text-red-600">
                                                {money(sale.due_amount)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers' },
        { title: 'Customer Due', href: '/customers/due' },
        { title: 'Collect Payment', href: '#' },
    ] satisfies BreadcrumbItem[],
};
