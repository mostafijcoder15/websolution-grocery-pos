import { Link, router } from '@inertiajs/react';
import {
    BarChart3,
    ChevronLeft,
    ChevronRight,
    Gift,
    Plus,
    Search,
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

type GiftCardRow = {
    id: number;
    card_number: string;
    initial_value: string;
    current_balance: string;
    status: string;
    issued_at: string | null;
    expires_at: string | null;
    customer: { id: number; name: string } | null;
    issuedToCustomer: { id: number; name: string } | null;
    branch: { id: number; name: string } | null;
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

function Status({ value }: { value: string }) {
    const dot =
        value === 'active'
            ? 'bg-emerald-500'
            : value === 'blocked'
              ? 'bg-red-500'
              : value === 'expired'
                ? 'bg-slate-400'
                : 'bg-amber-500';
    const text =
        value === 'active'
            ? 'text-emerald-700'
            : value === 'blocked'
              ? 'text-red-700'
              : value === 'expired'
                ? 'text-slate-600'
                : 'text-amber-700';

    return (
        <StatusDot dotClassName={dot} textClassName={text}>
            {value}
        </StatusDot>
    );
}

export default function Index({
    cards,
    filters,
    summary,
    statuses,
    branchOptions,
    canIssue,
}: {
    cards: Paginated<GiftCardRow>;
    filters: Record<string, string | undefined>;
    summary: {
        total: number;
        active: number;
        blocked: number;
        outstanding: string;
    };
    statuses: string[];
    branchOptions: { id: number; name: string }[];
    canIssue: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/gift-cards',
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

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customer Engagement
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Gift Cards
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Issue, recharge and redeem gift cards at POS.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/gift-cards/report">
                            <BarChart3 className="size-4" /> Report
                        </Link>
                    </Button>
                    {canIssue && (
                        <Button size="sm" className="h-9" asChild>
                            <Link href="/gift-cards/create">
                                <Plus className="size-4" /> Issue Card
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                {[
                    ['Total Cards', String(summary.total)],
                    ['Active', String(summary.active)],
                    ['Blocked', String(summary.blocked)],
                    ['Outstanding Balance', money(summary.outstanding)],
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

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:flex-wrap">
                <div className="relative min-w-0 flex-1 basis-56">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search card number or customer..."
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
                <Select
                    ariaLabel="Balance filter"
                    value={filters.balance ?? ''}
                    onChange={(value) => apply({ balance: value || undefined })}
                    options={[
                        ['', 'Any balance'],
                        ['positive', 'With balance'],
                        ['zero', 'Fully redeemed'],
                    ]}
                />
                <DatePicker
                    id="from"
                    value={from}
                    onChange={setFrom}
                    onBlur={() => apply({})}
                    placeholder="Issued from"
                    className="w-40"
                />
                <DatePicker
                    id="to"
                    value={to}
                    onChange={setTo}
                    onBlur={() => apply({})}
                    placeholder="Issued to"
                    className="w-40"
                />
            </section>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Card Number</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Initial</ListHeadCell>
                        <ListHeadCell>Balance</ListHeadCell>
                        <ListHeadCell>Issued</ListHeadCell>
                        <ListHeadCell>Expires</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {cards.data.map((row) => (
                            <ListRow key={row.id}>
                                <ListCell>
                                    <Link
                                        href={`/gift-cards/${row.id}`}
                                        className="font-mono font-semibold text-[#1e3a5f] hover:underline"
                                    >
                                        {row.card_number}
                                    </Link>
                                </ListCell>
                                <ListCell>
                                    {row.customer?.name ??
                                        row.issuedToCustomer?.name ??
                                        '—'}
                                </ListCell>
                                <ListCell>{money(row.initial_value)}</ListCell>
                                <ListCell>
                                    <span className="font-semibold">
                                        {money(row.current_balance)}
                                    </span>
                                </ListCell>
                                <ListCell>
                                    {row.issued_at
                                        ? new Date(
                                              row.issued_at,
                                          ).toLocaleDateString('en-GB', {
                                              day: 'numeric',
                                              month: 'short',
                                              year: 'numeric',
                                          })
                                        : '—'}
                                </ListCell>
                                <ListCell>
                                    {row.expires_at
                                        ? new Date(
                                              row.expires_at,
                                          ).toLocaleDateString('en-GB', {
                                              day: 'numeric',
                                              month: 'short',
                                              year: 'numeric',
                                          })
                                        : 'No expiry'}
                                </ListCell>
                                <ListCell>
                                    <Status value={row.status} />
                                </ListCell>
                                <ListCell>{row.branch?.name ?? '—'}</ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
                {cards.data.length === 0 && (
                    <EmptyState
                        icon={Gift}
                        title="No gift cards found"
                        description="Issue your first gift card to get started."
                    />
                )}
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Total {cards.total.toLocaleString()}
                    </span>
                    <span className="flex gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            disabled={!cards.prev_page_url}
                            asChild={!!cards.prev_page_url}
                        >
                            {cards.prev_page_url ? (
                                <Link href={cards.prev_page_url} preserveScroll>
                                    <ChevronLeft className="size-4" />
                                </Link>
                            ) : (
                                <ChevronLeft className="size-4" />
                            )}
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            disabled={!cards.next_page_url}
                            asChild={!!cards.next_page_url}
                        >
                            {cards.next_page_url ? (
                                <Link href={cards.next_page_url} preserveScroll>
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
