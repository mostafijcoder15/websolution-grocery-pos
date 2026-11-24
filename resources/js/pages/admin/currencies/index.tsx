import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    Check,
    ChevronLeft,
    ChevronRight,
    CircleSlash2,
    Coins,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Power,
    Search,
    Star,
    Trash2,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import type { Currency, CurrencyPage, CurrencySummary } from '@/types/currency';
import type { BreadcrumbItem } from '@/types/navigation';

type ConfirmState = {
    action: 'base' | 'status' | 'delete';
    currency: Currency;
} | null;

export default function Index({
    currencies,
    filters,
    summary,
    canCreate,
    canManage,
}: {
    currencies: CurrencyPage;
    filters: {
        search: string;
        status: string | null;
        base: string | null;
    };
    summary: CurrencySummary;
    canCreate: boolean;
    canManage: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [confirm, setConfirm] = useState<ConfirmState>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) {
                router.get(
                    '/admin/currencies',
                    {
                        search: search || undefined,
                        status: filters.status || undefined,
                        base: filters.base || undefined,
                    },
                    {
                        preserveState: true,
                        preserveScroll: true,
                        replace: true,
                    },
                );
            }
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search, filters]);

    const filter = (key: string, value: string): void => {
        router.get(
            '/admin/currencies',
            {
                search: search || undefined,
                status: filters.status || undefined,
                base: filters.base || undefined,
                [key]: value || undefined,
            },
            { preserveState: true, replace: true },
        );
    };

    const clearFilters = (): void => {
        setSearch('');
        router.get('/admin/currencies', {}, { replace: true });
    };

    const closeConfirm = (): void => {
        if (!busy) {
            setConfirm(null);
        }
    };

    const runConfirm = (): void => {
        if (!confirm) {
            return;
        }
        const { action, currency } = confirm;
        setBusy(true);
        const done = (): void => {
            setBusy(false);
            setConfirm(null);
        };
        if (action === 'base') {
            router.patch(
                `/admin/currencies/${currency.id}/set-base`,
                undefined,
                {
                    preserveScroll: true,
                    onFinish: done,
                },
            );
        } else if (action === 'status') {
            router.patch(
                `/admin/currencies/${currency.id}/status`,
                { is_active: !currency.is_active },
                { preserveScroll: true, onFinish: done },
            );
        } else {
            router.delete(`/admin/currencies/${currency.id}`, {
                preserveScroll: true,
                onError: (errors: Record<string, string>) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'Unable to complete the request. Please try again.',
                    );
                },
                onFinish: done,
            });
        }
    };

    const hasFilters = Boolean(search || filters.status || filters.base);

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Currencies
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage the global currencies used across the Grocery POS
                        system.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/admin/currencies/create">
                            <Plus className="size-4" />
                            Add currency
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Currency summary"
                className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            >
                <SummaryCard
                    icon={<Coins className="size-4" />}
                    label="Total Currencies"
                    value={String(summary.total)}
                />
                <SummaryCard
                    icon={<Check className="size-4" />}
                    label="Active"
                    value={String(summary.active)}
                />
                <SummaryCard
                    icon={<CircleSlash2 className="size-4" />}
                    label="Inactive"
                    value={String(summary.inactive)}
                />
                <SummaryCard
                    icon={<Star className="size-4" />}
                    label="Base Currency"
                    value={summary.base ?? '—'}
                />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search currencies..."
                        aria-label="Search currencies"
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                            className="absolute top-2 right-3 text-slate-400 hover:text-slate-700"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <select
                    aria-label="Filter status"
                    value={filters.status ?? ''}
                    onChange={(event) => filter('status', event.target.value)}
                    className="focus-visible:ring-ring h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2"
                >
                    <option value="">All status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                </select>
                <select
                    aria-label="Filter base currency"
                    value={filters.base ?? ''}
                    onChange={(event) => filter('base', event.target.value)}
                    className="focus-visible:ring-ring h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2"
                >
                    <option value="">All base status</option>
                    <option value="base">Base only</option>
                    <option value="regular">Non-base only</option>
                </select>
                {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                        Clear
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Code</ListHeadCell>
                        <ListHeadCell>Currency</ListHeadCell>
                        <ListHeadCell>Symbol</ListHeadCell>
                        <ListHeadCell>Decimals</ListHeadCell>
                        <ListHeadCell>Base</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {currencies.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-14 text-center"
                                >
                                    <Banknote className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No currencies match your current filters'
                                            : 'No currencies found'}
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing one or more filters.'
                                            : 'Add a currency to start configuring your global currency master.'}
                                    </p>
                                    {hasFilters ? (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="mt-4"
                                            onClick={clearFilters}
                                        >
                                            Clear filters
                                        </Button>
                                    ) : (
                                        canCreate && (
                                            <Button
                                                size="sm"
                                                asChild
                                                className="mt-4 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                                            >
                                                <Link href="/admin/currencies/create">
                                                    <Plus className="size-4" />
                                                    Add currency
                                                </Link>
                                            </Button>
                                        )
                                    )}
                                </td>
                            </tr>
                        ) : (
                            currencies.data.map((currency) => (
                                <CurrencyRow
                                    key={currency.id}
                                    currency={currency}
                                    canManage={canManage}
                                    onConfirm={setConfirm}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {currencies.from ?? 0}–{currencies.to ?? 0} of{' '}
                        {currencies.total} currencies
                    </span>
                    <div className="flex gap-1">
                        <Page
                            href={currencies.links[0]?.url}
                            disabled={currencies.current_page === 1}
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={currencies.links.at(-1)?.url}
                            disabled={
                                currencies.current_page === currencies.last_page
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>

            <Dialog open={confirm !== null} onOpenChange={closeConfirm}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>
                                    {confirm?.action === 'base' &&
                                        'Set Base Currency?'}
                                    {confirm?.action === 'status' &&
                                        (confirm.currency.is_active
                                            ? 'Deactivate Currency?'
                                            : 'Activate Currency?')}
                                    {confirm?.action === 'delete' &&
                                        'Delete Currency?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {confirm?.action === 'base' &&
                                        `${summary.base ?? 'No currency'} is currently the base currency. Do you want to change the base currency to ${confirm.currency.code}?`}
                                    {confirm?.action === 'status' &&
                                        (confirm.currency.is_active
                                            ? 'This currency will no longer be available for normal selection.'
                                            : 'This currency will become available for normal operations.')}
                                    {confirm?.action === 'delete' &&
                                        `Are you sure you want to delete ${confirm.currency.code}? This cannot be undone.`}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={closeConfirm}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={busy}
                            variant={
                                confirm?.action === 'delete'
                                    ? 'destructive'
                                    : 'default'
                            }
                            onClick={runConfirm}
                            className={
                                confirm?.action === 'delete'
                                    ? undefined
                                    : 'bg-[#1b5bb5] text-white hover:bg-[#164e96]'
                            }
                        >
                            {confirm?.action === 'base' &&
                                'Set as Base Currency'}
                            {confirm?.action === 'status' &&
                                (confirm.currency.is_active
                                    ? 'Deactivate'
                                    : 'Activate')}
                            {confirm?.action === 'delete' && 'Delete Currency'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function SummaryCard({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block text-xs text-slate-500">{label}</span>
                <span className="block truncate text-lg font-bold tracking-tight text-slate-900">
                    {value}
                </span>
            </span>
        </div>
    );
}

function CurrencyRow({
    currency,
    canManage,
    onConfirm,
}: {
    currency: Currency;
    canManage: boolean;
    onConfirm: (confirm: {
        action: 'base' | 'status' | 'delete';
        currency: Currency;
    }) => void;
}) {
    return (
        <ListRow className="group">
            <ListCell primary>
                <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                    {currency.code}
                </code>
            </ListCell>
            <ListCell primary>
                <div className="flex items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-sm font-bold text-[#1e3a5f]">
                        {currency.symbol ?? currency.code.slice(0, 1)}
                    </div>
                    <Link
                        href={`/admin/currencies/${currency.id}`}
                        className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                    >
                        {currency.name}
                    </Link>
                </div>
            </ListCell>
            <ListCell>
                {currency.symbol ?? <span className="text-slate-400">—</span>}
            </ListCell>
            <ListCell>{currency.decimal_places}</ListCell>
            <ListCell>
                {currency.is_base ? (
                    <Badge variant="outline">
                        <Star className="size-3" />
                        Base
                    </Badge>
                ) : (
                    <span className="text-slate-400">-</span>
                )}
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        currency.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        currency.is_active
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                    }
                >
                    {currency.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell>{formatDate(currency.created_at)}</ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${currency.code}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Currency actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/admin/currencies/${currency.id}`}>
                                <ExternalLink className="size-4" />
                                View currency
                            </Link>
                        </DropdownMenuItem>
                        {canManage && (
                            <DropdownMenuItem asChild>
                                <Link
                                    href={`/admin/currencies/${currency.id}/edit`}
                                >
                                    <Edit3 className="size-4" />
                                    Edit currency
                                </Link>
                            </DropdownMenuItem>
                        )}
                        {canManage && !currency.is_base && (
                            <DropdownMenuItem
                                onClick={() =>
                                    onConfirm({ action: 'base', currency })
                                }
                            >
                                <Star className="size-4" />
                                Set as base
                            </DropdownMenuItem>
                        )}
                        {canManage && (
                            <DropdownMenuItem
                                onClick={() =>
                                    onConfirm({ action: 'status', currency })
                                }
                            >
                                <Power className="size-4" />
                                {currency.is_active ? 'Deactivate' : 'Activate'}
                            </DropdownMenuItem>
                        )}
                        {canManage && !currency.is_base && (
                            <DropdownMenuItem
                                onClick={() =>
                                    onConfirm({ action: 'delete', currency })
                                }
                            >
                                <Trash2 className="size-4 text-red-500" />
                                <span className="text-red-600">Delete</span>
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </ListCell>
        </ListRow>
    );
}

function Page({
    href,
    disabled,
    children,
}: {
    href?: string | null;
    disabled: boolean;
    children: React.ReactNode;
}) {
    return (
        <Button
            variant="outline"
            size="icon"
            className="size-8"
            disabled={disabled}
            asChild={!disabled}
        >
            {disabled ? (
                <span>{children}</span>
            ) : (
                <Link href={href ?? '#'} preserveScroll>
                    {children}
                </Link>
            )}
        </Button>
    );
}

function formatDate(value: string): string {
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(new Date(value));
}

Index.layout = {
    breadcrumbs: [
        { title: 'Currencies', href: '/admin/currencies' },
    ] satisfies BreadcrumbItem[],
};
