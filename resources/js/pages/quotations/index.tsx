import { Link, router } from '@inertiajs/react';
import {
    BarChart3,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Plus,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    QuotationFilters,
    QuotationListItem,
    QuotationPage,
} from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function statusDot(status: string): { dot: string; text: string } {
    switch (status) {
        case 'accepted':
        case 'converted':
            return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
        case 'sent':
            return { dot: 'bg-sky-500', text: 'text-sky-700' };
        case 'rejected':
        case 'cancelled':
        case 'expired':
            return { dot: 'bg-red-500', text: 'text-red-700' };
        default:
            return { dot: 'bg-slate-400', text: 'text-slate-500' };
    }
}

const STATUSES = [
    'draft',
    'sent',
    'accepted',
    'rejected',
    'expired',
    'converted',
    'cancelled',
];

export default function Index({
    quotations,
    filters,
    branches,
    customers,
}: {
    quotations: QuotationPage;
    filters: QuotationFilters;
    branches: { id: number; name: string }[];
    customers: { id: number; name: string }[];
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');

    const base = {
        status: filters.status || undefined,
        customer_id: filters.customer_id ?? undefined,
        branch_id: filters.branch_id ?? undefined,
        from: from || undefined,
        to: to || undefined,
        expiring: filters.expiring || undefined,
    };

    const apply = (patch: Record<string, string | number | undefined>) =>
        router.get(
            '/quotations',
            { ...base, search: search || undefined, ...patch, page: undefined },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) apply({});
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search]);

    const reset = () => {
        setSearch('');
        setFrom('');
        setTo('');
        router.get('/quotations', {}, { replace: true });
    };

    const queryString = (extra: Record<string, string> = {}) => {
        const params = Object.fromEntries(
            Object.entries({ ...base, search, ...extra }).filter(
                ([, value]) =>
                    value !== '' && value !== null && value !== undefined,
            ),
        );
        return new URLSearchParams(params as Record<string, string>).toString();
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Quotations
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Price quotes that convert into POS sales on acceptance.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/quotations/report">
                            <BarChart3 className="size-4" />
                            Reports
                        </Link>
                    </Button>
                    <Button size="sm" className="h-9" asChild>
                        <Link href="/quotations/create">
                            <Plus className="size-4" />
                            New Quotation
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search quote no, reference or customer..."
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                    <FilterSelect
                        value={filters.status}
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        options={[
                            ['', 'All status'],
                            ...STATUSES.map(
                                (s) =>
                                    [
                                        s,
                                        s[0].toUpperCase() + s.slice(1),
                                    ] as string[],
                            ),
                        ]}
                    />
                    <FilterSelect
                        value={filters.expiring}
                        onChange={(value) =>
                            apply({ expiring: value || undefined })
                        }
                        options={[
                            ['', 'Any expiry'],
                            ['today', 'Expiring today'],
                            ['3days', 'Expiring in 3 days'],
                            ['7days', 'Expiring in 7 days'],
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.branch_id ?? '')}
                        onChange={(value) =>
                            apply({
                                branch_id: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All branches'],
                            ...branches.map((o) => [String(o.id), o.name]),
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.customer_id ?? '')}
                        onChange={(value) =>
                            apply({
                                customer_id: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All customers'],
                            ...customers.map((o) => [String(o.id), o.name]),
                        ]}
                    />
                    <DatePicker
                        id="from"
                        value={from}
                        onChange={setFrom}
                        onBlur={() => apply({})}
                        placeholder="From date"
                    />
                    <DatePicker
                        id="to"
                        value={to}
                        onChange={setTo}
                        onBlur={() => apply({})}
                        placeholder="To date"
                    />
                </div>
                {(filters.search ||
                    filters.status ||
                    filters.expiring ||
                    filters.customer_id ||
                    filters.branch_id ||
                    from ||
                    to) && (
                    <div>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8"
                            onClick={reset}
                        >
                            <X className="size-4" />
                            Reset filters
                        </Button>
                    </div>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Quote No</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Warehouse</ListHeadCell>
                        <ListHeadCell>Created By</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Items
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Subtotal
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Discount
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Tax</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell>Valid Until</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {quotations.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={14}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No quotations found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a quotation to start a
                                        quote-to-sale flow.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            quotations.data.map((quote: QuotationListItem) => {
                                const status = statusDot(quote.status);
                                return (
                                    <ListRow key={quote.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/quotations/${quote.id}`}
                                                className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {quote.quote_no}
                                            </Link>
                                        </ListCell>
                                        <ListCell>
                                            {String(quote.quote_date).slice(
                                                0,
                                                10,
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {quote.customer?.name ?? 'Walk-in'}
                                        </ListCell>
                                        <ListCell>
                                            {quote.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {quote.warehouse?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {quote.creator?.name ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {quote.items_count ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(quote.subtotal)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(quote.discount)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(quote.tax)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono font-semibold">
                                            {money(quote.total)}
                                        </ListCell>
                                        <ListCell>
                                            {quote.valid_until
                                                ? String(
                                                      quote.valid_until,
                                                  ).slice(0, 10)
                                                : '—'}
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={status.dot}
                                                textClassName={status.text}
                                            >
                                                {quote.status}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                asChild
                                            >
                                                <Link
                                                    href={`/quotations/${quote.id}`}
                                                    aria-label={`View ${quote.quote_no}`}
                                                >
                                                    <ExternalLink className="size-4" />
                                                </Link>
                                            </Button>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {quotations.data.length} of{' '}
                        {quotations.total.toLocaleString()} quotations
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                quotations.current_page > 1
                                    ? `/quotations?${queryString({ page: String(quotations.current_page - 1) })}`
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {quotations.current_page} of{' '}
                            {quotations.last_page}
                        </span>
                        <Page
                            href={
                                quotations.current_page < quotations.last_page
                                    ? `/quotations?${queryString({ page: String(quotations.current_page + 1) })}`
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>
        </main>
    );
}

function FilterSelect({
    value,
    onChange,
    options,
}: {
    value: string;
    onChange: (value: string) => void;
    options: string[][];
}) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            {options.map(([option, label]) => (
                <option key={option} value={option}>
                    {label}
                </option>
            ))}
        </select>
    );
}

function Page({
    href,
    children,
}: {
    href: string | null;
    children: React.ReactNode;
}) {
    return href ? (
        <Button variant="outline" size="icon" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="icon" disabled>
            {children}
        </Button>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Quotations', href: '/quotations' },
    ] satisfies BreadcrumbItem[],
};
