import { Link, router } from '@inertiajs/react';
import {
    BarChart3,
    ChevronLeft,
    ChevronRight,
    CreditCard,
    Plus,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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

type CreditRow = {
    id: number;
    code: string;
    initial_amount: string;
    current_amount: string;
    status: string;
    issued_at: string | null;
    expires_at: string | null;
    customer: { id: number; name: string; phone: string | null } | null;
    branch: { id: number; name: string } | null;
};

type Paginated<T> = {
    data: T[];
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

export default function Index({
    credits,
    filters,
    summary,
    statuses,
    branchOptions,
    canCreate,
}: {
    credits: Paginated<CreditRow>;
    filters: Record<string, string | undefined>;
    summary: { vouchers: number; outstanding: string; active: number };
    statuses: string[];
    branchOptions: { id: number; name: string }[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/store-credits',
            {
                ...filters,
                search: search || undefined,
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
                        Store Credits
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Customer wallet credits — separate from gift cards.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/store-credits/report">
                            <BarChart3 className="size-4" /> Report
                        </Link>
                    </Button>
                    {canCreate && (
                        <Button size="sm" className="h-9" asChild>
                            <Link href="/store-credits/create">
                                <Plus className="size-4" /> Add Credit
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-3">
                {[
                    ['Credit Vouchers', String(summary.vouchers)],
                    ['Outstanding Credit', money(summary.outstanding)],
                    ['Active Vouchers', String(summary.active)],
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

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search credit code or customer..."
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
            </section>

            <ListCard>
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Code</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Initial</ListHeadCell>
                        <ListHeadCell>Current</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {credits.data.map((row) => (
                            <ListRow key={row.id}>
                                <ListCell>
                                    <Link
                                        href={`/store-credits/${row.id}`}
                                        className="font-mono font-semibold text-[#1e3a5f] hover:underline"
                                    >
                                        {row.code}
                                    </Link>
                                </ListCell>
                                <ListCell>
                                    {row.customer ? (
                                        <Link
                                            href={`/store-credits/wallet/${row.customer.id}`}
                                            className="hover:underline"
                                        >
                                            {row.customer.name}
                                        </Link>
                                    ) : (
                                        '—'
                                    )}
                                </ListCell>
                                <ListCell>{money(row.initial_amount)}</ListCell>
                                <ListCell>
                                    <span className="font-semibold">
                                        {money(row.current_amount)}
                                    </span>
                                </ListCell>
                                <ListCell>
                                    <StatusDot
                                        dotClassName={
                                            row.status === 'active'
                                                ? 'bg-emerald-500'
                                                : row.status === 'blocked'
                                                  ? 'bg-red-500'
                                                  : 'bg-slate-400'
                                        }
                                        textClassName={
                                            row.status === 'active'
                                                ? 'text-emerald-700'
                                                : row.status === 'blocked'
                                                  ? 'text-red-700'
                                                  : 'text-slate-600'
                                        }
                                    >
                                        {row.status}
                                    </StatusDot>
                                </ListCell>
                                <ListCell>{row.branch?.name ?? '—'}</ListCell>
                            </ListRow>
                        ))}
                    </ListBody>
                </ListTable>
                {credits.data.length === 0 && (
                    <EmptyState
                        icon={CreditCard}
                        title="No store credits found"
                        description="Issue store credit to a customer to get started."
                    />
                )}
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Total {credits.total.toLocaleString()}
                    </span>
                    <span className="flex gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            disabled={!credits.prev_page_url}
                            asChild={!!credits.prev_page_url}
                        >
                            {credits.prev_page_url ? (
                                <Link
                                    href={credits.prev_page_url}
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
                            disabled={!credits.next_page_url}
                            asChild={!!credits.next_page_url}
                        >
                            {credits.next_page_url ? (
                                <Link
                                    href={credits.next_page_url}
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
