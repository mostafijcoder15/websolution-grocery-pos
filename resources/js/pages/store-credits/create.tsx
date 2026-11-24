import { Form, Link } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function Create({
    branchOptions,
    customerOptions,
}: {
    branchOptions: { id: number; name: string }[];
    customerOptions: { id: number; name: string }[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Store Credits · Add
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                        Add Store Credit
                    </h1>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/store-credits">
                        <ArrowLeft className="size-4" /> Back
                    </Link>
                </Button>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle>New wallet credit</CardTitle>
                    <CardDescription>
                        Credited to the customer wallet with a full ledger
                        entry.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form
                        action="/store-credits"
                        method="post"
                        className="grid gap-4"
                    >
                        {({ processing, errors }) => {
                            const fieldErrors = errors as Record<
                                string,
                                string
                            >;
                            return (
                                <>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Customer
                                            </span>
                                            <select
                                                name="customer_id"
                                                required
                                                className="border-input h-9 rounded-md border bg-white px-3 outline-none"
                                            >
                                                <option value="">
                                                    Select customer
                                                </option>
                                                {customerOptions.map(
                                                    (option) => (
                                                        <option
                                                            key={option.id}
                                                            value={option.id}
                                                        >
                                                            {option.name}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                            {fieldErrors.customer_id && (
                                                <span className="text-xs text-red-600">
                                                    {fieldErrors.customer_id}
                                                </span>
                                            )}
                                        </label>
                                        <label className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Branch
                                            </span>
                                            <select
                                                name="branch_id"
                                                className="border-input h-9 rounded-md border bg-white px-3 outline-none"
                                            >
                                                <option value="">
                                                    Default branch
                                                </option>
                                                {branchOptions.map((option) => (
                                                    <option
                                                        key={option.id}
                                                        value={option.id}
                                                    >
                                                        {option.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>
                                    <label className="grid gap-1 text-sm">
                                        <span className="font-medium">
                                            Amount
                                        </span>
                                        <Input
                                            name="amount"
                                            inputMode="decimal"
                                            required
                                            placeholder="0.00"
                                        />
                                        {fieldErrors.amount && (
                                            <span className="text-xs text-red-600">
                                                {fieldErrors.amount}
                                            </span>
                                        )}
                                    </label>
                                    <label className="grid gap-1 text-sm">
                                        <span className="font-medium">
                                            Reason
                                        </span>
                                        <textarea
                                            name="reason"
                                            rows={3}
                                            placeholder="Why is this credit issued?"
                                            className="border-input min-h-20 w-full rounded-md border bg-white px-3 py-2 outline-none"
                                        />
                                    </label>
                                    <Button
                                        type="submit"
                                        size="sm"
                                        className="h-9 w-fit"
                                        disabled={processing}
                                    >
                                        {processing && (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        )}{' '}
                                        Add Credit
                                    </Button>
                                </>
                            );
                        }}
                    </Form>
                </CardContent>
            </Card>
        </main>
    );
}
