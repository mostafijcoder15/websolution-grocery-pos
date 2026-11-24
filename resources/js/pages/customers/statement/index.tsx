import { Link, router } from '@inertiajs/react';
import { ArrowLeft, ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { ReceiptText } from 'lucide-react';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Customer,
    CustomerDueSale,
    CustomerLedgerPage,
    CustomerStatementSummary,
} from '@/types/customer';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function formatDate(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

export default function Index({
    customer,
    entries,
    filters,
    summary,
    openSales,
}: {
    customer: Customer;
    entries: CustomerLedgerPage;
    filters: { from: string | null; to: string | null };
    summary: CustomerStatementSummary;
    openSales: CustomerDueSale[];
}) {
    const applyDates = (from: string, to: string) =>
        router.get(
            `/customers/${customer.id}/statement`,
            {
                from: from || undefined,
                to: to || undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const pageHref = (page: number) =>
        `/customers/${customer.id}/statement?${new URLSearchParams({
            ...(filters.from ? { from: filters.from } : {}),
            ...(filters.to ? { to: filters.to } : {}),
            page: String(page),
        }).toString()}`;

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers · Due Statement
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                        {customer.name}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {customer.phone ?? customer.email ?? 'No contact'} ·
                        Current balance {money(summary.currentBalance)}
                    </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href={`/customers/${customer.id}`}>
                            <ArrowLeft className="size-4" /> Customer
                        </Link>
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-9"
                        onClick={() => window.print()}
                    >
                        <Printer className="size-4" /> Print
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-5">
                {(
                    [
                        ['Opening', summary.opening],
                        ['Billed', summary.billed],
                        ['Collected', summary.collected],
                        ['Closing', summary.closing],
                        ['Current Due', summary.currentBalance],
                    ] as const
                ).map(([label, value]) => (
                    <div
                        key={label}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
                    >
                        <span className="block text-xs text-slate-500">
                            {label}
                        </span>
                        <span className="block text-lg font-bold text-slate-900">
                            {money(value)}
                        </span>
                    </div>
                ))}
            </section>

            <Card>
                <CardHeader>
                    <CardTitle>Period</CardTitle>
                    <CardDescription>
                        Opening is the ledger balance before the start date;
                        closing is the last entry in range.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-end gap-3">
                    <div>
                        <label
                            htmlFor="from"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            From
                        </label>
                        <Input
                            id="from"
                            type="date"
                            defaultValue={filters.from ?? ''}
                            className="h-9"
                            onChange={(event) =>
                                applyDates(event.target.value, filters.to ?? '')
                            }
                        />
                    </div>
                    <div>
                        <label
                            htmlFor="to"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            To
                        </label>
                        <Input
                            id="to"
                            type="date"
                            defaultValue={filters.to ?? ''}
                            className="h-9"
                            onChange={(event) =>
                                applyDates(
                                    filters.from ?? '',
                                    event.target.value,
                                )
                            }
                        />
                    </div>
                    {(filters.from || filters.to) && (
                        <Button variant="outline" size="sm" asChild>
                            <Link href={`/customers/${customer.id}/statement`}>
                                Clear
                            </Link>
                        </Button>
                    )}
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>Ledger</CardTitle>
                        <CardDescription>
                            Every due movement in period order.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {entries.data.length === 0 ? (
                            <EmptyState
                                icon={ReceiptText}
                                title="No entries in period"
                                description="Widen the dates to see the full trail."
                                className="py-6"
                            />
                        ) : (
                            <>
                                <ul className="grid gap-2">
                                    {entries.data.map((entry) => (
                                        <li
                                            key={entry.id}
                                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm"
                                        >
                                            <div className="min-w-0">
                                                <p className="font-medium text-slate-900 capitalize">
                                                    {entry.type} ·{' '}
                                                    <span className="font-normal text-slate-500">
                                                        {formatDate(
                                                            entry.created_at,
                                                        )}
                                                    </span>
                                                </p>
                                                <p className="truncate text-xs text-slate-500">
                                                    {entry.note ?? '—'}
                                                </p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p
                                                    className={`font-mono ${Number(entry.amount ?? 0) < 0 ? 'text-emerald-700' : ''}`}
                                                >
                                                    {money(entry.amount)}
                                                </p>
                                                <p className="font-mono text-xs text-slate-500">
                                                    bal{' '}
                                                    {money(entry.balance_after)}
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                                    <span>
                                        Page {entries.current_page} of{' '}
                                        {entries.last_page}
                                    </span>
                                    <span className="flex gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            disabled={entries.current_page <= 1}
                                            asChild={entries.current_page > 1}
                                        >
                                            {entries.current_page > 1 ? (
                                                <Link
                                                    href={pageHref(
                                                        entries.current_page -
                                                            1,
                                                    )}
                                                    preserveScroll
                                                >
                                                    <ChevronLeft className="size-4" />
                                                </Link>
                                            ) : (
                                                <ChevronLeft className="size-4" />
                                            )}
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            disabled={
                                                entries.current_page >=
                                                entries.last_page
                                            }
                                            asChild={
                                                entries.current_page <
                                                entries.last_page
                                            }
                                        >
                                            {entries.current_page <
                                            entries.last_page ? (
                                                <Link
                                                    href={pageHref(
                                                        entries.current_page +
                                                            1,
                                                    )}
                                                    preserveScroll
                                                >
                                                    <ChevronRight className="size-4" />
                                                </Link>
                                            ) : (
                                                <ChevronRight className="size-4" />
                                            )}
                                        </Button>
                                    </span>
                                </div>
                            </>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>
                            Invoice-wise Dues ({openSales.length})
                        </CardTitle>
                        <CardDescription>
                            Unpaid invoices, oldest first.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {openSales.length === 0 ? (
                            <p className="text-sm text-slate-500">
                                No open invoices — balance is settled
                                {Number(summary.currentBalance) < 0 &&
                                    ' (advance held)'}
                                .
                            </p>
                        ) : (
                            <ul className="grid gap-2">
                                {openSales.map((sale) => (
                                    <li
                                        key={sale.id}
                                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm"
                                    >
                                        <div>
                                            <p className="font-mono font-medium">
                                                {sale.sale_no}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                Total {money(sale.total)} · paid{' '}
                                                {money(sale.paid_amount)}
                                            </p>
                                        </div>
                                        <p className="font-mono font-medium text-red-600">
                                            {money(sale.due_amount)}
                                        </p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>
        </main>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers' },
        { title: 'Customer Due', href: '/customers/due' },
        { title: 'Statement', href: '#' },
    ] satisfies BreadcrumbItem[],
};
