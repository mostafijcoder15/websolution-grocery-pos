import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import {
    ListBody,
    ListCard,
    ListCell,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
} from '@/components/ui/list-card';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function absMoney(value: string | null | undefined): string {
    return money(value ? Math.abs(Number(value)) : 0);
}

export default function Report({
    filters,
    summary,
    byCustomer,
    byBranch,
    history,
    branchOptions,
}: {
    filters: Record<string, string | undefined>;
    summary: {
        issued: string;
        returnCredits: string;
        adjustments: string;
        used: string;
        outstanding: string;
    };
    byCustomer: { id: number; name: string; net: string; entries: number }[];
    byBranch: {
        id: number | null;
        name: string | null;
        net: string;
        entries: number;
    }[];
    history: {
        id: number;
        type: string;
        amount: string;
        created_at: string;
        customer: { name: string } | null;
    }[];
    branchOptions: { id: number; name: string }[];
}) {
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/store-credits/report',
            {
                ...filters,
                from: from || undefined,
                to: to || undefined,
                ...patch,
            },
            { preserveState: true, replace: true },
        );

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Reports
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Store Credit Report
                    </h1>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        aria-label="Branch filter"
                        value={filters.branch ?? ''}
                        onChange={(event) =>
                            apply({ branch: event.target.value || undefined })
                        }
                        className="border-input h-9 rounded-md border bg-white px-3 text-sm outline-none"
                    >
                        <option value="">All branches</option>
                        {branchOptions.map((option) => (
                            <option key={option.id} value={option.id}>
                                {option.name}
                            </option>
                        ))}
                    </select>
                    <DatePicker
                        id="from"
                        value={from}
                        onChange={setFrom}
                        onBlur={() => apply({})}
                        placeholder="From date"
                        className="w-40"
                    />
                    <DatePicker
                        id="to"
                        value={to}
                        onChange={setTo}
                        onBlur={() => apply({})}
                        placeholder="To date"
                        className="w-40"
                    />
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/store-credits">
                            <ArrowLeft className="size-4" /> Store Credits
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-5">
                {[
                    ['Credits Issued', money(summary.issued)],
                    ['Return Credits', money(summary.returnCredits)],
                    ['Adjustments', money(summary.adjustments)],
                    ['Credits Used', absMoney(summary.used)],
                    ['Outstanding', money(summary.outstanding)],
                ].map(([label, value]) => (
                    <div
                        key={label}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
                    >
                        <span className="block text-xs text-slate-500">
                            {label}
                        </span>
                        <span className="block text-lg font-bold text-slate-900">
                            {value}
                        </span>
                    </div>
                ))}
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
                <ListCard>
                    <ListTable>
                        <ListHead>
                            <ListHeadCell>Credit by customer</ListHeadCell>
                            <ListHeadCell>Net</ListHeadCell>
                            <ListHeadCell>Entries</ListHeadCell>
                        </ListHead>
                        <ListBody>
                            {byCustomer.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell>{row.name}</ListCell>
                                    <ListCell>{money(row.net)}</ListCell>
                                    <ListCell>{row.entries}</ListCell>
                                </ListRow>
                            ))}
                        </ListBody>
                    </ListTable>
                </ListCard>
                <ListCard>
                    <ListTable>
                        <ListHead>
                            <ListHeadCell>Credit by branch</ListHeadCell>
                            <ListHeadCell>Net</ListHeadCell>
                            <ListHeadCell>Entries</ListHeadCell>
                        </ListHead>
                        <ListBody>
                            {byBranch.map((row, index) => (
                                <ListRow key={row.id ?? `none-${index}`}>
                                    <ListCell>
                                        {row.name ?? 'No branch'}
                                    </ListCell>
                                    <ListCell>{money(row.net)}</ListCell>
                                    <ListCell>{row.entries}</ListCell>
                                </ListRow>
                            ))}
                        </ListBody>
                    </ListTable>
                </ListCard>
            </div>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Transaction</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Amount</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {history.map((row) => (
                            <ListRow key={row.id}>
                                <ListCell>{row.type}</ListCell>
                                <ListCell>{row.customer?.name ?? '—'}</ListCell>
                                <ListCell>{money(row.amount)}</ListCell>
                                <ListCell>
                                    {new Date(row.created_at).toLocaleString(
                                        'en-GB',
                                    )}
                                </ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
            </ListCard>
        </main>
    );
}
