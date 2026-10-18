import { Link, router } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    BadgeCheck,
    Banknote,
    Building2,
    Clock3,
    KeyRound,
    Mail,
    MoreHorizontal,
    Pencil,
    Power,
    Receipt,
    RotateCcw,
    Shield,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Store,
    Trash2,
    Undo2,
    UserRound,
    X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ResetPasswordDialog } from '@/components/reset-password-dialog';
import { UserAvatar, UserStatusBadge } from '@/components/user-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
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
import { cn } from '@/lib/utils';
import type {
    ManagedUser,
    UserActivity,
    UserEmployee,
    UserShowPermissions,
    UserSummary,
} from '@/types/user';
import type { BreadcrumbItem } from '@/types/navigation';

const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
] as const;

function formatDateTime(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    const hours24 = date.getHours();
    const suffix = hours24 >= 12 ? 'PM' : 'AM';
    const hours = hours24 % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${hours}:${minutes} ${suffix}`;
}

function formatDate(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

const ACTION_LABELS: Record<string, string> = {
    'user.created': 'User account created',
    'user.updated': 'User information updated',
    'user.activated': 'Account activated',
    'user.deactivated': 'Account deactivated',
    'user.password_reset': 'Password reset',
    'user.deleted': 'User deleted',
    'user.restored': 'User restored',
};

export default function Show({
    user,
    employee,
    activity,
    twoFactorEnabled,
    summary,
    permissions,
    passwordHint,
}: {
    user: ManagedUser;
    employee: UserEmployee | null;
    activity: UserActivity[];
    twoFactorEnabled: boolean;
    summary: UserSummary;
    permissions: UserShowPermissions;
    passwordHint: string;
}) {
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [confirmBusy, setConfirmBusy] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [restoreOpen, setRestoreOpen] = useState(false);
    const [restoreBusy, setRestoreBusy] = useState(false);
    const [resetOpen, setResetOpen] = useState(false);

    const isDeleted = user.deleted_at !== null;
    const assignedRoles = user.roles ?? [];
    const primaryRole = assignedRoles[0];
    const lastLogin = formatDateTime(user.last_login_at);

    const submitToggleStatus = (): void => {
        setConfirmBusy(true);
        router.post(
            `/admin/users/${user.id}/toggle-status`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setConfirmOpen(false),
                onError: () => toast.error('Could not update user status.'),
                onFinish: () => setConfirmBusy(false),
            },
        );
    };

    const submitDelete = (): void => {
        setDeleteBusy(true);
        router.delete(`/admin/users/${user.id}`, {
            onSuccess: () => setDeleteOpen(false),
            onError: () => toast.error('Could not delete user.'),
            onFinish: () => setDeleteBusy(false),
        });
    };

    const submitRestore = (): void => {
        setRestoreBusy(true);
        router.post(
            `/admin/users/${user.id}/restore`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setRestoreOpen(false),
                onError: () => toast.error('Could not restore user.'),
                onFinish: () => setRestoreBusy(false),
            },
        );
    };

    const groupedPermissions = assignedRoles
        .flatMap((assigned) => assigned.permissions ?? [])
        .reduce<Record<string, string[]>>((groups, permission) => {
            const group = permission.group ?? 'General';
            if (!(groups[group] ?? []).includes(permission.name)) {
                groups[group] = [...(groups[group] ?? []), permission.name];
            }
            return groups;
        }, {});

    const detachRole = (roleId: number, roleName: string): void => {
        router.delete(`/admin/roles/${roleId}/users/${user.id}`, {
            preserveScroll: true,
            onError: () => toast.error(`Could not remove ${roleName}.`),
        });
    };

    const hasMoreActions =
        !isDeleted &&
        (permissions.canToggleStatus ||
            permissions.canResetPassword ||
            permissions.canDelete);

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <Button
                        variant="ghost"
                        size="sm"
                        asChild
                        className="-ml-2 h-8 px-2 text-slate-500 hover:text-slate-800"
                    >
                        <Link href="/admin/users">
                            <ArrowLeft className="size-4" />
                            Users
                        </Link>
                    </Button>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        User Details
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        View account information and access details.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {permissions.canUpdate && !isDeleted && (
                        <Button
                            asChild
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            <Link href={`/admin/users/${user.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit User
                            </Link>
                        </Button>
                    )}
                    {permissions.canRestore && isDeleted && (
                        <Button
                            onClick={() => setRestoreOpen(true)}
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            <RotateCcw className="size-4" />
                            Restore User
                        </Button>
                    )}
                    {(hasMoreActions ||
                        (isDeleted && permissions.canRestore)) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    aria-label="More actions"
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel>
                                    More Actions
                                </DropdownMenuLabel>
                                {isDeleted ? (
                                    <DropdownMenuItem
                                        onSelect={(event) => {
                                            event.preventDefault();
                                            setRestoreOpen(true);
                                        }}
                                    >
                                        <RotateCcw className="size-4" />
                                        Restore user
                                    </DropdownMenuItem>
                                ) : (
                                    <>
                                        {permissions.canToggleStatus &&
                                            !permissions.isSelf && (
                                                <DropdownMenuItem
                                                    onSelect={(event) => {
                                                        event.preventDefault();
                                                        setConfirmOpen(true);
                                                    }}
                                                >
                                                    <Power className="size-4" />
                                                    {user.is_active
                                                        ? 'Deactivate'
                                                        : 'Activate'}
                                                </DropdownMenuItem>
                                            )}
                                        {permissions.canResetPassword && (
                                            <DropdownMenuItem
                                                onSelect={(event) => {
                                                    event.preventDefault();
                                                    setResetOpen(true);
                                                }}
                                            >
                                                <KeyRound className="size-4" />
                                                Reset password
                                            </DropdownMenuItem>
                                        )}
                                        {permissions.canDelete &&
                                            !permissions.isSelf && (
                                                <>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem
                                                        variant="destructive"
                                                        onSelect={(event) => {
                                                            event.preventDefault();
                                                            setDeleteOpen(true);
                                                        }}
                                                    >
                                                        <Trash2 className="size-4" />
                                                        Delete user
                                                    </DropdownMenuItem>
                                                </>
                                            )}
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            {isDeleted && (
                <div
                    role="alert"
                    className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3"
                >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700">
                        <Trash2 className="size-4" />
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-red-800">
                            Deleted
                        </p>
                        <p className="mt-0.5 text-sm text-red-700">
                            Deleted at: {formatDateTime(user.deleted_at) ?? '—'}
                            . Historical sales and transactions remain
                            preserved.
                        </p>
                    </div>
                </div>
            )}

            <section
                aria-label="User profile summary"
                className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
            >
                <UserAvatar name={user.name} avatar={user.avatar} size="lg" />
                <div className="min-w-0 flex-1">
                    <h2 className="truncate text-xl font-bold tracking-tight text-slate-900">
                        {user.name}
                    </h2>
                    <a
                        href={`mailto:${user.email}`}
                        className="mt-0.5 block truncate text-sm font-medium text-[#1e3a5f] hover:underline"
                    >
                        {user.email}
                    </a>
                    <p className="mt-0.5 text-sm text-slate-500">
                        {user.phone ?? 'Not provided'}
                    </p>
                </div>
                <div className="flex shrink-0 flex-col gap-1.5 sm:items-end">
                    <span className="flex items-center gap-2">
                        <UserStatusBadge isActive={user.is_active} />
                        {isDeleted && (
                            <Badge variant="destructive">Deleted</Badge>
                        )}
                        {permissions.isSelf && (
                            <Badge variant="secondary">You</Badge>
                        )}
                    </span>
                    <p className="text-xs text-slate-500">
                        Last login:{' '}
                        <span className="font-semibold text-slate-700">
                            {lastLogin ?? 'Never logged in'}
                        </span>
                    </p>
                </div>
            </section>

            <section
                aria-label="Access summary"
                className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 shadow-sm lg:grid-cols-4"
            >
                <SummaryCell
                    icon={<Building2 className="size-4" />}
                    label="Company"
                    value={user.company?.name ?? 'Platform'}
                />
                <SummaryCell
                    icon={<Store className="size-4" />}
                    label="Branch"
                    value={user.branch?.name ?? 'No branch'}
                />
                <SummaryCell
                    icon={<Shield className="size-4" />}
                    label="Roles"
                    value={
                        assignedRoles.length === 0
                            ? 'No roles'
                            : assignedRoles.length === 1
                              ? (primaryRole?.name ?? 'No roles')
                              : `${primaryRole?.name ?? ''} +${assignedRoles.length - 1} more`
                    }
                />
                <SummaryCell
                    icon={<UserRound className="size-4" />}
                    label="Account"
                    value={user.is_active ? 'Active' : 'Inactive'}
                    valueClassName={
                        user.is_active ? 'text-emerald-700' : 'text-slate-500'
                    }
                />
            </section>

            <div className="grid items-start gap-5 xl:grid-cols-2">
                <Card className="shadow-sm">
                    <CardHeader>
                        <CardTitle>Personal Information</CardTitle>
                        <CardDescription>
                            Profile details for this account.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl>
                            <DetailRow label="Name" value={user.name} />
                            <DetailRow
                                label="Email"
                                value={user.email}
                                href={`mailto:${user.email}`}
                            />
                            <DetailRow label="Phone" value={user.phone} />
                            <DetailRow
                                label="Avatar"
                                value={
                                    user.avatar
                                        ? 'Profile image available'
                                        : 'Not available'
                                }
                            />
                            <DetailRow
                                label="Email Verification"
                                value={
                                    user.email_verified_at
                                        ? 'Verified'
                                        : 'Not verified'
                                }
                                valueClassName={
                                    user.email_verified_at
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            />
                            {employee && (
                                <>
                                    <DetailRow
                                        label="Employee Code"
                                        value={employee.employee_code}
                                        mono
                                    />
                                    <DetailRow
                                        label="Designation"
                                        value={employee.designation}
                                    />
                                    <DetailRow
                                        label="Department"
                                        value={employee.department}
                                    />
                                </>
                            )}
                        </dl>
                    </CardContent>
                </Card>

                <Card className="shadow-sm">
                    <CardHeader>
                        <CardTitle>Organization &amp; Access</CardTitle>
                        <CardDescription>
                            Tenant scope and assigned access.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl>
                            <DetailRow
                                label="Company"
                                value={
                                    user.company?.name ??
                                    'Platform (no company)'
                                }
                            />
                            <DetailRow
                                label="Branch"
                                value={user.branch?.name}
                            />
                            <div className="border-b border-slate-100 py-2.5 last:border-0 last:pb-0">
                                <div className="flex items-start justify-between gap-4">
                                    <dt className="shrink-0 text-sm text-slate-500">
                                        Current Roles
                                    </dt>
                                    <dd className="min-w-0">
                                        {assignedRoles.length === 0 ? (
                                            <span className="text-sm text-slate-400">
                                                No roles assigned
                                            </span>
                                        ) : (
                                            <span className="flex flex-wrap justify-end gap-1.5">
                                                {assignedRoles.map(
                                                    (assigned) => (
                                                        <span
                                                            key={assigned.id}
                                                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pr-1 pl-2.5 text-xs font-semibold text-slate-700"
                                                        >
                                                            <Link
                                                                href={`/admin/roles/${assigned.id}`}
                                                                className="hover:text-[#1e3a5f] hover:underline"
                                                            >
                                                                {assigned.name}
                                                            </Link>
                                                            {permissions.canManageRoles &&
                                                                !isDeleted && (
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Remove ${assigned.name} from user`}
                                                                        title={`Remove ${assigned.name}`}
                                                                        onClick={() =>
                                                                            detachRole(
                                                                                assigned.id,
                                                                                assigned.name,
                                                                            )
                                                                        }
                                                                        className="flex size-4 items-center justify-center rounded-full text-slate-400 hover:bg-red-100 hover:text-red-700"
                                                                    >
                                                                        <X className="size-3" />
                                                                    </button>
                                                                )}
                                                        </span>
                                                    ),
                                                )}
                                            </span>
                                        )}
                                    </dd>
                                </div>
                                {permissions.canManageRoles && !isDeleted && (
                                    <p className="mt-1 text-right text-xs leading-5 text-slate-400">
                                        Assign additional roles from the{' '}
                                        <Link
                                            href="/admin/roles"
                                            className="font-medium text-[#1e3a5f] hover:underline"
                                        >
                                            Roles module
                                        </Link>
                                        .
                                    </p>
                                )}
                            </div>
                            <div className="border-b border-slate-100 py-2.5 last:border-0 last:pb-0">
                                <div className="flex items-start justify-between gap-4">
                                    <dt className="text-sm text-slate-500">
                                        Access Status
                                    </dt>
                                    <dd>
                                        <UserStatusBadge
                                            isActive={user.is_active}
                                        />
                                    </dd>
                                </div>
                                <p className="mt-1 text-right text-xs leading-5 text-slate-400">
                                    {user.is_active
                                        ? 'This user can access the system according to their assigned permissions.'
                                        : 'This user cannot access the system.'}
                                </p>
                            </div>
                        </dl>
                        {Object.keys(groupedPermissions).length > 0 && (
                            <div className="mt-3 border-t border-slate-100 pt-3">
                                <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                                    Permissions
                                </p>
                                <div className="mt-2 grid gap-3">
                                    {Object.entries(groupedPermissions).map(
                                        ([group, names]) => (
                                            <div key={group}>
                                                <p className="text-xs font-semibold text-slate-600">
                                                    {group}
                                                </p>
                                                <div className="mt-1 flex flex-wrap gap-1.5">
                                                    {names.map((name) => (
                                                        <Badge
                                                            key={name}
                                                            variant="outline"
                                                            className="font-normal"
                                                        >
                                                            <BadgeCheck className="size-3" />
                                                            {name}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </div>
                                        ),
                                    )}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Card className="shadow-sm">
                <CardHeader>
                    <CardTitle>Account &amp; Security</CardTitle>
                    <CardDescription>
                        Safe, non-sensitive account information.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <SecurityItem
                        icon={<Clock3 className="size-4" />}
                        label="Last Login"
                        value={lastLogin ?? 'Never logged in'}
                    />
                    <SecurityItem
                        icon={<Mail className="size-4" />}
                        label="Email Verification"
                        value={
                            user.email_verified_at ? 'Verified' : 'Not verified'
                        }
                    />
                    <SecurityItem
                        icon={<ShieldCheck className="size-4" />}
                        label="Two-Factor Authentication"
                        value={twoFactorEnabled ? 'Enabled' : 'Not enabled'}
                    />
                    <SecurityItem
                        icon={<Activity className="size-4" />}
                        label="Account Created"
                        value={formatDate(user.created_at) ?? '—'}
                    />
                    <SecurityItem
                        icon={<Activity className="size-4" />}
                        label="Account Updated"
                        value={formatDate(user.updated_at) ?? '—'}
                    />
                    <SecurityItem
                        icon={<UserRound className="size-4" />}
                        label="Account Status"
                        value={user.is_active ? 'Active' : 'Inactive'}
                    />
                </CardContent>
            </Card>

            <Card className="shadow-sm">
                <CardHeader>
                    <CardTitle>User Activity Summary</CardTitle>
                    <CardDescription>
                        Operational footprint across grocery POS records.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    <StatCell
                        icon={<ShoppingCart className="size-4" />}
                        label="Sales Handled"
                        value={summary.sales}
                    />
                    <StatCell
                        icon={<Banknote className="size-4" />}
                        label="Payments Recorded"
                        value={summary.payments}
                    />
                    <StatCell
                        icon={<Undo2 className="size-4" />}
                        label="Sales Returns"
                        value={summary.sales_returns}
                    />
                    <StatCell
                        icon={<ShoppingBag className="size-4" />}
                        label="Purchases Created"
                        value={summary.purchases}
                    />
                    <StatCell
                        icon={<Receipt className="size-4" />}
                        label="Expenses Created"
                        value={summary.expenses}
                    />
                </CardContent>
            </Card>

            <Card className="shadow-sm">
                <CardHeader>
                    <CardTitle>Recent Activity</CardTitle>
                    <CardDescription>
                        Latest account events from the audit log.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {activity.length > 0 ? (
                        <ol>
                            {activity.map((entry, index) => (
                                <li
                                    key={entry.id}
                                    className="relative flex gap-3 pb-5 last:pb-0"
                                >
                                    <span
                                        aria-hidden="true"
                                        className="flex flex-col items-center"
                                    >
                                        <span className="mt-1 size-2.5 shrink-0 rounded-full bg-[#1e3a5f]" />
                                        {index < activity.length - 1 && (
                                            <span className="w-px flex-1 bg-slate-200" />
                                        )}
                                    </span>
                                    <div className="min-w-0 pb-1">
                                        <p className="text-sm font-medium text-slate-800">
                                            {ACTION_LABELS[entry.action] ??
                                                entry.action}
                                        </p>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            {formatDateTime(entry.created_at) ??
                                                '—'}{' '}
                                            · by {entry.user?.name ?? 'System'}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    ) : (
                        <EmptyState
                            icon={Clock3}
                            title="No activity recorded yet"
                            description="Account events will appear here once changes are made."
                        />
                    )}
                </CardContent>
            </Card>

            <Card className="shadow-sm">
                <CardHeader>
                    <CardTitle>Created By</CardTitle>
                    <CardDescription>
                        Origin of this user account.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {user.createdBy ? (
                        <div className="flex items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#1e3a5f]/10 text-xs font-bold text-[#1e3a5f]">
                                {user.createdBy.name
                                    .trim()
                                    .split(/\s+/)
                                    .map((part) => part[0] ?? '')
                                    .slice(0, 2)
                                    .join('')
                                    .toUpperCase()}
                            </span>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-800">
                                    {user.createdBy.name}
                                </p>
                                {user.createdBy.email && (
                                    <a
                                        href={`mailto:${user.createdBy.email}`}
                                        className="block truncate text-sm text-[#1e3a5f] hover:underline"
                                    >
                                        {user.createdBy.email}
                                    </a>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                                <UserRound className="size-4" />
                            </span>
                            <div>
                                <p className="text-sm font-semibold text-slate-800">
                                    System
                                </p>
                                <p className="text-xs text-slate-500">
                                    No creator recorded for this account.
                                </p>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {user.is_active
                                ? 'Deactivate this user?'
                                : 'Activate this user?'}
                        </DialogTitle>
                        <DialogDescription>
                            <span className="font-semibold text-slate-800">
                                {user.name}
                            </span>{' '}
                            {user.is_active
                                ? 'will no longer be able to sign in to the Grocery POS. Historical transactions are preserved.'
                                : 'will regain access with their existing credentials.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setConfirmOpen(false)}
                            disabled={confirmBusy}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant={user.is_active ? 'destructive' : 'default'}
                            onClick={submitToggleStatus}
                            disabled={confirmBusy}
                            className={cn(
                                !user.is_active &&
                                    'bg-[#1e3a5f] text-white hover:bg-[#17304f]',
                            )}
                        >
                            {confirmBusy
                                ? user.is_active
                                    ? 'Deactivating...'
                                    : 'Updating...'
                                : user.is_active
                                  ? 'Deactivate User'
                                  : 'Activate User'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Delete this user?</DialogTitle>
                        <DialogDescription>
                            <span className="font-semibold text-slate-800">
                                {user.name}
                            </span>{' '}
                            will be soft-deleted. Historical sales, payments and
                            stock records stay linked and intact. The account
                            can be restored later.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleteOpen(false)}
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

            <Dialog open={restoreOpen} onOpenChange={setRestoreOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Restore this user?</DialogTitle>
                        <DialogDescription>
                            <span className="font-semibold text-slate-800">
                                {user.name}
                            </span>{' '}
                            will be restored with their previous role, company
                            and branch assignment.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setRestoreOpen(false)}
                            disabled={restoreBusy}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={submitRestore}
                            disabled={restoreBusy}
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            {restoreBusy ? 'Restoring...' : 'Restore User'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ResetPasswordDialog
                user={user}
                passwordHint={passwordHint}
                open={resetOpen}
                onOpenChange={setResetOpen}
            />
        </main>
    );
}

function SummaryCell({
    icon,
    label,
    value,
    valueClassName,
}: {
    icon: ReactNode;
    label: string;
    value: string;
    valueClassName?: string;
}) {
    return (
        <div className="flex items-center gap-3 bg-white px-4 py-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block text-[11px] font-semibold tracking-[0.08em] text-slate-400 uppercase">
                    {label}
                </span>
                <span
                    className={cn(
                        'block truncate text-sm font-semibold text-slate-900',
                        valueClassName,
                    )}
                >
                    {value}
                </span>
            </span>
        </div>
    );
}

function DetailRow({
    label,
    value,
    href,
    mono,
    valueClassName,
}: {
    label: string;
    value?: string | null;
    href?: string;
    mono?: boolean;
    valueClassName?: string;
}) {
    return (
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2.5 first:pt-0 last:border-0 last:pb-0">
            <dt className="shrink-0 text-sm text-slate-500">{label}</dt>
            <dd
                className={cn(
                    'min-w-0 text-right text-sm font-medium break-words text-slate-800',
                    mono && 'font-mono text-[13px] text-slate-600',
                    valueClassName,
                )}
            >
                {value ? (
                    href ? (
                        <a
                            href={href}
                            className="break-all text-[#1e3a5f] hover:underline"
                        >
                            {value}
                        </a>
                    ) : (
                        value
                    )
                ) : (
                    <span className="font-normal text-slate-400">
                        Not provided
                    </span>
                )}
            </dd>
        </div>
    );
}

function SecurityItem({
    icon,
    label,
    value,
}: {
    icon: ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block text-xs font-semibold tracking-wide text-slate-400 uppercase">
                    {label}
                </span>
                <span className="mt-0.5 block truncate text-sm font-medium text-slate-800">
                    {value}
                </span>
            </span>
        </div>
    );
}

function StatCell({
    icon,
    label,
    value,
}: {
    icon: ReactNode;
    label: string;
    value: number;
}) {
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3">
            <span className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
                <span className="text-[#1e3a5f]">{icon}</span>
                {label}
            </span>
            <span className="mt-1 block text-xl font-bold text-slate-900 tabular-nums">
                {value.toLocaleString()}
            </span>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Users', href: '/admin/users' },
        { title: 'User Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
