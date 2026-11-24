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
import type { BreadcrumbItem } from '@/types/navigation';
import type { Tax, TaxFilters, TaxPage, TaxSummary } from '@/types/tax';

export default function Index({
    taxes,
    filters,
    summary,
    canCreate,
    canUpdate,
    canDelete,
}: {
    taxes: TaxPage;
    filters: TaxFilters;
    summary: TaxSummary;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<Tax | null>(null);
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/taxes',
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
            if (search !== (filters.search ?? '')) apply({});
        }, 350);
        return () => window.clearTimeout(timer);
    }, [search]);
    const pageHref = (page: number) =>
        `/taxes?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    const confirmDelete = () => {
        if (!deleting) return;
        router.delete(`/taxes/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string) ??
                        'Tax could not be deleted.',
                ),
        });
    };
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Taxes
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage company tax rates and product assignments.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/taxes/create">
                            <Plus className="size-4" /> Add Tax
                        </Link>
                    </Button>
                )}
            </header>
            <section className="grid gap-3 sm:grid-cols-3">
                <Summary label="Total Taxes" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Inactive" value={summary.inactive} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search taxes..."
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
                        ['percentage', 'Percentage'],
                        ['fixed', 'Fixed'],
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
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Tax</ListHeadCell>
                        <ListHeadCell>Rate</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Compound</ListHeadCell>
                        <ListHeadCell>Products</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {taxes.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No taxes found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a tax or adjust your filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            taxes.data.map((tax) => (
                                <ListRow key={tax.id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/taxes/${tax.id}`}
                                            className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {tax.name}
                                        </Link>
                                        {tax.code && (
                                            <code className="block text-xs text-slate-400">
                                                {tax.code}
                                            </code>
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {Number(tax.rate).toLocaleString(
                                                'en-US',
                                                { maximumFractionDigits: 4 },
                                            )}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <Badge variant="outline">
                                            {tax.type === 'percentage'
                                                ? 'Percentage'
                                                : 'Fixed'}
                                        </Badge>
                                    </ListCell>
                                    <ListCell>
                                        {tax.is_compound ? 'Yes' : 'No'}
                                    </ListCell>
                                    <ListCell>
                                        {tax.products_count ?? 0}
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                tax.is_active
                                                    ? 'bg-emerald-500'
                                                    : 'bg-slate-400'
                                            }
                                            textClassName={
                                                tax.is_active
                                                    ? 'text-emerald-700'
                                                    : 'text-slate-500'
                                            }
                                        >
                                            {tax.is_active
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
                                                    Tax actions
                                                </DropdownMenuLabel>
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={`/taxes/${tax.id}`}
                                                    >
                                                        <ExternalLink className="size-4" />{' '}
                                                        View details
                                                    </Link>
                                                </DropdownMenuItem>
                                                {canUpdate && (
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/taxes/${tax.id}/edit`}
                                                        >
                                                            <Edit3 className="size-4" />{' '}
                                                            Edit tax
                                                        </Link>
                                                    </DropdownMenuItem>
                                                )}
                                                {canDelete && (
                                                    <>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                setDeleting(tax)
                                                            }
                                                            className="text-red-600"
                                                        >
                                                            <Trash2 className="size-4" />{' '}
                                                            Delete tax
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
                    <span>
                        Showing {taxes.from ?? 0}–{taxes.to ?? 0} of{' '}
                        {taxes.total} taxes
                    </span>
                    <div className="flex gap-1">
                        <Page
                            href={
                                taxes.current_page > 1
                                    ? pageHref(taxes.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                taxes.current_page < taxes.last_page
                                    ? pageHref(taxes.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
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
                                <DialogTitle>Delete Tax?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {deleting?.name}”? Product assignments will
                                    be removed.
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
                {value.toLocaleString()}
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
        { title: 'Products', href: '/products' },
        { title: 'Taxes', href: '/taxes' },
    ] satisfies BreadcrumbItem[],
};
