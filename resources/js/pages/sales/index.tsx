import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Download,
    ExternalLink,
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
import type { SaleFilters, SaleListItem, SalePage } from '@/types/sales';

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        maximumFractionDigits: 2,
    });
}

function statusDot(status: string): { dot: string; text: string } {
    switch (status) {
        case 'completed':
            return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
        case 'returned':
            return { dot: 'bg-amber-500', text: 'text-amber-700' };
        case 'cancelled':
            return { dot: 'bg-red-500', text: 'text-red-700' };
        case 'hold':
            return { dot: 'bg-sky-500', text: 'text-sky-700' };
        default:
            return { dot: 'bg-slate-400', text: 'text-slate-500' };
    }
}

function paymentDot(status: string): { dot: string; text: string } {
    switch (status) {
        case 'paid':
            return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
        case 'partial':
            return { dot: 'bg-amber-500', text: 'text-amber-700' };
        case 'overpaid':
            return { dot: 'bg-violet-500', text: 'text-violet-700' };
        default:
            return { dot: 'bg-red-500', text: 'text-red-700' };
    }
}

export default function Index({
    sales,
    filters,
    branches,
    warehouses,
    customers,
    cashiers,
}: {
    sales: SalePage;
    filters: SaleFilters;
    branches: { id: number; name: string }[];
    warehouses: { id: number; name: string; branch_id: number }[];
    customers: { id: number; name: string }[];
    cashiers: { id: number; name: string }[];
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');

    const apply = (patch: Record<string, string | number | undefined>) =>
        router.get(
            '/sales',
            {
                search: search || undefined,
                status: filters.status || undefined,
                payment_status: filters.payment_status || undefined,
                channel: filters.channel || undefined,
                branch_id: filters.branch_id ?? undefined,
                warehouse_id: filters.warehouse_id ?? undefined,
                customer_id: filters.customer_id ?? undefined,
                cashier_id: filters.cashier_id ?? undefined,
                from: from || undefined,
                to: to || undefined,
                min_total: filters.min_total || undefined,
                max_total: filters.max_total || undefined,
                ...patch,
                page: undefined,
            },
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
        router.get(
            '/sales',
            {},
            { preserveState: false, preserveScroll: false, replace: true },
        );
    };

    const pageHref = (page: number) => {
        const params = Object.fromEntries(
            Object.entries({
                ...filters,
                search,
                page: String(page),
            }).filter(([, value]) => value !== '' && value !== null),
        );
        return `/sales?${new URLSearchParams(params as Record<string, string>).toString()}`;
    };

    const exportHref = () => {
        const params = Object.fromEntries(
            Object.entries({ ...filters, search }).filter(
                ([, value]) => value !== '' && value !== null,
            ),
        );
        return `/sales/export?${new URLSearchParams(params as Record<string, string>).toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Sales List
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Every POS sale with payments, dues and returns — one
                        auditable trail.
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <a href={exportHref()}>
                        <Download className="size-4" />
                        Export CSV
                    </a>
                </Button>
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search invoice no, customer name or phone..."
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
                            ['', 'All statuses'],
                            ['completed', 'Completed'],
                            ['hold', 'Held'],
                            ['returned', 'Returned'],
                            ['cancelled', 'Cancelled'],
                        ]}
                    />
                    <FilterSelect
                        value={filters.payment_status}
                        onChange={(value) =>
                            apply({ payment_status: value || undefined })
                        }
                        options={[
                            ['', 'All payment states'],
                            ['paid', 'Paid'],
                            ['partial', 'Partial'],
                            ['unpaid', 'Unpaid'],
                            ['overpaid', 'Overpaid'],
                        ]}
                    />
                    <FilterSelect
                        value={filters.channel}
                        onChange={(value) =>
                            apply({ channel: value || undefined })
                        }
                        options={[
                            ['', 'All sources'],
                            ['pos', 'POS'],
                            ['online', 'Online'],
                            ['phone', 'Phone'],
                            ['delivery', 'Delivery'],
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
                            ...branches.map(
                                (branch) =>
                                    [
                                        String(branch.id),
                                        branch.name,
                                    ] as string[],
                            ),
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.warehouse_id ?? '')}
                        onChange={(value) =>
                            apply({
                                warehouse_id: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All warehouses'],
                            ...warehouses.map(
                                (warehouse) =>
                                    [
                                        String(warehouse.id),
                                        warehouse.name,
                                    ] as string[],
                            ),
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
                            ...customers.map(
                                (customer) =>
                                    [
                                        String(customer.id),
                                        customer.name,
                                    ] as string[],
                            ),
                        ]}
                    />
                    <FilterSelect
                        value={String(filters.cashier_id ?? '')}
                        onChange={(value) =>
                            apply({
                                cashier_id: value ? Number(value) : undefined,
                            })
                        }
                        options={[
                            ['', 'All cashiers'],
                            ...cashiers.map(
                                (cashier) =>
                                    [
                                        String(cashier.id),
                                        cashier.name,
                                    ] as string[],
                            ),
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
                    <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Min total"
                        defaultValue={filters.min_total}
                        onBlur={(event) =>
                            apply({
                                min_total: event.target.value || undefined,
                            })
                        }
                        className="h-9"
                    />
                    <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Max total"
                        defaultValue={filters.max_total}
                        onBlur={(event) =>
                            apply({
                                max_total: event.target.value || undefined,
                            })
                        }
                        className="h-9"
                    />
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-9"
                        onClick={reset}
                    >
                        <X className="size-4" />
                        Reset
                    </Button>
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Invoice</ListHeadCell>
                        <ListHeadCell>Date</ListHeadCell>
                        <ListHeadCell>Customer</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Cashier</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Items
                        </ListHeadCell>
                        <ListHeadCell className="text-right">
                            Total
                        </ListHeadCell>
                        <ListHeadCell className="text-right">Paid</ListHeadCell>
                        <ListHeadCell className="text-right">Due</ListHeadCell>
                        <ListHeadCell>Payment</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {sales.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={12}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No sales found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Complete a sale at the POS counter to
                                        see it here.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            sales.data.map((sale: SaleListItem) => {
                                const status = statusDot(sale.status);
                                const payment = paymentDot(sale.payment_status);
                                return (
                                    <ListRow key={sale.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/sales/${sale.id}`}
                                                className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {sale.sale_no}
                                            </Link>
                                            <span className="block text-xs text-slate-400 uppercase">
                                                {sale.channel}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {String(sale.sale_date).slice(
                                                0,
                                                10,
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            {sale.customer?.name ?? 'Walk-in'}
                                        </ListCell>
                                        <ListCell>
                                            {sale.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {sale.cashier?.name ?? '—'}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {sale.items_count ??
                                                sale.total_items_count}
                                        </ListCell>
                                        <ListCell className="text-right font-mono font-semibold">
                                            {money(sale.total)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(sale.paid_amount)}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {money(sale.due_amount)}
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={payment.dot}
                                                textClassName={payment.text}
                                            >
                                                {sale.payment_status}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={status.dot}
                                                textClassName={status.text}
                                            >
                                                {sale.status}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                asChild
                                            >
                                                <Link
                                                    href={`/sales/${sale.id}`}
                                                    aria-label={`View ${sale.sale_no}`}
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
                        Showing {sales.data.length} of{' '}
                        {sales.total.toLocaleString()} sales
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                sales.current_page > 1
                                    ? pageHref(sales.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {sales.current_page} of {sales.last_page}
                        </span>
                        <Page
                            href={
                                sales.current_page < sales.last_page
                                    ? pageHref(sales.current_page + 1)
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
        { title: 'Sales List', href: '/sales' },
    ] satisfies BreadcrumbItem[],
};
