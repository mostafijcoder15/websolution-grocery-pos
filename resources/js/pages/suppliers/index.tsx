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
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DownloadPdfButton } from '@/components/download-pdf-button';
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
    BranchOption,
    Supplier,
    SupplierFilters,
    SupplierPage,
    SupplierSummary,
} from '@/types/supplier';

export default function Index({
    suppliers,
    filters,
    summary,
    branchOptions,
    canCreate,
    canUpdate,
    canDelete,
}: {
    suppliers: SupplierPage;
    filters: SupplierFilters;
    summary: SupplierSummary;
    branchOptions: BranchOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<Supplier | null>(null);
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/suppliers',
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
    const exportHref = useMemo(() => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (filters.status) params.set('status', String(filters.status));
        if (filters.branch) params.set('branch', String(filters.branch));
        params.set('print', '1');
        return `/suppliers/export?${params.toString()}`;
    }, [search, filters.status, filters.branch]);
    const pageHref = (page: number) =>
        `/suppliers?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    const confirmDelete = () => {
        if (!deleting) return;
        router.delete(`/suppliers/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.supplier as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Supplier could not be deleted.',
                ),
        });
    };
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Purchases
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Suppliers
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage supplier contacts, products and payable balances.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DownloadPdfButton
                        href={exportHref}
                        title="Download the filtered supplier list as PDF"
                    />
                    {canCreate && (
                        <Button
                            asChild
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            <Link href="/suppliers/create">
                                <Plus className="size-4" /> Add Supplier
                            </Link>
                        </Button>
                    )}
                </div>
            </header>
            <section className="grid gap-3 sm:grid-cols-4">
                <Summary label="Total Suppliers" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Inactive" value={summary.inactive} />
                <Summary label="Total Payable" value={summary.payable} money />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search suppliers..."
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
                        <ListHeadCell>Supplier</ListHeadCell>
                        <ListHeadCell>Contact</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Products</ListHeadCell>
                        <ListHeadCell>Balance</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {suppliers.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No suppliers found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a supplier or adjust your
                                        filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            suppliers.data.map((supplier) => (
                                <ListRow key={supplier.id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/suppliers/${supplier.id}`}
                                            className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {supplier.name}
                                        </Link>
                                        {supplier.contact_name && (
                                            <span className="block text-xs text-slate-400">
                                                {supplier.contact_name}
                                            </span>
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        {supplier.phone ??
                                            supplier.email ??
                                            '—'}
                                    </ListCell>
                                    <ListCell>
                                        {supplier.branch?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        {supplier.products_count ?? 0}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {Number(
                                                supplier.current_balance ?? 0,
                                            ).toLocaleString('en-US', {
                                                maximumFractionDigits: 2,
                                            })}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                supplier.is_active
                                                    ? 'bg-emerald-500'
                                                    : 'bg-slate-400'
                                            }
                                            textClassName={
                                                supplier.is_active
                                                    ? 'text-emerald-700'
                                                    : 'text-slate-500'
                                            }
                                        >
                                            {supplier.is_active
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
                                                    Supplier actions
                                                </DropdownMenuLabel>
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={`/suppliers/${supplier.id}`}
                                                    >
                                                        <ExternalLink className="size-4" />{' '}
                                                        View details
                                                    </Link>
                                                </DropdownMenuItem>
                                                {canUpdate && (
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/suppliers/${supplier.id}/edit`}
                                                        >
                                                            <Edit3 className="size-4" />{' '}
                                                            Edit supplier
                                                        </Link>
                                                    </DropdownMenuItem>
                                                )}
                                                {canDelete && (
                                                    <>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            variant="destructive"
                                                            onSelect={() =>
                                                                setDeleting(
                                                                    supplier,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="size-4" />{' '}
                                                            Delete supplier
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
                        Showing {suppliers.data.length} of{' '}
                        {suppliers.total.toLocaleString()} suppliers
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                suppliers.current_page > 1
                                    ? pageHref(suppliers.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {suppliers.current_page} of{' '}
                            {suppliers.last_page}
                        </span>
                        <Page
                            href={
                                suppliers.current_page < suppliers.last_page
                                    ? pageHref(suppliers.current_page + 1)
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
                                <DialogTitle>Delete Supplier?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {deleting?.name}”? Linked products must be
                                    removed first.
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

function Summary({
    label,
    value,
    money,
}: {
    label: string;
    value: number | string;
    money?: boolean;
}) {
    const display = money
        ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
        : Number(value).toLocaleString();
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {display}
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
        { title: 'Purchases', href: '/suppliers' },
        { title: 'Suppliers', href: '/suppliers' },
    ] satisfies BreadcrumbItem[],
};
