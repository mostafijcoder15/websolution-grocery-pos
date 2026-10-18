import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ChevronRight,
    Folder,
    FolderOpen,
    Hash,
    Layers,
    ListTree,
    MoreHorizontal,
    Pencil,
    Percent,
    Plus,
    Power,
    Settings2,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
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
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import {
    ListBody,
    ListCard,
    ListCardHeader,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
    StatusDot,
} from '@/components/ui/list-card';
import { cn } from '@/lib/utils';
import type { Category } from '@/types/category';
import type { BreadcrumbItem } from '@/types/navigation';

function formatDateTime(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

export default function Show({
    category,
    ancestors,
    children,
    canUpdate,
    canDelete,
    canStatus,
}: {
    category: Category;
    ancestors: { id: number; name: string; slug?: string | null }[];
    children: Category[];
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [showStatusDialog, setShowStatusDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/categories/${category.id}/status`,
            { is_active: !category.is_active },
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusy(false);
                    setShowStatusDialog(false);
                },
            },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/categories/${category.id}`, {
            onSuccess: () => {
                setShowDeleteDialog(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.category as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This category could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    {category.image_url ? (
                        <img
                            src={category.image_url}
                            alt=""
                            className="size-11 shrink-0 rounded-xl border border-slate-200 object-cover"
                        />
                    ) : (
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                            <Folder className="size-5" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Products · Categories
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {category.name}
                            </h1>
                            <StatusDot
                                dotClassName={
                                    category.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    category.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {category.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                            {category.slug && (
                                <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                                    {category.slug}
                                </code>
                            )}
                            <span>
                                Parent:{' '}
                                {category.parent ? (
                                    <Link
                                        href={`/categories/${category.parent.id}`}
                                        className="font-medium text-[#1e3a5f] hover:underline"
                                    >
                                        {category.parent.name}
                                    </Link>
                                ) : (
                                    <span className="text-slate-400">
                                        Root category
                                    </span>
                                )}
                            </span>
                        </div>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/categories">
                            <ArrowLeft className="size-4" />
                            Back to Categories
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            asChild
                        >
                            <Link href={`/categories/${category.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Category
                            </Link>
                        </Button>
                    )}
                    {(canUpdate || canStatus || canDelete) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${category.name}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canStatus && (
                                    <DropdownMenuItem
                                        onClick={() =>
                                            setShowStatusDialog(true)
                                        }
                                    >
                                        <Power className="size-4" />
                                        {category.is_active
                                            ? 'Deactivate'
                                            : 'Activate'}
                                    </DropdownMenuItem>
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
                                        Delete category
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <nav
                aria-label="Category hierarchy"
                className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-xs"
            >
                <ListTree className="size-4 shrink-0 text-slate-400" />
                {ancestors.map((ancestor) => (
                    <span
                        key={ancestor.id}
                        className="flex items-center gap-1.5"
                    >
                        <Link
                            href={`/categories/${ancestor.id}`}
                            className="font-medium text-[#1e3a5f] hover:underline"
                        >
                            {ancestor.name}
                        </Link>
                        <ChevronRight className="size-3.5 text-slate-300" />
                    </span>
                ))}
                <span className="font-semibold text-slate-900">
                    {category.name}
                </span>
                <span className="ml-1 text-xs text-slate-400">
                    Level {category.level ?? 0}
                </span>
            </nav>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <FolderOpen className="size-4 text-[#1e3a5f]" />
                                Basic Information
                            </CardTitle>
                            <CardDescription>
                                Identity, hierarchy position and display
                                configuration.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Category Name"
                                value={category.name}
                            />
                            <InfoItem label="Slug" value={category.slug} mono />
                            <InfoItem
                                label="Parent Category"
                                value={
                                    category.parent
                                        ? category.parent.name
                                        : 'Root category'
                                }
                                href={
                                    category.parent
                                        ? `/categories/${category.parent.id}`
                                        : undefined
                                }
                            />
                            <InfoItem
                                label="Level"
                                value={String(category.level ?? 0)}
                            />
                            <InfoItem
                                label="Sort Order"
                                value={String(category.sort_order ?? 0)}
                            />
                            <InfoItem label="Icon" value={category.icon} mono />
                            <InfoItem
                                label="Status"
                                value={
                                    category.is_active ? 'Active' : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Company"
                                value={category.company?.name}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Settings2 className="size-4 text-[#1e3a5f]" />
                                Inventory Rules
                            </CardTitle>
                            <CardDescription>
                                Consumed by the Product, Purchase and Inventory
                                modules during stock workflows.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3 sm:grid-cols-3">
                            <RuleCard
                                icon={<Percent className="size-4" />}
                                label="Tax Profile"
                                value={category.tax_profile ?? 'Not set'}
                                active={Boolean(category.tax_profile)}
                            />
                            <RuleCard
                                icon={<Hash className="size-4" />}
                                label="Expiry Entry"
                                value={
                                    category.require_expiry_entry
                                        ? 'Required'
                                        : 'Not required'
                                }
                                active={category.require_expiry_entry}
                            />
                            <RuleCard
                                icon={<Layers className="size-4" />}
                                label="Batch Entry"
                                value={
                                    category.require_batch_entry
                                        ? 'Required'
                                        : 'Not required'
                                }
                                active={category.require_batch_entry}
                            />
                        </CardContent>
                    </Card>

                    <ListCard>
                        <ListCardHeader
                            icon={FolderOpen}
                            eyebrow="Hierarchy"
                            title="Child Categories"
                            description="Direct subcategories of this category."
                            count={children.length}
                            actions={
                                canUpdate && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8"
                                        asChild
                                    >
                                        <Link href="/categories/create">
                                            <Plus className="size-4" />
                                            Add child
                                        </Link>
                                    </Button>
                                )
                            }
                        />
                        {children.length === 0 ? (
                            <div className="p-4 sm:p-5">
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                    <EmptyState
                                        icon={FolderOpen}
                                        title="No child categories"
                                        description="This category has no subcategories yet."
                                    />
                                </div>
                            </div>
                        ) : (
                            <ListTable>
                                <ListHead>
                                    <ListHeadCell>Category</ListHeadCell>
                                    <ListHeadCell>Slug</ListHeadCell>
                                    <ListHeadCell>Products</ListHeadCell>
                                    <ListHeadCell>Status</ListHeadCell>
                                    <ListHeadCell className="text-right">
                                        Actions
                                    </ListHeadCell>
                                </ListHead>
                                <ListBody>
                                    {children.map((child) => (
                                        <ListRow key={child.id}>
                                            <ListCell primary>
                                                <Link
                                                    href={`/categories/${child.id}`}
                                                    className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                                >
                                                    {child.name}
                                                </Link>
                                            </ListCell>
                                            <ListCell>
                                                <code className="text-xs text-slate-500">
                                                    {child.slug ?? '—'}
                                                </code>
                                            </ListCell>
                                            <ListCell>
                                                {child.products_count ?? 0}
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={
                                                        child.is_active
                                                            ? 'bg-emerald-500'
                                                            : 'bg-slate-400'
                                                    }
                                                    textClassName={
                                                        child.is_active
                                                            ? 'text-emerald-700'
                                                            : 'text-slate-500'
                                                    }
                                                >
                                                    {child.is_active
                                                        ? 'Active'
                                                        : 'Inactive'}
                                                </StatusDot>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/categories/${child.id}`}
                                                    >
                                                        View
                                                    </Link>
                                                </Button>
                                                {canUpdate && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        asChild
                                                    >
                                                        <Link
                                                            href={`/categories/${child.id}/edit`}
                                                        >
                                                            Edit
                                                        </Link>
                                                    </Button>
                                                )}
                                            </ListCell>
                                        </ListRow>
                                    ))}
                                </ListBody>
                            </ListTable>
                        )}
                        <ListFooter>
                            <span>
                                {children.length} direct child
                                {children.length === 1 ? '' : 'ren'}
                            </span>
                        </ListFooter>
                    </ListCard>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Operational Status</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Status"
                                value={
                                    category.is_active ? 'Active' : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(category.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(category.updated_at)}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>
                                    {category.is_active
                                        ? 'Deactivate Category?'
                                        : 'Activate Category?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {category.is_active
                                        ? 'Inactive categories are hidden from new product assignments. Existing product relationships are preserved.'
                                        : 'Activate this category for new product assignments?'}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setShowStatusDialog(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={busy}
                            onClick={toggleStatus}
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            {busy
                                ? 'Please wait...'
                                : category.is_active
                                  ? 'Deactivate'
                                  : 'Activate'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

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
                                <DialogTitle>Delete Category?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {category.name}”? This action cannot be
                                    undone.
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
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={confirmDelete}
                        >
                            {busy ? 'Deleting...' : 'Delete'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function RuleCard({
    icon,
    label,
    value,
    active,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
    active: boolean;
}) {
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
                {icon}
                {label}
            </p>
            <p
                className={cn(
                    'mt-1 text-sm font-semibold',
                    active ? 'text-slate-900' : 'text-slate-500',
                )}
            >
                {value}
            </p>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Categories', href: '/categories' },
        { title: 'Category Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
