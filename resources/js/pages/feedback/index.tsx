import { Link, router } from '@inertiajs/react';
import {
    BarChart3,
    ChevronLeft,
    ChevronRight,
    MessageSquare,
    Plus,
    Search,
    Star,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
    StatusDot,
} from '@/components/ui/list-card';

type FeedbackRow = {
    id: number;
    rating: number | null;
    feedback_type: string | null;
    subject: string | null;
    message: string | null;
    comment: string | null;
    status: string;
    created_at: string;
    customer: { id: number; name: string; phone: string | null } | null;
    branch: { id: number; name: string } | null;
    sale: { id: number; sale_no: string } | null;
    product: { id: number; name: string } | null;
};

type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
    total: number;
};

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function Select({
    value,
    onChange,
    options,
    ariaLabel,
}: {
    value: string;
    onChange: (value: string) => void;
    options: [string, string][];
    ariaLabel: string;
}) {
    return (
        <select
            aria-label={ariaLabel}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="border-input h-9 rounded-md border bg-white px-3 text-sm outline-none"
        >
            {options.map(([optionValue, label]) => (
                <option key={optionValue} value={optionValue}>
                    {label}
                </option>
            ))}
        </select>
    );
}

function Stars({ rating }: { rating: number | null }) {
    if (rating === null) {
        return <span className="text-xs text-slate-400">No rating</span>;
    }

    return (
        <span
            className="inline-flex items-center gap-0.5"
            aria-label={`${rating} out of 5 stars`}
        >
            {[1, 2, 3, 4, 5].map((star) => (
                <Star
                    key={star}
                    className={
                        star <= rating
                            ? 'size-3.5 fill-amber-400 text-amber-400'
                            : 'size-3.5 text-slate-300'
                    }
                />
            ))}
        </span>
    );
}

function statusClasses(status: string): [string, string] {
    if (['resolved', 'closed', 'responded'].includes(status)) {
        return ['bg-emerald-500', 'text-emerald-700'];
    }
    if (['pending', 'open'].includes(status)) {
        return ['bg-amber-500', 'text-amber-700'];
    }
    if (['rejected'].includes(status)) {
        return ['bg-red-500', 'text-red-700'];
    }
    return ['bg-sky-500', 'text-sky-700'];
}

function Status({ value }: { value: string }) {
    const [dotClassName, textClassName] = statusClasses(value);

    return (
        <StatusDot dotClassName={dotClassName} textClassName={textClassName}>
            {value}
        </StatusDot>
    );
}

