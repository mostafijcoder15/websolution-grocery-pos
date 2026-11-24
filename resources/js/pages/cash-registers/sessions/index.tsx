import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, DoorOpen, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import type {
    CashRegisterBranchOption,
    CashRegisterSession,
    CashRegisterSessionPage,
    SessionFilters,
} from '@/types/cash-register';
import type { BreadcrumbItem } from '@/types/navigation';

type RegisterOption = { id: number; name: string };

export default function Index({
    sessions,
    filters,
    branchOptions,
    registerOptions,
    canOpen,
}: {
    sessions: CashRegisterSessionPage;
    filters: SessionFilters;
    branchOptions: CashRegisterBranchOption[];
    registerOptions: RegisterOption[];
    canOpen: boolean;
}) {
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/cash-registers/sessions',
            { ...filters, ...patch, page: undefined },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const pageHref = (page: number) => {
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries(filters)) {
            if (value) {
                params[key] = String(value);
            }
        }
        return `/cash-registers/sessions?${new URLSearchParams({ ...params, page: String(page) }).toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales · Cash Registers
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Register Sessions
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Drawer timelines with closing reconciliation.
                    </p>
                </div>
                {canOpen && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/cash-registers/sessions/create">
                            <DoorOpen className="size-4" /> Open Session
                        </Link>
                    </Button>
                )}
            </header>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Select
                        value={filters.status ?? ''}
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        options={[
                            ['', 'All statuses'],
                            ['open', 'Open'],
                            ['closed', 'Closed'],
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
                        value={filters.register ?? ''}
                        onChange={(value) =>
                            apply({ register: value || undefined })
                        }
                        options={[
                            ['', 'All registers'],
                            ...registerOptions.map(
                                (register) =>
                                    [
                                        String(register.id),
                                        register.name,
                                    ] as string[],
                            ),
                        ]}
                    />
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Session</ListHeadCell>
                        <ListHeadCell>Register</ListHeadCell>
                        <ListHeadCell>Opened By</ListHeadCell>
                        <ListHeadCell>Expected</ListHeadCell>
                        <ListHeadCell>Difference</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {sessions.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No sessions found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Open a session or adjust your filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            sessions.data.map(
                                (session: CashRegisterSession) => (
                                    <ListRow key={session.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/cash-registers/sessions/${session.id}`}
                                                className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                #{session.id}
                                            </Link>
                                            <span className="block text-xs text-slate-400">
                                                {String(session.opened_at ?? '')
                                                    .slice(0, 16)
                                                    .replace('T', ' ')}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {session.register?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {session.openedBy?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {session.expected_cash !== null
                                                    ? Number(
                                                          session.expected_cash,
                                                      ).toLocaleString(
                                                          'en-US',
                                                          {
                                                              minimumFractionDigits: 2,
                                                              maximumFractionDigits: 2,
                                                          },
                                                      )
                                                    : '—'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {session.difference !== null ? (
                                                <span
                                                    className={`font-mono font-semibold ${Number(session.difference) < 0 ? 'text-red-600' : Number(session.difference) > 0 ? 'text-emerald-600' : 'text-slate-600'}`}
                                                >
                                                    {Number(
                                                        session.difference,
                                                    ).toLocaleString('en-US', {
                                                        minimumFractionDigits: 2,
                                                        maximumFractionDigits: 2,
                                                    })}
                                                </span>
                                            ) : (
                                                '—'
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={
                                                    session.status === 'open'
                                                        ? 'bg-amber-500'
                                                        : 'bg-slate-400'
                                                }
                                                textClassName={
                                                    session.status === 'open'
                                                        ? 'text-amber-700'
                                                        : 'text-slate-500'
                                                }
                                            >
                                                {String(session.status)}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                asChild
                                            >
                                                <Link
                                                    href={`/cash-registers/sessions/${session.id}`}
                                                >
                                                    <Eye className="size-4" />{' '}
                                                    View
                                                </Link>
                                            </Button>
                                        </ListCell>
                                    </ListRow>
                                ),
                            )
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {sessions.from ?? 0}–{sessions.to ?? 0} of{' '}
                        {sessions.total} sessions
                    </span>
                    <span className="flex gap-1">
                        <Page
                            href={
                                sessions.current_page > 1
                                    ? pageHref(sessions.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                sessions.current_page < sessions.last_page
                                    ? pageHref(sessions.current_page + 1)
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
        { title: 'Sales', href: '/cash-registers' },
        { title: 'Cash Registers', href: '/cash-registers' },
        { title: 'Sessions', href: '/cash-registers/sessions' },
    ] satisfies BreadcrumbItem[],
};
