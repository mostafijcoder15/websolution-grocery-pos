import { Link, router } from '@inertiajs/react';
import {
    Building2,
    Check,
    ChevronLeft,
    ChevronRight,
    CircleSlash2,
    Edit3,
    ExternalLink,
    Globe2,
    Mail,
    MoreHorizontal,
    Plus,
    Search,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { CompanyLogo } from '@/components/company-logo';
import type { Company, Paginated } from '@/types/company';
import type { BreadcrumbItem } from '@/types/navigation';
import { create } from '@/routes/admin/company';

type Props = {
    companies: Paginated<Company>;
    filters: { search: string; status: string | null; currency: string | null };
    currencies: string[];
    canCreate: boolean;
};

export default function Index({
    companies,
    filters,
    currencies,
    canCreate,
}: Props) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [isSearching, setIsSearching] = useState(false);
    const hasFilters = Boolean(search || filters.status || filters.currency);
    const resultLabel = useMemo(() => {
        if (search) {
            return `${companies.total} ${companies.total === 1 ? 'company' : 'companies'} matching "${search}"`;
        }

        return `${companies.total} ${companies.total === 1 ? 'company' : 'companies'}`;
    }, [companies.total, search]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search === (filters.search ?? '')) {
                return;
            }

            setIsSearching(true);
            router.get(
                '/admin/company',
                {
                    search: search || undefined,
                    status: filters.status || undefined,
                    currency: filters.currency || undefined,
                },
                {
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                    onFinish: () => setIsSearching(false),
                },
            );
        }, 350);

        return () => window.clearTimeout(timer);
    }, [filters.search, filters.status, filters.currency, search]);

    const filter = (key: string, value: string) => {
        router.get(
            '/admin/company',
            {
                search: search || undefined,
                status: filters.status || undefined,
                currency: filters.currency || undefined,
                [key]: value || undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const clearFilters = () => {
        setSearch('');
        router.get(
            '/admin/company',
            {},
            { preserveState: true, replace: true },
        );
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Companies
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage business information, tenants and domains.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href={create()}>
                            <Plus className="size-4" />
                            Add company
                        </Link>
                    </Button>
                )}
            </header>

            <section
                aria-label="Company filters"
                className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="relative min-w-0 flex-1 lg:max-w-xl">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search companies, email, phone or domain..."
                            aria-label="Search companies"
                            className="h-9 border-slate-200 bg-slate-50/60 pr-9 pl-9 focus-visible:bg-white"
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
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                            <SlidersHorizontal className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-slate-400" />
                            <select
                                value={filters.status ?? ''}
                                onChange={(event) =>
                                    filter('status', event.target.value)
                                }
                                aria-label="Filter by status"
                                className="focus-visible:ring-ring h-9 min-w-32 appearance-none rounded-md border border-slate-200 bg-white pr-8 pl-8 text-sm text-slate-700 outline-none focus-visible:ring-2"
                            >
                                <option value="">All status</option>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                            <select
                                value={filters.currency ?? ''}
                                onChange={(event) =>
                                    filter('currency', event.target.value)
                                }
                                aria-label="Filter by currency"
                                className="focus-visible:ring-ring h-9 min-w-32 appearance-none rounded-md border border-slate-200 bg-white pr-8 pl-3 text-sm text-slate-700 outline-none focus-visible:ring-2"
                            >
                                <option value="">All currencies</option>
                                {currencies.map((code) => (
                                    <option key={code} value={code}>
                                        {code}
                                    </option>
                                ))}
                            </select>
                        </div>
                        {hasFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={clearFilters}
                            >
                                Clear filters
                            </Button>
                        )}
                    </div>
                </div>
            </section>

            <div className="flex min-h-5 items-center justify-between gap-3 px-1 text-xs text-slate-500">
                <span>{resultLabel}</span>
                {isSearching && (
                    <span className="flex items-center gap-2">
                        <span className="size-1.5 animate-pulse rounded-full bg-[#1e3a5f]" />
                        Updating results...
                    </span>
                )}
                {!isSearching && companies.total > 0 && (
                    <span>
                        Showing {companies.from}–{companies.to}
                    </span>
                )}
            </div>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Company</ListHeadCell>
                        <ListHeadCell>Contact</ListHeadCell>
                        <ListHeadCell>Primary domain</ListHeadCell>
                        <ListHeadCell>Currency</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell>Created</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {companies.data.length === 0 ? (
                            <EmptyState
                                canCreate={canCreate}
                                hasFilters={hasFilters}
                                search={search}
                                onClear={clearFilters}
                            />
                        ) : (
                            companies.data.map((company) => (
                                <CompanyRow
                                    key={company.id}
                                    company={company}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="hidden sm:inline">
                        Showing {companies.from ?? 0}–{companies.to ?? 0} of{' '}
                        {companies.total} companies
                    </span>
                    <span className="sm:hidden">
                        {companies.current_page} / {companies.last_page}
                    </span>
                    <Pagination companies={companies} />
                </ListFooter>
            </ListCard>
        </main>
    );
}

function CompanyRow({ company }: { company: Company }) {
    const primaryDomain = company.primary_domain?.[0];
    const domainCount = company.domains?.length ?? (primaryDomain ? 1 : 0);

    return (
        <ListRow className="group">
            <ListCell primary className="min-w-[260px]">
                <div className="flex items-center gap-3">
                    <CompanyLogo
                        name={company.name}
                        logo={company.logo}
                        size="sm"
                    />
                    <div className="min-w-0">
                        <Link
                            href={`/admin/company/${company.id}`}
                            className="block max-w-[240px] truncate text-sm font-semibold text-slate-900 hover:text-[#1e3a5f]"
                        >
                            {company.name}
                        </Link>
                        <p className="max-w-[240px] truncate text-xs font-normal text-slate-500">
                            {company.legal_name || `/${company.slug}`}
                        </p>
                        {company.legal_name && (
                            <p className="font-mono text-[11px] font-normal text-slate-400">
                                /{company.slug}
                            </p>
                        )}
                    </div>
                </div>
            </ListCell>
            <ListCell className="min-w-[190px]">
                <div className="flex items-center gap-2 text-slate-700">
                    <Mail className="size-3.5 text-slate-400" />
                    <span className="max-w-[170px] truncate">
                        {company.email || 'No email'}
                    </span>
                </div>
                {company.phone && (
                    <p className="mt-1 pl-5 text-xs text-slate-400">
                        {company.phone}
                    </p>
                )}
            </ListCell>
            <ListCell className="min-w-[170px]">
                {primaryDomain ? (
                    <div className="flex items-center gap-2">
                        <Globe2 className="size-3.5 text-slate-400" />
                        <span className="max-w-[150px] truncate text-slate-700">
                            {primaryDomain.domain}
                        </span>
                        {domainCount > 1 && (
                            <span className="text-xs text-slate-400">
                                +{domainCount - 1}
                            </span>
                        )}
                    </div>
                ) : (
                    <span className="text-slate-400">No domain</span>
                )}
            </ListCell>
            <ListCell>
                <span className="font-semibold tracking-wide text-slate-700">
                    {company.currency}
                </span>
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        company.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        company.is_active
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                    }
                >
                    {company.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell>
                <span className="whitespace-nowrap text-slate-500">
                    {formatDate(company.created_at)}
                </span>
            </ListCell>
            <ListCell className="text-right">
                <CompanyActions company={company} />
            </ListCell>
        </ListRow>
    );
}

function CompanyActions({ company }: { company: Company }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-slate-500 opacity-70 group-hover:opacity-100 focus-visible:opacity-100"
                    aria-label={`Actions for ${company.name}`}
                >
                    <MoreHorizontal className="size-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="text-xs font-normal text-slate-400">
                    Company actions
                </DropdownMenuLabel>
                <DropdownMenuItem asChild>
                    <Link href={`/admin/company/${company.id}`}>
                        <ExternalLink className="size-4" />
                        View company
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href={`/admin/company/${company.id}/edit`}>
                        <Edit3 className="size-4" />
                        Edit company
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href={`/admin/company/${company.id}#domains`}>
                        <Globe2 className="size-4" />
                        Manage domains
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    onClick={() =>
                        router.post(
                            `/admin/company/${company.id}/toggle-status`,
                        )
                    }
                >
                    {company.is_active ? (
                        <>
                            <CircleSlash2 className="size-4" />
                            Deactivate
                        </>
                    ) : (
                        <>
                            <Check className="size-4" />
                            Activate
                        </>
                    )}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function EmptyState({
    canCreate,
    hasFilters,
    search,
    onClear,
}: {
    canCreate: boolean;
    hasFilters: boolean;
    search: string;
    onClear: () => void;
}) {
    return (
        <tr>
            <td colSpan={7} className="px-5 py-14 text-center">
                <div className="mx-auto max-w-sm">
                    <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                        <Building2 className="size-6" />
                    </div>
                    <h2 className="mt-4 text-sm font-semibold text-slate-900">
                        {hasFilters ? 'No companies found' : 'No companies yet'}
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-slate-500">
                        {hasFilters
                            ? `We couldn't find any companies matching "${search || 'your filters'}".`
                            : 'Create your first company to start managing your Grocery POS business.'}
                    </p>
                    {hasFilters ? (
                        <Button
                            variant="outline"
                            size="sm"
                            className="mt-4"
                            onClick={onClear}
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
                                <Link href={create()}>
                                    <Plus className="size-4" />
                                    Add company
                                </Link>
                            </Button>
                        )
                    )}
                </div>
            </td>
        </tr>
    );
}

function Pagination({ companies }: { companies: Paginated<Company> }) {
    if (companies.last_page <= 1) return null;

    const pages = Array.from(
        { length: companies.last_page },
        (_, index) => index + 1,
    ).filter(
        (page) =>
            page === 1 ||
            page === companies.last_page ||
            Math.abs(page - companies.current_page) <= 1,
    );

    return (
        <div className="flex items-center gap-1">
            <PaginationButton
                href={companies.links[0]?.url}
                label="Previous page"
                disabled={companies.current_page === 1}
            >
                <ChevronLeft className="size-4" />
            </PaginationButton>
            {pages.map((page, index) => (
                <span key={page} className="contents">
                    {index > 0 && pages[index - 1] !== page - 1 && (
                        <span className="px-1 text-slate-400">...</span>
                    )}
                    <PaginationButton
                        href={companies.links[page]?.url}
                        label={`Page ${page}`}
                        active={page === companies.current_page}
                    >
                        {page}
                    </PaginationButton>
                </span>
            ))}
            <PaginationButton
                href={companies.links.at(-1)?.url ?? null}
                label="Next page"
                disabled={companies.current_page === companies.last_page}
            >
                <ChevronRight className="size-4" />
            </PaginationButton>
        </div>
    );
}

function PaginationButton({
    href,
    children,
    label,
    active,
    disabled,
}: {
    href: string | null | undefined;
    children: React.ReactNode;
    label: string;
    active?: boolean;
    disabled?: boolean;
}) {
    return (
        <Button
            variant={active ? 'default' : 'outline'}
            size="icon"
            className="size-8"
            disabled={disabled}
            asChild={!disabled}
        >
            {disabled ? (
                <span aria-label={label}>{children}</span>
            ) : (
                <Link href={href ?? '#'} preserveScroll aria-label={label}>
                    {children}
                </Link>
            )}
        </Button>
    );
}

function formatDate(value: string) {
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(new Date(value));
}

Index.layout = {
    breadcrumbs: [
        { title: 'Companies', href: '/admin/company' },
    ] satisfies BreadcrumbItem[],
};
