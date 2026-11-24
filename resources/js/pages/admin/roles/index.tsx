import { Link, router } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    Copy,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Search,
    ShieldCheck,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
    RoleAvatar,
    RoleStatusBadge,
    RoleTypeBadge,
} from '@/components/role-form';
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
    ManagedRole,
    ManagedRolePage,
    RoleCompany,
    RoleFilters,
} from '@/types/role';
import type { BreadcrumbItem } from '@/types/navigation';

type SortKey = RoleFilters['sort'];

export default function Index({
    roles,
    filters,
    companies,
    canCreate,
}: {
    roles: ManagedRolePage;
    filters: RoleFilters;
    companies: RoleCompany[];
    canCreate: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [navigating, setNavigating] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<ManagedRole | null>(null);
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [duplicateBusy, setDuplicateBusy] = useState<number | null>(null);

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
            company_id: filters.company_id || undefined,
            type: filters.type || undefined,
            status: filters.status || undefined,
            sort: filters.sort,
            dir: filters.dir,
            per_page: filters.per_page !== 10 ? filters.per_page : undefined,
        }),
        [search, filters],
    );

    const visit = (overrides: Record<string, unknown>): void => {
        router.get(
            '/admin/roles',
            { ...baseParams, ...overrides },
            { preserveState: true, preserveScroll: true, replace: true },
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
        search || filters.company_id || filters.type || filters.status,
    );

    const clearAll = (): void => {
        setSearch('');
        router.get('/admin/roles', {}, { replace: true });
    };

    const submitDuplicate = (role: ManagedRole): void => {
        setDuplicateBusy(role.id);
        router.post(
            `/admin/roles/${role.id}/duplicate`,
            {},
            {
                preserveScroll: true,
                onError: () => toast.error('Could not duplicate role.'),
                onFinish: () => setDuplicateBusy(null),
            },
        );
    };

    const submitDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleteBusy(true);
        router.delete(`/admin/roles/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleteTarget(null),
            onError: () => toast.error('Could not delete role.'),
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
                        Roles &amp; Permissions
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Control what users can access in each company.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" asChild>
                        <Link href="/admin/roles/permissions">
                            <ShieldCheck className="size-4" />
                            View Permissions
                        </Link>
                    </Button>
                    {canCreate && (
                        <Button
                            asChild
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href="/admin/roles/create">
                                <Plus className="size-4" />
                                Create Role
                            </Link>
                        </Button>
                    )}
                </div>
            </header>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search role name or code..."
                        aria-label="Search roles"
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
                                    company_id: event.target.value || undefined,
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
                    <select
                        aria-label="Filter role type"
                        value={filters.type ?? ''}
                        onChange={(event) =>
                            visit({
                                type: event.target.value || undefined,
                                page: undefined,
                            })
                        }
                        className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                        <option value="">All types</option>
                        <option value="system">System roles</option>
                        <option value="company">Company roles</option>
                    </select>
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
                        aria-label="Roles per page"
                        value={String(filters.per_page)}
                        onChange={(event) =>
                            visit({
                                per_page: event.target.value,
                                page: undefined,
                            })
                        }
                        className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                    >
                        {[10, 25, 50, 100].map((size) => (
                            <option key={size} value={size}>
                                {size} / page
                            </option>
                        ))}
                    </select>
                    {hasFilters && (
                        <Button variant="ghost" size="sm" onClick={clearAll}>
                            Clear
                        </Button>
                    )}
                </div>
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <SortHeadCell
                            label="Role"
                            active={filters.sort === 'name'}
                            dir={filters.dir}
                            onSort={() => toggleSort('name')}
                        />
                        <ListHeadCell>Company</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <SortHeadCell
                            label="Users"
                            active={filters.sort === 'users'}
                            dir={filters.dir}
                            onSort={() => toggleSort('users')}
                        />
                        <SortHeadCell
                            label="Permissions"
                            active={filters.sort === 'permissions'}
                            dir={filters.dir}
                            onSort={() => toggleSort('permissions')}
                        />
                        <ListHeadCell>Status</ListHeadCell>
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
                        {roles.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-5 py-14 text-center"
                                >
                                    <EmptyState
                                        icon={Users}
                                        title={
                                            hasFilters
                                                ? 'No matching roles'
                                                : 'No roles found'
                                        }
                                        description={
                                            hasFilters
                                                ? 'Try adjusting your search or clearing the filters.'
                                                : 'Create a role to control what users can access in your company.'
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
                                                    className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                                                >
                                                    <Link href="/admin/roles/create">
                                                        <Plus className="size-4" />
                                                        Create Role
                                                    </Link>
                                                </Button>
                                            ) : undefined
                                        }
                                    />
                                </td>
                            </tr>
                        ) : (
                            roles.data.map((role) => (
                                <ListRow
                                    key={role.id}
                                    className={cn(navigating && 'opacity-60')}
                                >
                                    <ListCell primary>
                                        <div className="flex items-center gap-3">
                                            <RoleAvatar />
                                            <div className="min-w-0">
                                                <Link
                                                    href={`/admin/roles/${role.id}`}
                                                    className="block max-w-44 truncate font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                                >
                                                    {role.name}
                                                </Link>
                                                <p className="max-w-44 truncate font-mono text-xs font-normal text-slate-500">
                                                    {role.slug}
                                                </p>
                                            </div>
                                        </div>
                                    </ListCell>
                                    <ListCell>
                                        {role.company?.name ?? (
                                            <span className="text-slate-400">
                                                —
                                            </span>
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        <RoleTypeBadge
                                            isSystem={role.is_system}
                                        />
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-semibold text-slate-700 tabular-nums">
                                            {role.users_count ?? 0}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-semibold text-slate-700 tabular-nums">
                                            {role.permissions_count ?? 0}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <RoleStatusBadge
                                            isActive={role.is_active}
                                        />
                                    </ListCell>
                                    <ListCell>
                                        {formatDate(role.created_at)}
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={`Actions for ${role.name}`}
                                                >
                                                    <MoreHorizontal className="size-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>
                                                    Role actions
                                                </DropdownMenuLabel>
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={`/admin/roles/${role.id}`}
                                                    >
                                                        <ExternalLink className="size-4" />
                                                        View role
                                                    </Link>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={`/admin/roles/${role.id}/edit`}
                                                    >
                                                        <Edit3 className="size-4" />
                                                        Edit role
                                                    </Link>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem
                                                    onSelect={(event) => {
                                                        event.preventDefault();
                                                        submitDuplicate(role);
                                                    }}
                                                    disabled={
                                                        duplicateBusy !== null
                                                    }
                                                >
                                                    <Copy className="size-4" />
                                                    {duplicateBusy === role.id
                                                        ? 'Duplicating...'
                                                        : 'Duplicate role'}
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    variant="destructive"
                                                    disabled={role.is_system}
                                                    onSelect={(event) => {
                                                        event.preventDefault();
                                                        if (role.is_system) {
                                                            toast.error(
                                                                'System roles cannot be deleted.',
                                                            );
                                                            return;
                                                        }
                                                        setDeleteTarget(role);
                                                    }}
                                                >
                                                    <Trash2 className="size-4" />
                                                    Delete role
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {roles.from ?? 0}–{roles.to ?? 0} of{' '}
                        {roles.total} roles
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={roles.links[0]?.url}
                            disabled={roles.current_page === 1}
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="flex h-8 items-center px-2 text-xs font-semibold">
                            {roles.current_page} / {roles.last_page || 1}
                        </span>
                        <Page
                            href={roles.links.at(-1)?.url}
                            disabled={
                                roles.current_page === roles.last_page ||
                                roles.last_page === 0
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>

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
                        <DialogTitle>Delete Role?</DialogTitle>
                        <DialogDescription>
                            {deleteTarget &&
                            (deleteTarget.users_count ?? 0) > 0 ? (
                                <>
                                    <span className="font-semibold text-slate-800">
                                        {deleteTarget.name}
                                    </span>{' '}
                                    has {deleteTarget.users_count} assigned user
                                    {(deleteTarget.users_count ?? 0) === 1
                                        ? ''
                                        : 's'}
                                    . Cannot delete this role because users are
                                    currently assigned to it. Remove the
                                    assignments first.
                                </>
                            ) : (
                                <>
                                    This action will permanently remove{' '}
                                    <span className="font-semibold text-slate-800">
                                        {deleteTarget?.name}
                                    </span>{' '}
                                    and its permission assignments. This cannot
                                    be undone.
                                </>
                            )}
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
                            disabled={
                                deleteBusy ||
                                (deleteTarget?.users_count ?? 0) > 0
                            }
                        >
                            {deleteBusy ? 'Deleting...' : 'Delete Role'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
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

function formatDate(value: string): string {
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
        { title: 'Roles & Permissions', href: '/admin/roles' },
    ] satisfies BreadcrumbItem[],
};
