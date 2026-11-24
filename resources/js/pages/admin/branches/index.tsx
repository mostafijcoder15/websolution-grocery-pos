import { Link, router } from '@inertiajs/react';
import {
    Building2,
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Search,
    Star,
    Store,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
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
import type { Branch, BranchManager, BranchPage } from '@/types/branch';
import type { BreadcrumbItem } from '@/types/navigation';
export default function Index({
    branches,
    filters,
    managers,
    canCreate,
    canDelete,
}: {
    branches: BranchPage;
    filters: {
        search: string;
        status: string | null;
        main: string | null;
        manager_id: number | null;
    };
    managers: BranchManager[];
    canCreate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<Branch | null>(null);
    const [busy, setBusy] = useState(false);

    const confirmDelete = () => {
        if (!deleting) {
            return;
        }

        setBusy(true);
        router.delete(`/admin/branches/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.branch as string | undefined) ??
                        (Object.values(errors)[0] as string | undefined) ??
                        'Branch could not be deleted.',
                ),
            onFinish: () => setBusy(false),
        });
    };
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? ''))
                router.get(
                    '/admin/branches',
                    {
                        search: search || undefined,
                        status: filters.status || undefined,
                        main: filters.main || undefined,
                        manager_id: filters.manager_id || undefined,
                    },
                    {
                        preserveState: true,
                        preserveScroll: true,
                        replace: true,
                    },
                );
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search, filters]);
    const filter = (key: string, value: string) =>
        router.get(
            '/admin/branches',
            {
                search: search || undefined,
                status: filters.status || undefined,
                main: filters.main || undefined,
                manager_id: filters.manager_id || undefined,
                [key]: value || undefined,
            },
            { preserveState: true, replace: true },
        );
    const hasFilters = Boolean(
        search || filters.status || filters.main || filters.manager_id,
    );
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Branches
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage locations, managers and branch operating status.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/admin/branches/create">
                            <Plus className="size-4" />
                            Add branch
                        </Link>
                    </Button>
                )}
            </header>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search branch, code, phone or manager..."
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
                <select
                    aria-label="Filter status"
                    value={filters.status ?? ''}
                    onChange={(event) => filter('status', event.target.value)}
                    className="h-9 rounded-md border border-slate-200 px-3 text-sm"
                >
                    <option value="">All status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                </select>
                <select
                    aria-label="Filter main branch"
                    value={filters.main ?? ''}
                    onChange={(event) => filter('main', event.target.value)}
                    className="h-9 rounded-md border border-slate-200 px-3 text-sm"
                >
                    <option value="">All branches</option>
                    <option value="main">Main only</option>
                    <option value="regular">Regular only</option>
                </select>
                <select
                    aria-label="Filter manager"
                    value={filters.manager_id ? String(filters.manager_id) : ''}
                    onChange={(event) =>
                        filter('manager_id', event.target.value)
                    }
                    className="h-9 rounded-md border border-slate-200 px-3 text-sm"
                >
                    <option value="">All managers</option>
                    {managers.map((manager) => (
                        <option key={manager.id} value={manager.id}>
                            {manager.name}
                        </option>
                    ))}
                </select>
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get(
                                '/admin/branches',
                                {},
                                { replace: true },
                            );
                        }}
                    >
                        Clear
                    </Button>
                )}
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Code</ListHeadCell>
                        <ListHeadCell>Manager</ListHeadCell>
                        <ListHeadCell>Phone</ListHeadCell>
                        <ListHeadCell>Main</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {branches.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <Store className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No branches found'
                                            : 'No branches yet'}
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing one or more filters.'
                                            : 'Create your first branch to begin managing locations.'}
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            branches.data.map((branch) => (
                                <BranchRow
                                    key={branch.id}
                                    branch={branch}
                                    canDelete={canDelete}
                                    onDelete={setDeleting}
                                />
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span>
                        Showing {branches.from ?? 0}–{branches.to ?? 0} of{' '}
                        {branches.total} branches
                    </span>
                    <div className="flex gap-1">
                        <Page
                            href={branches.links[0]?.url}
                            disabled={branches.current_page === 1}
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={branches.links.at(-1)?.url}
                            disabled={
                                branches.current_page === branches.last_page
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>
            <Dialog
                open={deleting !== null}
                onOpenChange={(open) => !open && !busy && setDeleting(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete branch?</DialogTitle>
                                <DialogDescription>
                                    “{deleting?.name}” ({deleting?.code}) will
                                    be permanently deleted. Only super-admins
                                    can do this, and only for empty branches —
                                    main branches and branches with sales,
                                    stock, users or audit history cannot be
                                    deleted.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setDeleting(null)}
                        >
                            Keep branch
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmDelete}
                        >
                            {busy ? 'Deleting…' : 'Delete branch'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}
function BranchRow({
    branch,
    canDelete,
    onDelete,
}: {
    branch: Branch;
    canDelete: boolean;
    onDelete: (branch: Branch) => void;
}) {
    return (
        <ListRow className="group">
            <ListCell primary>
                <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Building2 className="size-4" />
                    </div>
                    <div>
                        <Link
                            href={`/admin/branches/${branch.id}`}
                            className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                        >
                            {branch.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                            {branch.company?.name}
                        </p>
                    </div>
                </div>
            </ListCell>
            <ListCell>
                <code className="text-xs font-semibold text-slate-600">
                    {branch.code}
                </code>
            </ListCell>
            <ListCell>
                {branch.manager?.name ?? (
                    <span className="text-slate-400">Unassigned</span>
                )}
            </ListCell>
            <ListCell>
                {branch.phone ?? (
                    <span className="text-slate-400">Not provided</span>
                )}
            </ListCell>
            <ListCell>
                {branch.is_main ? (
                    <Badge variant="outline">
                        <Star className="size-3" />
                        Main
                    </Badge>
                ) : (
                    <span className="text-slate-400">-</span>
                )}
            </ListCell>
            <ListCell>
                <StatusDot
                    dotClassName={
                        branch.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }
                    textClassName={
                        branch.is_active ? 'text-emerald-700' : 'text-slate-500'
                    }
                >
                    {branch.is_active ? 'Active' : 'Inactive'}
                </StatusDot>
            </ListCell>
            <ListCell className="text-right">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${branch.name}`}
                        >
                            <MoreHorizontal className="size-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Branch actions</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link href={`/admin/branches/${branch.id}`}>
                                <ExternalLink className="size-4" />
                                View branch
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <Link href={`/admin/branches/${branch.id}/edit`}>
                                <Edit3 className="size-4" />
                                Edit branch
                            </Link>
                        </DropdownMenuItem>
                        {canDelete && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => onDelete(branch)}
                                >
                                    <Trash2 className="size-4" />
                                    Delete branch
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
        { title: 'Branches', href: '/admin/branches' },
    ] satisfies BreadcrumbItem[],
};
