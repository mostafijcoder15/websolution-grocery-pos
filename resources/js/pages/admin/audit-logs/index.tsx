import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Eye, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/date-picker';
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
} from '@/components/ui/list-card';
import type {
    AuditLogBranchOption,
    AuditLogFilters,
    AuditLogPage,
    AuditLogUserOption,
} from '@/types/audit-log';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Index({
    logs,
    filters,
    entityTypes,
    branchOptions,
    userOptions,
}: {
    logs: AuditLogPage;
    filters: AuditLogFilters;
    entityTypes: string[];
    branchOptions: AuditLogBranchOption[];
    userOptions: AuditLogUserOption[];
}) {
    const [search, setSearch] = useState(filters.search ?? '');

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/admin/audit-logs',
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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const pageHref = (page: number) => {
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries({ ...filters, search })) {
            if (value) {
                params[key] = String(value);
            }
        }
        return `/admin/audit-logs?${new URLSearchParams({ ...params, page: String(page) }).toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Audit Logs
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Append-only trail of financial and master-data changes.
                    </p>
                </div>
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search action or entity..."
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    <Select
                        value={filters.entity_type ?? ''}
                        onChange={(value) =>
                            apply({ entity_type: value || undefined })
                        }
                        options={[
                            ['', 'All entities'],
                            ...entityTypes.map(
                                (type) => [type, type] as string[],
                            ),
                        ]}
                    />
                    <Select
                        value={filters.branch ?? ''}
                        onChange={(value) =>
                            apply({ branch: value || undefined })
                        }
                        options={[
                            ['', 'All branches'],
                            ...branchOptions.map(
                                (branch) =>
                                    [
                                        String(branch.id),
                                        branch.name,
                                    ] as string[],
                            ),
                        ]}
                    />
                    <Select
                        value={filters.user ?? ''}
                        onChange={(value) =>
                            apply({ user: value || undefined })
                        }
                        options={[
                            ['', 'All users'],
                            ...userOptions.map(
                                (user) =>
                                    [String(user.id), user.name] as string[],
                            ),
                        ]}
                    />
                    <DatePicker
                        id="filter-from"
                        value={filters.from ?? ''}
                        max={filters.to ?? undefined}
                        onChange={(value) =>
                            apply({ from: value || undefined })
                        }
                        placeholder="From date"
                    />
                    <DatePicker
                        id="filter-to"
                        value={filters.to ?? ''}
                        min={filters.from ?? undefined}
                        onChange={(value) => apply({ to: value || undefined })}
                        placeholder="To date"
                    />
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Time</ListHeadCell>
                        <ListHeadCell>Action</ListHeadCell>
                        <ListHeadCell>Entity</ListHeadCell>
                        <ListHeadCell>User</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {logs.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No audit entries found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Adjust your filters or date range.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            logs.data.map((log) => (
                                <ListRow key={log.id}>
                                    <ListCell>
                                        {String(log.created_at)
                                            .slice(0, 16)
                                            .replace('T', ' ')}
                                    </ListCell>
                                    <ListCell primary>
                                        <Link
                                            href={`/admin/audit-logs/${log.id}`}
                                            className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {log.action}
                                        </Link>
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono text-xs">
                                            {log.entity_type}
                                            {log.entity_id !== null &&
                                                ` #${log.entity_id}`}
                                        </span>
                                    </ListCell>
                                    <ListCell>{log.user?.name ?? '—'}</ListCell>
                                    <ListCell>
                                        {log.branch?.name ?? '—'}
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            asChild
                                        >
                                            <Link
                                                href={`/admin/audit-logs/${log.id}`}
                                            >
                                                <Eye className="size-4" /> View
                                            </Link>
                                        </Button>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {logs.from ?? 0}–{logs.to ?? 0} of {logs.total}{' '}
                        entries
                    </span>
                    <span className="flex gap-1">
                        <Page
                            href={
                                logs.current_page > 1
                                    ? pageHref(logs.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                logs.current_page < logs.last_page
                                    ? pageHref(logs.current_page + 1)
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

function Select({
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
        { title: 'Management', href: '/admin/company' },
        { title: 'Audit Logs', href: '/admin/audit-logs' },
    ] satisfies BreadcrumbItem[],
};
