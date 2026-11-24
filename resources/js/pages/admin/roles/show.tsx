import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    BadgeCheck,
    CalendarDays,
    Copy,
    Pencil,
    Shield,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
    SearchableCombobox,
    type ComboboxOption,
} from '@/components/form-controls';
import {
    RoleAvatar,
    RoleStatusBadge,
    RoleTypeBadge,
} from '@/components/role-form';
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
import { EmptyState } from '@/components/ui/empty-state';
import { UserAvatar, UserStatusBadge } from '@/components/user-avatar';
import type {
    ManagedRole,
    PermissionGroup,
    RoleAssignedUser,
    RoleCandidate,
    RoleShowPermissions,
} from '@/types/role';
import type { BreadcrumbItem } from '@/types/navigation';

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

export default function Show({
    role,
    permissionGroups,
    candidates,
    permissions,
}: {
    role: ManagedRole & {
        permissions?: { slug: string }[];
        users?: RoleAssignedUser[];
    };
    permissionGroups: PermissionGroup[];
    candidates: RoleCandidate[];
    permissions: RoleShowPermissions;
}) {
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [duplicateBusy, setDuplicateBusy] = useState(false);
    const [removeTarget, setRemoveTarget] = useState<RoleAssignedUser | null>(
        null,
    );
    const [removeBusy, setRemoveBusy] = useState(false);
    const [candidateId, setCandidateId] = useState('');
    const [assignBusy, setAssignBusy] = useState(false);

    const users = role.users ?? [];
    const assignedSlugs = useMemo(
        () =>
            new Set(
                (role.permissions ?? []).map((permission) => permission.slug),
            ),
        [role.permissions],
    );
    const assignedCount = assignedSlugs.size;
    const groupCount = permissionGroups.filter((group) =>
        group.permissions.some((item) => assignedSlugs.has(item.slug)),
    ).length;

    const candidateOptions: ComboboxOption[] = useMemo(
        () =>
            candidates.map((candidate) => ({
                value: String(candidate.id),
                label: candidate.name,
                sublabel: candidate.email,
            })),
        [candidates],
    );

    const submitDuplicate = (): void => {
        setDuplicateBusy(true);
        router.post(
            `/admin/roles/${role.id}/duplicate`,
            {},
            {
                onError: () => toast.error('Could not duplicate role.'),
                onFinish: () => setDuplicateBusy(false),
            },
        );
    };

    const submitDelete = (): void => {
        setDeleteBusy(true);
        router.delete(`/admin/roles/${role.id}`, {
            onSuccess: () => setDeleteOpen(false),
            onError: () => toast.error('Could not delete role.'),
            onFinish: () => setDeleteBusy(false),
        });
    };

    const submitAssign = (): void => {
        if (candidateId === '') {
            toast.error('Select a user to assign.');
            return;
        }
        setAssignBusy(true);
        router.post(
            `/admin/roles/${role.id}/users`,
            { user_id: Number(candidateId) },
            {
                preserveScroll: true,
                onSuccess: () => setCandidateId(''),
                onError: () => toast.error('Could not assign user.'),
                onFinish: () => setAssignBusy(false),
            },
        );
    };

    const submitRemove = (): void => {
        if (!removeTarget) {
            return;
        }
        setRemoveBusy(true);
        router.delete(`/admin/roles/${role.id}/users/${removeTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => setRemoveTarget(null),
            onError: () => toast.error('Could not remove user.'),
            onFinish: () => setRemoveBusy(false),
        });
    };

    const deleteBlockedReason = role.is_system
        ? 'System roles cannot be deleted.'
        : (role.users_count ?? users.length) > 0
          ? `Cannot delete: ${role.users_count ?? users.length} user(s) assigned.`
          : null;

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                    <RoleAvatar />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="truncate text-2xl font-bold text-slate-900">
                                {role.name}
                            </h1>
                            <RoleTypeBadge isSystem={role.is_system} />
                            <RoleStatusBadge isActive={role.is_active} />
                        </div>
                        <p className="mt-1 truncate font-mono text-sm text-slate-500">
                            {role.slug} · {role.company?.name ?? '—'}
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" asChild>
                        <Link href="/admin/roles">
                            <ArrowLeft className="size-4" />
                            Back
                        </Link>
                    </Button>
                    {permissions.canUpdate && (
                        <Button
                            asChild
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href={`/admin/roles/${role.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit role
                            </Link>
                        </Button>
                    )}
                    {permissions.canUpdate && (
                        <Button
                            variant="outline"
                            onClick={submitDuplicate}
                            disabled={duplicateBusy}
                        >
                            <Copy className="size-4" />
                            {duplicateBusy ? 'Duplicating...' : 'Duplicate'}
                        </Button>
                    )}
                </div>
            </header>

            {role.description && (
                <p className="max-w-3xl text-sm leading-6 text-slate-600">
                    {role.description}
                </p>
            )}

            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                    label="Total Users"
                    value={role.users_count ?? users.length}
                />
                <StatCard
                    label="Active Users"
                    value={role.active_users_count ?? 0}
                />
                <StatCard label="Permissions" value={assignedCount} />
                <StatCard label="Permission Groups" value={groupCount} />
            </section>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.9fr)]">
                <Card className="shadow-sm">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Shield className="size-4 text-[#1e3a5f]" />
                            Permissions by Module
                        </CardTitle>
                        <CardDescription>
                            {assignedCount} of{' '}
                            {permissionGroups.reduce(
                                (count, group) =>
                                    count + group.permissions.length,
                                0,
                            )}{' '}
                            permissions assigned.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {permissionGroups.map((group) => {
                            const assigned = group.permissions.filter((item) =>
                                assignedSlugs.has(item.slug),
                            );
                            if (assigned.length === 0) {
                                return null;
                            }
                            return (
                                <div
                                    key={group.group}
                                    className="overflow-hidden rounded-lg border border-slate-200"
                                >
                                    <div className="flex items-center justify-between gap-2 bg-slate-50/70 px-3 py-2">
                                        <span className="text-sm font-semibold text-slate-800">
                                            {group.label}
                                        </span>
                                        <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums">
                                            {assigned.length} /{' '}
                                            {group.permissions.length}
                                        </span>
                                    </div>
                                    <ul className="divide-y divide-slate-100">
                                        {assigned.map((item) => (
                                            <li
                                                key={item.slug}
                                                className="flex items-start gap-2.5 px-3 py-2"
                                            >
                                                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-sm font-medium text-slate-800">
                                                        {item.name}
                                                    </span>
                                                    <span className="block truncate font-mono text-[11px] text-slate-400">
                                                        {item.slug}
                                                    </span>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            );
                        })}
                        {assignedCount === 0 && (
                            <EmptyState
                                icon={Shield}
                                title="No permissions assigned"
                                description="Edit this role to grant access to business modules."
                                action={
                                    permissions.canUpdate ? (
                                        <Button asChild size="sm">
                                            <Link
                                                href={`/admin/roles/${role.id}/edit`}
                                            >
                                                <Pencil className="size-4" />
                                                Assign permissions
                                            </Link>
                                        </Button>
                                    ) : undefined
                                }
                            />
                        )}
                    </CardContent>
                </Card>

                <div className="grid content-start gap-5">
                    <Card className="shadow-sm">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <CalendarDays className="size-4 text-[#1e3a5f]" />
                                Role Details
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4 text-sm">
                            <Detail label="Role code" value={role.slug} mono />
                            <Detail
                                label="Company"
                                value={role.company?.name}
                            />
                            <Detail
                                label="Status"
                                value={role.is_active ? 'Active' : 'Inactive'}
                            />
                            <Detail
                                label="Created"
                                value={formatDateTime(role.created_at)}
                            />
                            <Detail
                                label="Updated"
                                value={formatDateTime(role.updated_at)}
                            />
                        </CardContent>
                    </Card>

                    <Card className="shadow-sm">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Users className="size-4 text-[#1e3a5f]" />
                                Assigned Users
                            </CardTitle>
                            <CardDescription>
                                {role.users_count ?? users.length} user(s) hold
                                this role.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3">
                            {permissions.canAssignUsers && (
                                <div className="flex gap-2">
                                    <div className="min-w-0 flex-1">
                                        <SearchableCombobox
                                            id="assign-user"
                                            name="assign-user"
                                            value={candidateId}
                                            onChange={setCandidateId}
                                            options={candidateOptions}
                                            placeholder="Select user..."
                                            searchPlaceholder="Search users..."
                                            emptyText="No eligible users."
                                        />
                                    </div>
                                    <Button
                                        onClick={submitAssign}
                                        disabled={
                                            assignBusy || candidateId === ''
                                        }
                                        className="shrink-0 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                                    >
                                        <UserPlus className="size-4" />
                                        Add
                                    </Button>
                                </div>
                            )}
                            {users.length === 0 ? (
                                <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                                    No users are assigned to this role.
                                </p>
                            ) : (
                                <ul className="divide-y divide-slate-100">
                                    {users.map((assigned) => (
                                        <li
                                            key={assigned.id}
                                            className="flex items-center gap-3 py-2.5"
                                        >
                                            <UserAvatar
                                                name={assigned.name}
                                                size="sm"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <Link
                                                    href={`/admin/users/${assigned.id}`}
                                                    className="block truncate text-sm font-semibold text-slate-800 hover:text-[#1e3a5f]"
                                                >
                                                    {assigned.name}
                                                </Link>
                                                <p className="truncate text-xs text-slate-500">
                                                    {assigned.email}
                                                    {assigned.branch?.name &&
                                                        ` · ${assigned.branch.name}`}
                                                    {assigned.pivot
                                                        ?.created_at &&
                                                        ` · since ${formatDateTime(assigned.pivot.created_at)}`}
                                                </p>
                                            </div>
                                            <UserStatusBadge
                                                isActive={assigned.is_active}
                                            />
                                            {permissions.canAssignUsers && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7 shrink-0 text-slate-400 hover:text-red-700"
                                                    aria-label={`Remove ${assigned.name} from role`}
                                                    onClick={() =>
                                                        setRemoveTarget(
                                                            assigned,
                                                        )
                                                    }
                                                >
                                                    <X className="size-4" />
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>

                    {permissions.canDelete && (
                        <Card className="border-red-100 shadow-sm">
                            <CardHeader>
                                <CardTitle className="text-red-800">
                                    Danger Zone
                                </CardTitle>
                                <CardDescription>
                                    Irreversible actions for this role.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                {deleteBlockedReason ? (
                                    <p className="text-sm leading-6 text-slate-500">
                                        {deleteBlockedReason}
                                    </p>
                                ) : (
                                    <Button
                                        variant="destructive"
                                        onClick={() => setDeleteOpen(true)}
                                    >
                                        <Trash2 className="size-4" />
                                        Delete role
                                    </Button>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>

            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Delete Role?</DialogTitle>
                        <DialogDescription>
                            This action will permanently remove{' '}
                            <span className="font-semibold text-slate-800">
                                {role.name}
                            </span>{' '}
                            and its permission assignments. This cannot be
                            undone.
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
                            {deleteBusy ? 'Deleting...' : 'Delete Role'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={removeTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setRemoveTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Remove user from role?</DialogTitle>
                        <DialogDescription>
                            <span className="font-semibold text-slate-800">
                                {removeTarget?.name}
                            </span>{' '}
                            will lose the permissions granted by{' '}
                            <span className="font-semibold text-slate-800">
                                {role.name}
                            </span>
                            . Their other roles are unaffected.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setRemoveTarget(null)}
                            disabled={removeBusy}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={submitRemove}
                            disabled={removeBusy}
                        >
                            {removeBusy ? 'Removing...' : 'Remove user'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function StatCard({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-slate-400 uppercase">
                {label}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {value.toLocaleString()}
            </p>
        </div>
    );
}

function Detail({
    label,
    value,
    mono,
}: {
    label: string;
    value?: string | null;
    mono?: boolean;
}) {
    return (
        <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                {label}
            </p>
            <p
                className={
                    mono
                        ? 'mt-1 font-mono text-[13px] break-words text-slate-600'
                        : 'mt-1 truncate text-sm font-medium text-slate-800'
                }
            >
                {value ?? <span className="text-slate-400">Not provided</span>}
            </p>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Roles & Permissions', href: '/admin/roles' },
        { title: 'Role Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
