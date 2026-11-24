import { router } from '@inertiajs/react';
import {
    CircleCheck,
    CircleOff,
    ClipboardList,
    List,
    Pencil,
    Plus,
    Power,
    RotateCcw,
    Search,
    Tag,
    Trash2,
    Undo2,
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
    ReturnReasonFilters,
    ReturnReasonOption,
    ReturnReasonRow,
    ReturnReasonSummary,
} from '@/types/return-reason';

export default function Index({
    reasons,
    filters,
    categories,
    summary,
    canCreate,
    canUpdate,
    canDelete,
    canStatus,
}: {
    reasons: ReturnReasonRow[];
    filters: ReturnReasonFilters;
    categories: ReturnReasonOption[];
    summary: ReturnReasonSummary;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
    const [editing, setEditing] = useState<ReturnReasonRow | null>(null);
    const [formName, setFormName] = useState('');
    const [formCategory, setFormCategory] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<ReturnReasonRow | null>(
        null,
    );
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const query = (
        overrides: Record<string, string | undefined> = {},
        searchTerm = search,
    ): Record<string, string | undefined> => ({
        search: searchTerm || undefined,
        category: filters.category || undefined,
        status: filters.status || undefined,
        ...overrides,
    });

    const apply = (patch: Record<string, string | undefined>) =>
        router.get('/return-reasons', query(patch), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== String(filters.search ?? '')) {
                router.get('/return-reasons', query(), {
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                });
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const categoryLabel = (value: string | null): string =>
        categories.find((option) => option.value === value)?.label ??
        value ??
        '—';

    const openCreate = (): void => {
        setFormMode('create');
        setEditing(null);
        setFormName('');
        setFormCategory('');
        setFormError(null);
        setFormOpen(true);
    };

    const openEdit = (reason: ReturnReasonRow): void => {
        setFormMode('edit');
        setEditing(reason);
        setFormName(reason.name);
        setFormCategory(reason.category ?? '');
        setFormError(null);
        setFormOpen(true);
    };

    const submitForm = (): void => {
        const name = formName.trim();
        if (!name) {
            setFormError('A name is required.');
            return;
        }
        setSaving(true);
        setFormError(null);

        const payload = {
            name,
            category: formCategory || null,
        };

        if (formMode === 'create') {
            router.post('/return-reasons', payload, {
                preserveScroll: true,
                onSuccess: () => setFormOpen(false),
                onError: (errors) => {
                    setFormError(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Could not create the reason.',
                    );
                },
                onFinish: () => setSaving(false),
            });
        } else if (editing) {
            router.patch(`/return-reasons/${editing.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setFormOpen(false),
                onError: (errors) => {
                    setFormError(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Could not update the reason.',
                    );
                },
                onFinish: () => setSaving(false),
            });
        }
    };

    const toggleStatus = (reason: ReturnReasonRow): void =>
        router.patch(
            `/return-reasons/${reason.id}/status`,
            { is_active: !reason.is_active },
            { preserveScroll: true },
        );

    const confirmDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleting(true);
        setDeleteError(null);
        router.delete(`/return-reasons/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (Object.values(errors)[0] as string | undefined) ??
                    'This reason cannot be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    const hasFilters =
        Boolean(search) || Boolean(filters.category) || Boolean(filters.status);

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
                        <Undo2 className="size-6 text-[#1b5bb5]" />
                        Return Reasons
                    </h1>
                    <p className="mt-1 max-w-lg text-sm text-slate-500">
                        Catalog of reasons staff pick when recording a sales
                        return. Deactivate a reason you no longer want instead
                        of deleting it.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        onClick={openCreate}
                    >
                        <Plus className="size-4" />
                        Add Reason
                    </Button>
                )}
            </header>

            <section
                aria-label="Return reasons summary"
                className="grid gap-3 sm:grid-cols-4"
            >
                <SummaryCard
                    icon={<List className="size-4" />}
                    label="Total Reasons"
                    value={summary.total.toLocaleString()}
                />
                <SummaryCard
                    icon={<CircleCheck className="size-4" />}
                    label="Active"
                    value={summary.active.toLocaleString()}
                />
                <SummaryCard
                    icon={<CircleOff className="size-4" />}
                    label="Inactive"
                    value={summary.inactive.toLocaleString()}
                />
                <SummaryCard
                    icon={<Tag className="size-4" />}
                    label="Used on Returns"
                    value={summary.inUse.toLocaleString()}
                />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search reasons..."
                        aria-label="Search return reasons"
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <select
                    aria-label="Filter category"
                    value={filters.category ?? ''}
                    onChange={(event) =>
                        apply({ category: event.target.value || undefined })
                    }
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                >
                    <option value="">All categories</option>
                    {categories.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                <select
                    aria-label="Filter status"
                    value={filters.status ?? ''}
                    onChange={(event) =>
                        apply({ status: event.target.value || undefined })
                    }
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                >
                    <option value="">All status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                </select>
                {hasFilters && (
                    <Button
                        variant="ghost"
                        className="h-9"
                        onClick={() => {
                            setSearch('');
                            router.get(
                                '/return-reasons',
                                {},
                                {
                                    preserveState: true,
                                    preserveScroll: true,
                                    replace: true,
                                },
                            );
                        }}
                    >
                        <RotateCcw className="size-4" />
                        Reset
                    </Button>
                )}
            </section>

            <ListCard>
                {reasons.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                        <span className="flex size-14 items-center justify-center rounded-2xl bg-[#1b5bb5]/10 text-[#1b5bb5]">
                            <ClipboardList className="size-7" />
                        </span>
                        <div>
                            <h2 className="text-base font-semibold text-slate-900">
                                {hasFilters
                                    ? 'No matching reasons'
                                    : 'No return reasons yet'}
                            </h2>
                            <p className="mt-1 max-w-sm text-sm text-slate-500">
                                {hasFilters
                                    ? 'Try a different search or filter.'
                                    : 'Staff will see these in the reason dropdown when recording a sales return.'}
                            </p>
                        </div>
                        {canCreate && !hasFilters && (
                            <Button
                                className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                                onClick={openCreate}
                            >
                                <Plus className="size-4" />
                                Add the first Reason
                            </Button>
                        )}
                    </div>
                ) : (
                    <>
                        <ListTable>
                            <ListHead>
                                <ListHeadCell>Reason</ListHeadCell>
                                <ListHeadCell>Category</ListHeadCell>
                                <ListHeadCell className="text-right">
                                    Used By
                                </ListHeadCell>
                                <ListHeadCell>Status</ListHeadCell>
                                <ListHeadCell className="text-right">
                                    Actions
                                </ListHeadCell>
                            </ListHead>
                            <ListBody>
                                {reasons.map((reason) => (
                                    <ListRow key={reason.id}>
                                        <ListCell primary>
                                            {reason.name}
                                        </ListCell>
                                        <ListCell>
                                            {reason.category ? (
                                                <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                                    {categoryLabel(
                                                        reason.category,
                                                    )}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400">
                                                    —
                                                </span>
                                            )}
                                        </ListCell>
                                        <ListCell className="text-right font-mono">
                                            {reason.usage_count}{' '}
                                            <span className="font-sans text-[11px] text-slate-400">
                                                {reason.usage_count === 1
                                                    ? 'return'
                                                    : 'returns'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={
                                                    reason.is_active
                                                        ? 'bg-emerald-500'
                                                        : 'bg-slate-300'
                                                }
                                                textClassName={
                                                    reason.is_active
                                                        ? 'text-emerald-700'
                                                        : 'text-slate-400'
                                                }
                                            >
                                                {reason.is_active
                                                    ? 'Active'
                                                    : 'Inactive'}
                                            </StatusDot>
                                        </ListCell>
                                        <ListCell className="text-right">
                                            <div className="flex justify-end gap-1.5">
                                                {canUpdate && (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="size-8 text-slate-500 hover:text-[#1b5bb5]"
                                                        onClick={() =>
                                                            openEdit(reason)
                                                        }
                                                        aria-label={`Edit ${reason.name}`}
                                                    >
                                                        <Pencil className="size-4" />
                                                    </Button>
                                                )}
                                                {canStatus && (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className={`size-8 ${
                                                            reason.is_active
                                                                ? 'text-slate-400 hover:text-amber-600'
                                                                : 'text-slate-400 hover:text-emerald-600'
                                                        }`}
                                                        onClick={() =>
                                                            toggleStatus(reason)
                                                        }
                                                        aria-label={
                                                            reason.is_active
                                                                ? `Deactivate ${reason.name}`
                                                                : `Activate ${reason.name}`
                                                        }
                                                        title={
                                                            reason.is_active
                                                                ? 'Deactivate'
                                                                : 'Activate'
                                                        }
                                                    >
                                                        <Power className="size-4" />
                                                    </Button>
                                                )}
                                                {canDelete && (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="size-8 text-slate-400 hover:text-red-600"
                                                        onClick={() => {
                                                            setDeleteError(
                                                                null,
                                                            );
                                                            setDeleteTarget(
                                                                reason,
                                                            );
                                                        }}
                                                        aria-label={`Delete ${reason.name}`}
                                                    >
                                                        <Trash2 className="size-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        </ListCell>
                                    </ListRow>
                                ))}
                            </ListBody>
                        </ListTable>
                        <ListFooter>
                            <span>
                                {reasons.length}{' '}
                                {reasons.length === 1 ? 'reason' : 'reasons'}
                                {hasFilters
                                    ? ' matching filters'
                                    : ' in catalog'}
                            </span>
                            <span className="text-slate-400">
                                Hidden reasons stay selectable on old returns.
                            </span>
                        </ListFooter>
                    </>
                )}
            </ListCard>

            <Dialog open={formOpen} onOpenChange={setFormOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {formMode === 'create'
                                ? 'Add return reason'
                                : 'Edit return reason'}
                        </DialogTitle>
                        <DialogDescription>
                            {formMode === 'create'
                                ? 'This will appear in the reason dropdown on the return screen.'
                                : `Editing “${editing?.name}”.`}
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="grid gap-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            submitForm();
                        }}
                    >
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">
                                Name <span className="text-red-500">*</span>
                            </span>
                            <Input
                                autoFocus
                                value={formName}
                                onChange={(event) =>
                                    setFormName(event.target.value)
                                }
                                placeholder="e.g. Spoiled / not fresh"
                                maxLength={255}
                            />
                        </label>
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Category</span>
                            <select
                                value={formCategory}
                                onChange={(event) =>
                                    setFormCategory(event.target.value)
                                }
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                            >
                                <option value="">No category</option>
                                {categories.map((option) => (
                                    <option
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {formError && (
                            <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">
                                {formError}
                            </p>
                        )}
                        <DialogFooter className="mt-1">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={saving}
                                onClick={() => setFormOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={saving || !formName.trim()}
                                className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            >
                                {saving
                                    ? 'Saving...'
                                    : formMode === 'create'
                                      ? 'Add Reason'
                                      : 'Save Changes'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={deleteTarget !== null}
                onOpenChange={(open) => !open && setDeleteTarget(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Delete return reason?</DialogTitle>
                        <DialogDescription>
                            “{deleteTarget?.name}” will be removed from the
                            catalog. This cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    {deleteTarget && deleteTarget.usage_count > 0 && (
                        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                            This reason is used by {deleteTarget.usage_count}{' '}
                            return{deleteTarget.usage_count === 1 ? '' : 's'}.
                            Deactivate it instead of deleting.
                        </p>
                    )}
                    {deleteError && (
                        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {deleteError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={deleting}
                            onClick={() => setDeleteTarget(null)}
                        >
                            Keep Reason
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={
                                deleting || (deleteTarget?.usage_count ?? 0) > 0
                            }
                            onClick={confirmDelete}
                        >
                            {deleting ? 'Deleting...' : 'Delete Reason'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function SummaryCard({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="flex size-10 items-center justify-center rounded-lg bg-[#1b5bb5]/10 text-[#1b5bb5]">
                {icon}
            </span>
            <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                    {label}
                </p>
                <p className="text-xl font-bold text-slate-900 tabular-nums">
                    {value}
                </p>
            </div>
        </div>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Management', href: '/admin/company' },
        { title: 'Return Reasons', href: '#' },
    ] satisfies BreadcrumbItem[],
};
