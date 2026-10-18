import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    MoreHorizontal,
    Pencil,
    Power,
    Trash2,
    Users,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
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
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type { CustomerGroup } from '@/types/customer-group';

export default function Show({
    group,
    canUpdate,
    canDelete,
    canStatus,
}: {
    group: CustomerGroup;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/customers/groups/${group.id}/status`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Status updated.'),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Status could not be updated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/customers/groups/${group.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.group as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This group could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Users className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Customers · Customer Groups
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {group.name}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    group.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    group.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-600'
                                }
                            >
                                {group.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                            {group.is_default && (
                                <span className="rounded-full bg-[#1e3a5f]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1e3a5f]">
                                    Default
                                </span>
                            )}
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {group.customers_count ?? 0} customers ·{' '}
                            {Number(
                                group.discount_percent ?? 0,
                            ).toLocaleString('en-US', {
                                maximumFractionDigits: 2,
                            })}
                            % discount
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/customers/groups">
                            <ArrowLeft className="size-4" />
                            Back to Groups
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            asChild
                        >
                            <Link href={`/customers/groups/${group.id}/edit`}>
                                <Pencil className="size-4" /> Edit
                            </Link>
                        </Button>
                    )}
                    {(canStatus || canDelete) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${group.name}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canStatus && (
                                    <DropdownMenuItem
                                        onClick={toggleStatus}
                                        disabled={busy}
                                    >
                                        <Power className="size-4" />
                                        {group.is_active
                                            ? 'Deactivate'
                                            : 'Activate'}
                                    </DropdownMenuItem>
                                )}
                                {canStatus && canDelete && (
                                    <DropdownMenuSeparator />
                                )}
                                {canDelete && (
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setDeleteError(null);
                                            setShowDeleteDialog(true);
                                        }}
                                        className="text-red-600 focus:text-red-600"
                                    >
                                        <Trash2 className="size-4" />
                                        Delete group
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Users className="size-4 text-[#1e3a5f]" />
                        Group Details
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-5 sm:grid-cols-2">
                    <InfoItem label="Group Name" value={group.name} />
                    <InfoItem
                        label="Discount %"
                        value={`${Number(group.discount_percent ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`}
                    />
                    <InfoItem
                        label="Default Group"
                        value={group.is_default ? 'Yes' : 'No'}
                    />
                    <InfoItem
                        label="Status"
                        value={group.is_active ? 'Active' : 'Inactive'}
                    />
                    <InfoItem
                        label="Assigned Customers"
                        value={String(group.customers_count ?? 0)}
                    />
                    <InfoItem
                        label="Company"
                        value={group.company?.name}
                    />
                </CardContent>
            </Card>

            <Dialog
                open={showDeleteDialog}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setShowDeleteDialog(false);
                        setDeleteError(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Group?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {group.name}”? Groups with customers or the
                                    default group cannot be deleted.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    {deleteError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {deleteError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                                setShowDeleteDialog(false);
                                setDeleteError(null);
                            }}
                        >
                            Keep
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmDelete}
                        >
                            {busy ? 'Deleting...' : 'Delete Group'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers/groups' },
        { title: 'Customer Groups', href: '/customers/groups' },
        { title: 'Group Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
