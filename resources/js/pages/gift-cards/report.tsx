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

export default function Report({
    filters,
    summary,
    byBranch,
    history,
    branchOptions,
}: {
    filters: Record<string, string | undefined>;
    summary: {
        issued: number;
        issuedValue: string;
        recharged: string;
        redeemed: string;
        refunded: string;
        outstanding: string;
        expired: number;
        blocked: number;
    };
    byBranch: {
        id: number | null;
        name: string | null;
        total: number;
        issued_value: string;
        outstanding: string;
    }[];
    history: { day: string; type: string; total: string }[];
    branchOptions: { id: number; name: string }[];
}) {
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/gift-cards/report',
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
                        Gift Card Report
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
                        <Link href="/gift-cards">
                            <ArrowLeft className="size-4" /> Gift Cards
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                {[
                    ['Cards Issued', String(summary.issued)],
                    ['Issued Value', money(summary.issuedValue)],
                    ['Total Recharged', money(summary.recharged)],
                    ['Total Redeemed', money(summary.redeemed)],
                    ['Total Refunded', money(summary.refunded)],
                    ['Outstanding Balance', money(summary.outstanding)],
                    ['Expired Cards', String(summary.expired)],
                    ['Blocked Cards', String(summary.blocked)],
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

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Cards</ListHeadCell>
                        <ListHeadCell>Issued value</ListHeadCell>
                        <ListHeadCell>Outstanding</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {byBranch.map((row, index) => (
                            <ListRow key={row.id ?? `none-${index}`}>
                                <ListCell>{row.name ?? 'No branch'}</ListCell>
                                <ListCell>{row.total}</ListCell>
                                <ListCell>{money(row.issued_value)}</ListCell>
                                <ListCell>{money(row.outstanding)}</ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
            </ListCard>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Total</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {history.map((row, index) => (
                            <ListRow key={`${row.day}-${row.type}-${index}`}>
                                <ListCell>{row.day}</ListCell>
                                <ListCell>{row.type}</ListCell>
                                <ListCell>{money(row.total)}</ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
            </ListCard>
        </main>
    );
}