export default function Index({
    feedback,
    filters,
    summary,
    distribution,
    branchOptions,
    statuses,
    types,
    canCreate,
}: {
    feedback: Paginated<FeedbackRow>;
    filters: Record<string, string | undefined>;
    summary: {
        total: number;
        pending: number;
        positive: number;
        negative: number;
        averageRating: number;
    };
    distribution: Record<string, number>;
    branchOptions: { id: number; name: string }[];
    statuses: string[];
    types: string[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/feedback',
            {
                ...filters,
                search: search || undefined,
                from: from || undefined,
                to: to || undefined,
                ...patch,
                page: undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) {
                apply({});
            }
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search]);

    const maxBucket = Math.max(1, ...Object.values(distribution).map(Number));

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customer Engagement
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Customer Feedback
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Ratings and reviews across branches, products and sales.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/feedback/report">
                            <BarChart3 className="size-4" /> Report
                        </Link>
                    </Button>
                    {canCreate && (
                        <Button size="sm" className="h-9" asChild>
                            <Link href="/feedback/create">
                                <Plus className="size-4" /> New Feedback
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-5">
                {[
                    ['Total Feedback', String(summary.total)],
                    ['Pending', String(summary.pending)],
                    ['Positive (4–5★)', String(summary.positive)],
                    ['Negative (1–2★)', String(summary.negative)],
                    ['Average Rating', `${money(summary.averageRating)} / 5`],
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

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-sm font-semibold text-slate-900">
                    Rating distribution
                </p>
                <div className="mt-3 grid gap-2">
                    {[5, 4, 3, 2, 1].map((star) => {
                        const count = Number(distribution[String(star)] ?? 0);
                        return (
                            <div
                                key={star}
                                className="flex items-center gap-2 text-xs text-slate-600"
                            >
                                <span className="w-8 shrink-0 font-semibold">
                                    {star} ★
                                </span>
                                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                        className="h-full rounded-full bg-amber-400"
                                        style={{
                                            width: `${(count / maxBucket) * 100}%`,
                                        }}
                                    />
                                </div>
                                <span className="w-10 shrink-0 text-right">
                                    {count}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:flex-wrap">
                <div className="relative min-w-0 flex-1 basis-56">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search subject, message or customer..."
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                            aria-label="Clear search"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <Select
                    ariaLabel="Status filter"
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ...statuses.map((s): [string, string] => [s, s]),
                    ]}
                />
                <Select
                    ariaLabel="Rating filter"
                    value={filters.rating ?? ''}
                    onChange={(value) => apply({ rating: value || undefined })}
                    options={[
                        ['', 'All ratings'],
                        ['5', '5 stars'],
                        ['4', '4 stars'],
                        ['3', '3 stars'],
                        ['2', '2 stars'],
                        ['1', '1 star'],
                    ]}
                />
                <Select
                    ariaLabel="Type filter"
                    value={filters.type ?? ''}
                    onChange={(value) => apply({ type: value || undefined })}
                    options={[
                        ['', 'All types'],
                        ...types.map((t): [string, string] => [t, t]),
                    ]}
                />
                <Select
                    ariaLabel="Branch filter"
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map((o): [string, string] => [
                            String(o.id),
                            o.name,
                        ]),
                    ]}
                />
                <DatePicker
                    id="from"
                    value={from}
                    onChange={(value) => {
                        setFrom(value);
                    }}
                    onBlur={() => apply({})}
                    placeholder="From date"
                    className="w-40"
                />
                <DatePicker
                    id="to"
                    value={to}
                    onChange={(value) => {
                        setTo(value);
                    }}
                    onBlur={() => apply({})}
                    placeholder="To date"
                    className="w-40"
                />
            </section>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Feedback</ListHeadCell>
                        <ListHeadCell>Rating</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {feedback.data.map((row) => (
                            <ListRow key={row.id}>
                                <ListCell>
                                    <Link
                                        href={`/feedback/${row.id}`}
                                        className="font-semibold text-[#1e3a5f] hover:underline"
                                    >
                                        {row.subject ||
                                            row.feedback_type ||
                                            'Feedback'}
                                    </Link>
                                    <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-slate-500">
                                        {row.message || row.comment || '—'}
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                        {row.sale
                                            ? `Invoice ${row.sale.sale_no} · `
                                            : ''}
                                        {new Date(
                                            row.created_at,
                                        ).toLocaleDateString('en-GB', {
                                            day: 'numeric',
                                            month: 'short',
                                            year: 'numeric',
                                        })}
                                    </p>
                                </ListCell>
                                <ListCell>
                                    <Stars rating={row.rating} />
                                </ListCell>
                                <ListCell>
                                    {row.customer
                                        ? `${row.customer.name} (${row.customer.phone ?? '—'})`
                                        : 'Walk-in'}
                                </ListCell>
                                <ListCell>{row.branch?.name ?? '—'}</ListCell>
                                <ListCell>
                                    <Status value={row.status} />
                                </ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
                {feedback.data.length === 0 && (
                    <EmptyState
                        icon={MessageSquare}
                        title="No feedback found"
                        description="Try adjusting the filters or record new customer feedback."
                    />
                )}
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Total {feedback.total.toLocaleString()}
                    </span>
                    <span className="flex gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            disabled={!feedback.prev_page_url}
                            asChild={!!feedback.prev_page_url}
                        >
                            {feedback.prev_page_url ? (
                                <Link
                                    href={feedback.prev_page_url}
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
                            size="icon"
                            disabled={!feedback.next_page_url}
                            asChild={!!feedback.next_page_url}
                        >
                            {feedback.next_page_url ? (
                                <Link
                                    href={feedback.next_page_url}
                                    preserveScroll
                                >
                                    <ChevronRight className="size-4" />
                                </Link>
                            ) : (
                                <ChevronRight className="size-4" />
                            )}
                        </Button>
                    </span>
                </ListFooter>
            </ListCard>
        </main>
    );
}
