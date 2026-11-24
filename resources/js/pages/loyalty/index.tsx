import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    Search,
    Star,
    TrendingUp,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { cn } from '@/lib/utils';
import type {
    LoyaltyFilters,
    LoyaltyMember,
    LoyaltyProgram,
    LoyaltyProgramPage,
} from '@/types/loyalty';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Index({
    programs,
    filters,
    members,
    canCreate,
    canManage,
}: {
    programs: LoyaltyProgramPage;
    filters: LoyaltyFilters;
    members: LoyaltyMember[];
    canCreate: boolean;
    canManage: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));

    const query = (
        overrides: Record<string, string | undefined> = {},
        searchTerm = search,
    ): Record<string, string | undefined> => ({
        search: searchTerm || undefined,
        status: filters.status ?? undefined,
        ...overrides,
        page: undefined,
    });

    const apply = (patch: Record<string, string | undefined>) =>
        router.get('/loyalty', query(patch), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== String(filters.search ?? '')) {
                router.get('/loyalty', query(), {
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                });
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const hasFilters = Boolean(search) || Boolean(filters.status);

    const pageNumbers = ((): number[] => {
        const total = programs.last_page;
        const current = programs.current_page;
        const start = Math.max(1, Math.min(current - 2, total - 4));
        const end = Math.min(total, start + 4);
        return Array.from(
            { length: Math.max(0, end - start + 1) },
            (_, i) => start + i,
        );
    })();

    const pageHref = (page: number): string => {
        const params = new URLSearchParams();
        Object.entries(query({}, String(filters.search ?? ''))).forEach(
            ([key, value]) => {
                if (value !== null && value !== undefined && value !== '') {
                    params.set(key, String(value));
                }
            },
        );
        params.set('page', String(page));
        return `/loyalty?${params.toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Marketing
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Loyalty
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Earn and redeem points across your company.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/loyalty/create">
                            <Star className="size-4" />
                            Add Program
                        </Link>
                    </Button>
                )}
            </header>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search programs..."
                        aria-label="Search programs"
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <select
                    aria-label="Filter status"
                    value={String(filters.status ?? '')}
                    onChange={(event) =>
                        apply({ status: event.target.value || undefined })
                    }
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                >
                    <option value="">All status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Paused</option>
                </select>
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get('/loyalty', {}, { replace: true });
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Program</ListHeadCell>
                        <ListHeadCell>Earn Rate</ListHeadCell>
                        <ListHeadCell>Redemption</ListHeadCell>
                        <ListHeadCell>Members</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {programs.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <Star className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No programs match your search or filters'
                                            : 'No loyalty programs yet'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing the search or filters.'
                                            : 'Create a program to start earning points on member sales.'}
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            programs.data.map((program) => (
                                <ProgramRow
                                    key={program.id}
                                    program={program}
                                    canManage={canManage}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {programs.from ?? 0}–{programs.to ?? 0} of{' '}
                        {programs.total} programs
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                programs.current_page === 1
                                    ? null
                                    : pageHref(programs.current_page - 1)
                            }
                            disabled={programs.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === programs.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                programs.current_page === programs.last_page
                                    ? null
                                    : pageHref(programs.current_page + 1)
                            }
                            disabled={
                                programs.current_page === programs.last_page
                            }
                            label="Next page"
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>

            {members.length > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Users className="size-4 text-[#1e3a5f]" />
                        Top members
                    </h2>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {members.slice(0, 6).map((member) => (
                            <div
                                key={member.id}
                                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                            >
                                <span className="min-w-0">
                                    <span className="block truncate text-sm font-medium text-slate-800">
                                        {member.name}
                                    </span>
                                    <span className="block truncate font-mono text-xs text-slate-400">
                                        {member.phone ?? '—'}
                                    </span>
                                </span>
                                <span className="font-mono text-sm font-bold text-[#1e3a5f]">
                                    {member.loyalty_points.toLocaleString()}
                                </span>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </main>
    );
}

function ProgramRow({
    program,
    canManage,
}: {
    program: LoyaltyProgram;
    canManage: boolean;
}) {
    return (
        <ListRow className="group">
            <ListCell primary>
                <span className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Star className="size-4" />
                    </span>
                    <Link
                        href={`/loyalty/${program.id}`}
                        className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                    >
                        {program.name}
                    </Link>
                </span>
            </ListCell>
            <ListCell>
                <span className="font-mono text-sm text-slate-700">
                    {program.points_per_currency}
                </span>
                <span className="block text-xs text-slate-500">pts per ৳1</span>
            </ListCell>
            <ListCell>
                <span className="font-mono text-sm text-slate-700">
                    {program.redemption_rate}
                </span>
                <span className="block text-xs text-slate-500">pts = ৳1</span>
            </ListCell>
            <ListCell>
                <span className="text-sm text-slate-700">
                    {(program.members_count ?? 0).toLocaleString()}
                </span>
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        program.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        program.is_active
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                    }
                >
                    {program.is_active ? 'Active' : 'Paused'}
                </StatusDot>
            </ListCell>
            <ListCell className="text-right">
                <div className="flex items-center justify-end gap-1">
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`View ${program.name}`}
                        asChild
                    >
                        <Link href={`/loyalty/${program.id}`}>
                            <ExternalLink className="size-4" />
                        </Link>
                    </Button>
                    {canManage && (
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${program.name}`}
                            asChild
                        >
                            <Link href={`/loyalty/${program.id}/edit`}>
                                <Edit3 className="size-4" />
                            </Link>
                        </Button>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <TrendingUp className="size-3.5" />
                        {program.transactions_count ?? 0} tx
                    </span>
                </div>
            </ListCell>
        </ListRow>
    );
}

function Page({
    href,
    disabled,
    active,
    label,
    children,
}: {
    href?: string | null;
    disabled: boolean;
    active?: boolean;
    label: string;
    children: React.ReactNode;
}) {
    return (
        <Button
            variant={active ? 'default' : 'outline'}
            size="icon"
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'size-8',
                active && 'bg-[#1b5bb5] text-white hover:bg-[#164e96]',
            )}
            disabled={disabled || active}
            asChild={!disabled && !active}
        >
            {disabled || active || !href ? (
                <span>{children}</span>
            ) : (
                <Link href={href} preserveScroll>
                    {children}
                </Link>
            )}
        </Button>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/loyalty' },
        { title: 'Loyalty', href: '/loyalty' },
    ] satisfies BreadcrumbItem[],
};
