import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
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
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    ExpenseBranchOption,
    ExpenseCategory,
    ExpenseCategoryFilters,
    ExpenseCategoryPage,
    ExpenseCategorySummary,
} from '@/types/expense';

export default function Index({
    categories,
    filters,
    summary,
    branchOptions,
    canCreate,
    canUpdate,
    canDelete,
}: {
    categories: ExpenseCategoryPage;
    filters: ExpenseCategoryFilters;
    summary: ExpenseCategorySummary;
    branchOptions: ExpenseBranchOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<ExpenseCategory | null>(null);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/expense-categories',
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
        return `/expense-categories?${new URLSearchParams({ ...params, page: String(page) }).toString()}`;
    };

    const confirmDelete = () => {
        if (!deleting) {
            return;
        }
        router.delete(`/expense-categories/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.category as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Category could not be deleted.',
                ),
        });
    };

    const toggleStatus = (category: ExpenseCategory) => {
        router.patch(
            `/expense-categories/${category.id}/status`,
            { is_active: !category.is_active },
            {
                preserveScroll: true,
                onError: () =>
                    toast.error('Category status could not be changed.'),
            },
        );
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Expenses
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Expense Categories
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Group expenses into fixed and operational categories.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                    >
                        <Link href="/expense-categories/create">
                            <Plus className="size-4" /> Add Category
                        </Link>
                    </Button>
                )}
            </header>

            <section className="grid gap-3 sm:grid-cols-5">
                <Summary label="Total Categories" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Inactive" value={summary.inactive} />
                <Summary label="Fixed" value={summary.fixed} />
                <Summary label="Operational" value={summary.operational} />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search categories..."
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
                <Select
                    value={filters.type ?? ''}
                    onChange={(value) => apply({ type: value || undefined })}
                    options={[
                        ['', 'All types'],
                        ['fixed', 'Fixed'],
                        ['operational', 'Operational'],
                    ]}
                />
                <Select
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['active', 'Active'],
                        ['inactive', 'Inactive'],
                    ]}
                />
                <Select
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map(
                            (branch) =>
                                [String(branch.id), branch.name] as string[],
                        ),
                    ]}
                />
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Category</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Scope</ListHeadCell>
                        <ListHeadCell>Expenses</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {categories.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No categories found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a category or adjust your
                                        filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            categories.data.map((category) => (
                                <ListRow key={category.id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/expense-categories/${category.id}`}
                                            className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {category.name}
                                        </Link>
                                    </ListCell>
                                    <ListCell>
                                        <span className="capitalize">
                                            {category.type ?? '—'}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {category.branch?.name ??
                                            'Company-wide'}
                                    </ListCell>
                                    <ListCell>
                                        {category.expenses_count ?? 0}
                                    </ListCell>
                                    <ListCell>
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
                                            {category.is_active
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
                                                    Category actions
                                                </DropdownMenuLabel>
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={`/expense-categories/${category.id}`}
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
                                                                href={`/expense-categories/${category.id}/edit`}
                                                            >
                                                                <Edit3 className="size-4" />{' '}
                                                                Edit
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                toggleStatus(
                                                                    category,
                                                                )
                                                            }
                                                        >
                                                            {category.is_active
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
                                                                    category,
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
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {categories.from ?? 0}–{categories.to ?? 0} of{' '}
                        {categories.total} categories
                    </span>
                    <span className="flex gap-1">
                        <Page
                            href={
                                categories.current_page > 1
                                    ? pageHref(categories.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                categories.current_page < categories.last_page
                                    ? pageHref(categories.current_page + 1)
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
                                <DialogTitle>Delete Category?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {deleting?.name}”? Categories linked to
                                    expenses cannot be deleted — deactivate them
                                    instead.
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

function Summary({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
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
        { title: 'Expenses', href: '/expenses' },
        { title: 'Expense Categories', href: '/expense-categories' },
    ] satisfies BreadcrumbItem[],
};
