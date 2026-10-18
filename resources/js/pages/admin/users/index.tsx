import { Link, router } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    KeyRound,
    MoreHorizontal,
    Plus,
    Power,
    Search,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ResetPasswordDialog } from '@/components/reset-password-dialog';
import { UserAvatar, UserStatusBadge } from '@/components/user-avatar';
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
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/date-picker';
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
import { cn } from '@/lib/utils';
import type {
    ManagedUser,
    ManagedUserPage,
    UserBranch,
    UserCompany,
    UserFilters,
    UserRole,
} from '@/types/user';
import type { BreadcrumbItem } from '@/types/navigation';

type SortKey = UserFilters['sort'];

const SORTABLE: { key: SortKey; label: string; className?: string }[] = [
    { key: 'name', label: 'User' },
    { key: 'email', label: 'Email' },
    { key: 'status', label: 'Status' },
    { key: 'last_login', label: 'Last Login' },
    { key: 'created', label: 'Created' },
];

function formatDateTime(value: string | null): string {
    if (!value) {
        return '—';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return '—';
    }
    return date.toLocaleDateString(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function formatRelative(value: string | null): string {
    if (!value) {
        return 'Never';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return 'Never';
    }
    const diffMs = Date.now() - date.getTime();
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 1) {
        return 'Just now';
    }
    if (minutes < 60) {
        return `${minutes}m ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        return `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    if (days < 30) {
        return `${days}d ago`;
    }
    return formatDateTime(value);
}

export default function Index({
    users,
    filters,
    roles,
    companies,
    branches,
    canCreate,
    canManage,
    viewerId,
    passwordHint,
}: {
    users: ManagedUserPage;
    filters: UserFilters;
    roles: UserRole[];
    companies: UserCompany[];
    branches: UserBranch[];
    canCreate: boolean;
    canManage: boolean;
    viewerId: number;
    passwordHint: string;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [navigating, setNavigating] = useState(false);
    const [confirmTarget, setConfirmTarget] = useState<ManagedUser | null>(
        null,
    );
    const [confirmBusy, setConfirmBusy] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);

    useEffect(() => {
        const stopStart = router.on('start', () => setNavigating(true));
        const stopFinish = router.on('finish', () => setNavigating(false));
        return () => {
            stopStart();
            stopFinish();
        };
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) {
                visit({ search: search || undefined, page: undefined });
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const baseParams = useMemo(
        () => ({
            search: search || undefined,
            status: filters.status || undefined,
            role_id: filters.role_id || undefined,
            company_id: filters.company_id || undefined,
            branch_id: filters.branch_id || undefined,
            date: filters.date || undefined,
            from:
                filters.date === 'custom'
                    ? filters.from || undefined
                    : undefined,
            to: filters.date === 'custom' ? filters.to || undefined : undefined,
            sort: filters.sort,
            dir: filters.dir,
            per_page: filters.per_page !== 20 ? filters.per_page : undefined,
        }),
        [search, filters],
    );

    const visit = (overrides: Record<string, unknown>): void => {
        router.get(
            '/admin/users',
            { ...baseParams, ...overrides },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );
    };

    const toggleSort = (key: SortKey): void => {
        if (filters.sort === key) {
            visit({
                dir: filters.dir === 'asc' ? 'desc' : 'asc',
                page: undefined,
            });
        } else {
            visit({
                sort: key,
                dir: key === 'name' ? 'asc' : 'desc',
                page: undefined,
            });
        }
    };

    const hasFilters = Boolean(
        search ||
        filters.status ||
        filters.role_id ||
        filters.company_id ||
        filters.branch_id ||
        filters.date,
    );

    const clearAll = (): void => {
        setSearch('');
        router.get('/admin/users', {}, { replace: true });
    };

    const submitToggleStatus = (): void => {
        if (!confirmTarget) {
            return;
        }
        setConfirmBusy(true);
        router.post(
            `/admin/users/${confirmTarget.id}/toggle-status`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setConfirmTarget(null),
                onError: () => toast.error('Could not update user status.'),
                onFinish: () => setConfirmBusy(false),
            },
        );
    };

    const submitDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleteBusy(true);
        router.delete(`/admin/users/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleteTarget(null),
            onError: () => toast.error('Could not delete user.'),
            onFinish: () => setDeleteBusy(false),
        });
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Users
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage system users, staff accounts and access.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                    >
                        <Link href="/admin/users/create">
                            <Plus className="size-4" />
                            Add User
                        </Link>
                    </Button>
                )}
            </header>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row">
                    <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search users..."
                            aria-label="Search users"
                            className="h-9 pr-9 pl-9"
                        />
                        <span className="absolute top-2 right-3 flex items-center gap-1">
                            {navigating && (
                                <span
                                    aria-label="Loading"
                                    className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#1e3a5f]"
                                />
                            )}
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    aria-label="Clear search"
                                    className="text-slate-400 hover:text-slate-600"
                                >
                                    <X className="size-4" />
                                </button>
                            )}
                        </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
                        <select
                            aria-label="Filter status"
                            value={filters.status ?? ''}
                            onChange={(event) =>
                                visit({
                                    status: event.target.value || undefined,
                                    page: undefined,
                                })
                            }
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        >
                            <option value="">All status</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>
                        <select
                            aria-label="Filter role"
                            value={
                                filters.role_id ? String(filters.role_id) : ''
                            }
                            onChange={(event) =>
                                visit({
                                    role_id: event.target.value || undefined,
                                    page: undefined,
                                })
                            }
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        >
                            <option value="">All roles</option>
                            {roles.map((role) => (
                                <option key={role.id} value={role.id}>
                                    {role.name}
                                </option>
                            ))}
                        </select>
                        {companies.length > 0 && (
                            <select
                                aria-label="Filter company"
                                value={
                                    filters.company_id
                                        ? String(filters.company_id)
                                        : ''
                                }
                                onChange={(event) =>
                                    visit({
                                        company_id:
                                            event.target.value || undefined,
                                        branch_id: undefined,
                                        role_id: undefined,
                                        page: undefined,
                                    })
                                }
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="">All companies</option>
                                {companies.map((company) => (
                                    <option key={company.id} value={company.id}>
                                        {company.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        {(branches.length > 0 || filters.branch_id) && (
                            <select
                                aria-label="Filter branch"
                                value={
                                    filters.branch_id
                                        ? String(filters.branch_id)
                                        : ''
                                }
                                onChange={(event) =>
                                    visit({
                                        branch_id:
                                            event.target.value || undefined,
                                        page: undefined,
                                    })
                                }
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="">All branches</option>
                                {branches.map((branch) => (
                                    <option key={branch.id} value={branch.id}>
                                        {branch.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        <select
                            aria-label="Filter by creation date"
                            value={filters.date ?? ''}
                            onChange={(event) =>
                                visit({
                                    date: event.target.value || undefined,
                                    from: undefined,
                                    to: undefined,
                                    page: undefined,
                                })
                            }
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        >
                            <option value="">All dates</option>
                            <option value="today">Today</option>
                            <option value="week">This week</option>
                            <option value="month">This month</option>
                            <option value="custom">Custom range</option>
                        </select>
                        <select
                            aria-label="Users per page"
                            value={String(filters.per_page)}
                            onChange={(event) =>
                                visit({
                                    per_page: event.target.value,
                                    page: undefined,
                                })
                            }
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        >
                            {[10, 20, 50, 100].map((size) => (
                                <option key={size} value={size}>
                                    {size} / page
                                </option>
                            ))}
                        </select>
                        {hasFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={clearAll}
                            >
                                Clear
                            </Button>
                        )}
                    </div>
                </div>
                {filters.date === 'custom' && (
                    <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
                        <CalendarDays className="size-4 text-slate-400" />
                        <label className="flex items-center gap-2 text-sm text-slate-600">
                            From
                            <DatePicker
                                id="users-from"
                                value={
                                    filters.from
                                        ? filters.from.slice(0, 10)
                                        : ''
                                }
                                max={
                                    filters.to
                                        ? filters.to.slice(0, 10)
                                        : undefined
                                }
                                onChange={(value) =>
                                    visit({
                                        from: value === '' ? undefined : value,
                                        page: undefined,
                                    })
                                }
                            />
                        </label>
                        <label className="flex items-center gap-2 text-sm text-slate-600">
                            To
                            <DatePicker
                                id="users-to"
                                value={
                                    filters.to ? filters.to.slice(0, 10) : ''
                                }
                                min={
                                    filters.from
                                        ? filters.from.slice(0, 10)
                                        : undefined
                                }
                                onChange={(value) =>
                                    visit({
                                        to: value === '' ? undefined : value,
                                        page: undefined,
                                    })
                                }
                            />
                        </label>
                    </div>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        {SORTABLE.slice(0, 2).map((column) => (
                            <SortHeadCell
                                key={column.key}
                                label={column.label}
                                active={filters.sort === column.key}
                                dir={filters.dir}
                                onSort={() => toggleSort(column.key)}
                            />
                        ))}
                        <ListHeadCell>Phone</ListHeadCell>
                        <ListHeadCell>Role</ListHeadCell>
                        <ListHeadCell>Company</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <SortHeadCell
                            label="Status"
                            active={filters.sort === 'status'}
                            dir={filters.dir}
                            onSort={() => toggleSort('status')}
                        />
                        <SortHeadCell
                            label="Last Login"
                            active={filters.sort === 'last_login'}
                            dir={filters.dir}
                            onSort={() => toggleSort('last_login')}
                        />
                        <SortHeadCell
                            label="Created"
                            active={filters.sort === 'created'}
                            dir={filters.dir}
                            onSort={() => toggleSort('created')}
                        />
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {users.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={10}
                                    className="px-5 py-14 text-center"
                                >
                                    <EmptyState
                                        icon={Users}
                                        title={
                                            hasFilters
                                                ? 'No matching users'
                                                : 'No users found'
                                        }
                                        description={
                                            hasFilters
                                                ? 'Try adjusting your search or clearing the filters.'
                                                : 'Create a user account to give staff access to the Grocery POS.'
                                        }
                                        action={
                                            hasFilters ? (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={clearAll}
                                                >
                                                    Clear Filters
                                                </Button>
                                            ) : canCreate ? (
                                                <Button
                                                    asChild
                                                    size="sm"
                                                    className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                                                >
                                                    <Link href="/admin/users/create">
                                                        <Plus className="size-4" />
                                                        Add User
                                                    </Link>
                                                </Button>
                                            ) : undefined
                                        }
                                    />
                                </td>
                            </tr>
                        ) : (
                            users.data.map((managedUser) => (
                                <UserRow
                                    key={managedUser.id}
                                    managedUser={managedUser}
                                    isSelf={managedUser.id === viewerId}
                                    canManage={canManage}
                                    busy={navigating}
                                    onToggleStatus={() =>
                                        setConfirmTarget(managedUser)
                                    }
                                    onResetPassword={() =>
                                        setResetTarget(managedUser)
                                    }
                                    onDelete={() =>
                                        setDeleteTarget(managedUser)
                                    }
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {users.from ?? 0}–{users.to ?? 0} of{' '}
                        {users.total} users
                    </span>
                    <div className="flex gap-1">
                        <Page
                            href={users.links[0]?.url}
                            disabled={users.current_page === 1}
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="flex h-8 items-center px-2 text-xs font-semibold">
                            {users.current_page} / {users.last_page || 1}
                        </span>
                        <Page
                            href={users.links.at(-1)?.url}
                            disabled={
                                users.current_page === users.last_page ||
                                users.last_page === 0
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>

            <Dialog
                open={confirmTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setConfirmTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {confirmTarget?.is_active
                                ? 'Deactivate this account?'
                                : 'Activate this account?'}
                        </DialogTitle>
                        <DialogDescription>
                            {confirmTarget?.is_active ? (
                                <>
                                    <span className="font-semibold text-slate-800">
                                        {confirmTarget?.name}
                                    </span>{' '}
                                    will no longer be able to access the system.
                                    Their other sessions will be signed out.
                                    Historical sales and transactions remain
                                    preserved.
                                </>
                            ) : (
                                <>
                                    <span className="font-semibold text-slate-800">
                                        {confirmTarget?.name}
                                    </span>{' '}
                                    will regain access to the system with their
                                    existing credentials.
                                </>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setConfirmTarget(null)}
                            disabled={confirmBusy}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant={
                                confirmTarget?.is_active
                                    ? 'destructive'
                                    : 'default'
                            }
                            onClick={submitToggleStatus}
                            disabled={confirmBusy}
                            className={cn(
                                !confirmTarget?.is_active &&
                                    'bg-[#1e3a5f] text-white hover:bg-[#17304f]',
                            )}
                        >
                            {confirmBusy
                                ? 'Please wait...'
                                : confirmTarget?.is_active
                                  ? 'Deactivate'
                                  : 'Activate'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setDeleteTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Delete this user?</DialogTitle>
                        <DialogDescription>
                            <span className="font-semibold text-slate-800">
                                {deleteTarget?.name}
                            </span>{' '}
                            ({deleteTarget?.email}) will be removed from active
                            staff. The account is soft-deleted: historical
                            sales, payments and stock records stay linked and
                            intact. Prefer deactivation for temporary leave.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleteTarget(null)}
                            disabled={deleteBusy}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={submitDelete}
                            disabled={deleteBusy}
                        >
                            {deleteBusy ? 'Deleting...' : 'Delete user'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ResetPasswordDialog
                user={canManage ? resetTarget : null}
                passwordHint={passwordHint}
                open={resetTarget !== null && canManage}
                onOpenChange={(open) => {
                    if (!open) {
                        setResetTarget(null);
                    }
                }}
            />
        </main>
    );
}

function SortHeadCell({
    label,
    active,
    dir,
    onSort,
}: {
    label: string;
    active: boolean;
    dir: 'asc' | 'desc';
    onSort: () => void;
}) {
    return (
        <ListHeadCell>
            <button
                type="button"
                onClick={onSort}
                aria-label={`Sort by ${label}`}
                className={cn(
                    'inline-flex items-center gap-1 uppercase transition-colors hover:text-white',
                    active ? 'text-white' : 'text-white/90',
                )}
            >
                {label}
                {active ? (
                    dir === 'asc' ? (
                        <ArrowUp className="size-3" />
                    ) : (
                        <ArrowDown className="size-3" />
                    )
                ) : (
                    <ArrowUpDown className="size-3 opacity-50" />
                )}
            </button>
        </ListHeadCell>
    );
}

function UserRow({
    managedUser,
    isSelf,
    canManage,
    busy,
    onToggleStatus,
    onResetPassword,
    onDelete,
}: {
    managedUser: ManagedUser;
    isSelf: boolean;
    canManage: boolean;
    busy: boolean;
    onToggleStatus: () => void;
    onResetPassword: () => void;
    onDelete: () => void;
}) {
    const role = managedUser.roles?.[0];

    return (
        <ListRow className={cn(busy && 'opacity-60')}>
            <ListCell primary>
                <div className="flex items-center gap-3">
                    <UserAvatar
                        name={managedUser.name}
                        avatar={managedUser.avatar}
                    />
                    <div className="min-w-0">
                        <Link
                            href={`/admin/users/${managedUser.id}`}
                            className="block max-w-44 truncate font-semibold text-slate-900 hover:text-[#1e3a5f]"
                        >
                            {managedUser.name}
                            {isSelf && (
                                <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                                    YOU
                                </span>
                            )}
                        </Link>
                        <p className="max-w-44 truncate text-xs font-normal text-slate-500">
                            {managedUser.email}
                        </p>
                    </div>
                </div>
            </ListCell>
            <ListCell>
                <span className="block max-w-48 truncate">
                    {managedUser.email}
                </span>
            </ListCell>
            <ListCell>
                {managedUser.phone ?? <span className="text-slate-400">—</span>}
            </ListCell>
            <ListCell>
                {role ? (
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 capitalize">
                        {role.name}
                    </span>
                ) : (
                    <span className="text-slate-400">—</span>
                )}
            </ListCell>
            <ListCell>
                {managedUser.company?.name ?? (
                    <span className="text-slate-400">Platform</span>
                )}
            </ListCell>
            <ListCell>
                {managedUser.branch?.name ?? (
                    <span className="text-slate-400">—</span>
                )}
            </ListCell>
            <ListCell>
                <UserStatusBadge isActive={managedUser.is_active} />
            </ListCell>
            <ListCell>{formatRelative(managedUser.last_login_at)}</ListCell>
            <ListCell>{formatDateTime(managedUser.created_at)}</ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${managedUser.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>User actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/admin/users/${managedUser.id}`}>
                                <ExternalLink className="size-4" />
                                View details
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <Link href={`/admin/users/${managedUser.id}/edit`}>
                                <Edit3 className="size-4" />
                                Edit user
                            </Link>
                        </DropdownMenuItem>
                        {canManage && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onSelect={(event) => {
                                        event.preventDefault();
                                        if (isSelf) {
                                            toast.error(
                                                'You cannot change your own account status here.',
                                            );
                                            return;
                                        }
                                        onToggleStatus();
                                    }}
                                    disabled={isSelf}
                                >
                                    <Power className="size-4" />
                                    {managedUser.is_active
                                        ? 'Deactivate'
                                        : 'Activate'}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onSelect={(event) => {
                                        event.preventDefault();
                                        onResetPassword();
                                    }}
                                >
                                    <KeyRound className="size-4" />
                                    Reset password
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={(event) => {
                                        event.preventDefault();
                                        if (isSelf) {
                                            toast.error(
                                                'You cannot delete your own account.',
                                            );
                                            return;
                                        }
                                        onDelete();
                                    }}
                                    disabled={isSelf}
                                >
                                    <Trash2 className="size-4" />
                                    Delete user
                                </DropdownMenuItem>
                            </>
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

Index.layout = {
    breadcrumbs: [
        { title: 'Users', href: '/admin/users' },
    ] satisfies BreadcrumbItem[],
};
