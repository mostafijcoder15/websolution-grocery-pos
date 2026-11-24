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

export default function Report({
    filters,
    summary,
    distribution,
    byBranch,
    byType,
    byDate,
    branchOptions,
}: {
    filters: Record<string, string | undefined>;
    summary: {
        total: number;
        averageRating: number;
        pending: number;
        resolved: number;
    };
    distribution: Record<string, number>;
    byBranch: {
        id: number;
        name: string;
        total: number;
        average_rating: number;
    }[];
    byType: { feedback_type: string; total: number; average_rating: number }[];
    byDate: { day: string; total: number; average_rating: number }[];
    branchOptions: { id: number; name: string }[];
}) {
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/feedback/report',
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
                        Feedback Report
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
                        <Link href="/feedback">
                            <ArrowLeft className="size-4" /> Feedback
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                {[
                    ['Total feedback', String(summary.total)],
                    ['Average rating', `${summary.averageRating} / 5`],
                    ['Pending', String(summary.pending)],
                    ['Resolved', String(summary.resolved)],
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
                            <ListHeadCell>Feedback by branch</ListHeadCell>
                            <ListHeadCell>Total</ListHeadCell>
                            <ListHeadCell>Avg rating</ListHeadCell>
                        </ListHead>
                        <ListBody>
                            {byBranch.map((row) => (
                                <ListRow key={row.id}>
                                    <ListCell>{row.name}</ListCell>
                                    <ListCell>{row.total}</ListCell>
                                    <ListCell>
                                        {Number(
                                            row.average_rating ?? 0,
                                        ).toFixed(2)}
                                    </ListCell>
                                </ListRow>
                            ))}
                        </ListBody>
                    </ListTable>
                </ListCard>
                <ListCard>
                    <ListTable>
                        <ListHead>
                            <ListHeadCell>Feedback by type</ListHeadCell>
                            <ListHeadCell>Total</ListHeadCell>
                            <ListHeadCell>Avg rating</ListHeadCell>
                        </ListHead>
                        <ListBody>
                            {byType.map((row) => (
                                <ListRow key={row.feedback_type}>
                                    <ListCell>{row.feedback_type}</ListCell>
                                    <ListCell>{row.total}</ListCell>
                                    <ListCell>
                                        {Number(
                                            row.average_rating ?? 0,
                                        ).toFixed(2)}
                                    </ListCell>
                                </ListRow>
                            ))}
                        </ListBody>
                    </ListTable>
                </ListCard>
            </div>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Rating</ListHeadCell>
                        <ListHeadCell>Count</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {[5, 4, 3, 2, 1].map((star) => (
                            <ListRow key={star}>
                                <ListCell>{star} stars</ListCell>
                                <ListCell>
                                    {Number(distribution[String(star)] ?? 0)}
                                </ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
            </ListCard>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Total</ListHeadCell>
                        <ListHeadCell>Avg rating</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {byDate.map((row) => (
                            <ListRow key={row.day}>
                                <ListCell>{row.day}</ListCell>
                                <ListCell>{row.total}</ListCell>
                                <ListCell>
                                    {Number(row.average_rating ?? 0).toFixed(2)}
                                </ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
            </ListCard>
        </main>
    );
}
