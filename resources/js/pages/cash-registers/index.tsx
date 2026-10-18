import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    DoorOpen,
    Edit3,
    ExternalLink,
    Eye,
    MoreHorizontal,
    Plus,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
import type {
    CashRegister,
    CashRegisterBranchOption,
    CashRegisterFilters,
    CashRegisterPage,
    CashRegisterSession,
    CashRegisterSummary,
} from '@/types/cash-register';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Index({
    registers,
    openSessions,
    filters,
    summary,
    branchOptions,
    canCreate,
    canUpdate,
    canDelete,
    canOpen,
}: {
    registers: CashRegisterPage;
    openSessions: CashRegisterSession[];
    filters: CashRegisterFilters;
    summary: CashRegisterSummary;
    branchOptions: CashRegisterBranchOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canOpen: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<CashRegister | null>(null);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/cash-registers',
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
        return `/cash-registers?${new URLSearchParams({ ...params, page: String(page) }).toString()}`;
    };

    const confirmDelete = () => {
        if (!deleting) {
            return;
        }
        router.delete(`/cash-registers/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.register as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Register could not be deleted.',
                ),
        });
    };

    const toggleStatus = (register: CashRegister) => {
        router.patch(
            `/cash-registers/${register.id}/status`,
            { is_active: !register.is_active },
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (errors.register as string) ??
                            'Register status could not be changed.',
                    ),
            },
        );
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Cash Registers
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Tills, drawer sessions and closing reconciliation.
                    </p>
                </div>
                <div className="flex gap-2">
                    {canOpen && (
                        <Button variant="outline" asChild>
                            <Link href="/cash-registers/sessions/create">
                                <DoorOpen className="size-4" /> Open Session
                            </Link>
                        </Button>
                    )}
                    {canCreate && (
                        <Button
                            asChild
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            <Link href="/cash-registers/create">
                                <Plus className="size-4" /> Add Register
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-4">
                <Summary label="Total Registers" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Inactive" value={summary.inactive} />
                <Summary
                    label="Open Sessions"
                    value={summary.open}
                    highlight="amber"
                />
            </section>

            {openSessions.length > 0 && (
                <ListCard className="rounded-xl border-amber-200 shadow-sm">
                    <div className="border-b border-slate-100 px-5 py-3">
                        <h2 className="text-sm font-semibold text-slate-900">
                            Open Sessions ({openSessions.length})
                        </h2>
                    </div>
                    <ListTable>
                        <ListHead>
                            <ListHeadCell>Session</ListHeadCell>
                            <ListHeadCell>Register</ListHeadCell>
                            <ListHeadCell>Opened By</ListHeadCell>
                            <ListHeadCell>Opening Cash</ListHeadCell>
                            <ListHeadCell className="text-right">
                                Actions
                            </ListHeadCell>
                        </ListHead>
                        <ListBody>
                            {openSessions.map((session) => (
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
                                            {Number(
                                                session.opening_cash ?? 0,
                                            ).toLocaleString('en-US', {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                            })}
                                        </span>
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
                                                Manage
                                            </Link>
                                        </Button>
                                    </ListCell>
                                </ListRow>
                            ))}
                        </ListBody>
                    </ListTable>
                </ListCard>
            )}

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search registers..."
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Select
                        value={filters.status ?? ''}
                        onChange={(value) =>
                            apply({ status: value || undefined })
                        }
                        options={[
                            ['', 'All status'],
                            ['active', 'Active'],
                            ['inactive', 'Inactive'],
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
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Register</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Cashier</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {registers.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No registers found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Add a register or adjust your filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            registers.data.map((register) => {
                                const open =
                                    (register.sessions ?? []).length > 0;
                                return (
                                    <ListRow key={register.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/cash-registers/${register.id}`}
                                                className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {register.name}
                                            </Link>
                                            <span className="block font-mono text-xs text-slate-400">
                                                {register.code}
                                                {open && (
                                                    <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 font-sans text-[11px] font-medium text-amber-700">
                                                        Session open
                                                    </span>
                                                )}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            {register.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            {register.assignedUser?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={
                                                    register.is_active
                                                        ? 'bg-emerald-500'
                                                        : 'bg-slate-400'
                                                }
                                                textClassName={
                                                    register.is_active
                                                        ? 'text-emerald-700'
                                                        : 'text-slate-500'
                                                }
                                            >
                                                {register.is_active
                                                    ? 'Active'
                                                    : 'Inactive'}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                    >
                                                        <MoreHorizontal className="size-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>
                                                        Register actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/cash-registers/${register.id}`}
                                                        >
                                                            <ExternalLink className="size-4" />{' '}
                                                            View details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {canUpdate && (
                                                        <>
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={`/cash-registers/${register.id}/edit`}
                                                                >
                                                                    <Edit3 className="size-4" />{' '}
                                                                    Edit
                                                                </Link>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    toggleStatus(
                                                                        register,
                                                                    )
                                                                }
                                                            >
                                                                {register.is_active
                                                                    ? 'Deactivate'
                                                                    : 'Activate'}
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                                    {canDelete && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    setDeleting(
                                                                        register,
                                                                    )
                                                                }
                                                                className="text-red-600"
                                                            >
                                                                <Trash2 className="size-4" />{' '}
                                                                Delete
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {registers.from ?? 0}–{registers.to ?? 0} of{' '}
                        {registers.total} registers
                    </span>
                    <span className="flex gap-1">
                        <Page
                            href={
                                registers.current_page > 1
                                    ? pageHref(registers.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                registers.current_page < registers.last_page
                                    ? pageHref(registers.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>

            <Dialog
                open={deleting !== null}
                onOpenChange={(open) => !open && setDeleting(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Register?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {deleting?.name}”? Registers with recorded
                                    sessions cannot be deleted.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleting(null)}
                        >
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={confirmDelete}>
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function Summary({
    label,
    value,
    highlight,
}: {
    label: string;
    value: number;
    highlight?: 'amber';
}) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span
                className={`block text-lg font-bold ${highlight === 'amber' ? 'text-amber-700' : 'text-slate-900'}`}
            >
                {Number(value).toLocaleString()}
            </span>
        </div>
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
    ] satisfies BreadcrumbItem[],
};
