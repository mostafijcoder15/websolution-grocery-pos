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
import type {
    BranchPriceOption,
    ProductPrice,
    ProductPriceFilters,
    ProductPriceOption,
    ProductPricePage,
    ProductPriceStatus,
    ProductPriceSummary,
} from '@/types/product-price';

const STATUS_STYLES: Record<
    ProductPriceStatus,
    { dot: string; text: string; label: string }
> = {
    draft: { dot: 'bg-slate-400', text: 'text-slate-500', label: 'Draft' },
    pending_approval: {
        dot: 'bg-amber-500',
        text: 'text-amber-700',
        label: 'Pending',
    },
    approved: {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700',
        label: 'Approved',
    },
    rejected: { dot: 'bg-red-500', text: 'text-red-700', label: 'Rejected' },
};

export default function Index({
    prices,
    filters,
    summary,
    productOptions,
    branchOptions,
    canCreate,
    canUpdate,
    canDelete,
    canApprove,
}: {
    prices: ProductPricePage;
    filters: ProductPriceFilters;
    summary: ProductPriceSummary;
    productOptions: ProductPriceOption[];
    branchOptions: BranchPriceOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canApprove: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<ProductPrice | null>(null);
    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/product-prices',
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
        `/product-prices?${new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value)), page: String(page) }).toString()}`;
    const confirmDelete = () => {
        if (!deleting) return;
        router.delete(`/product-prices/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (Object.values(errors)[0] as string) ??
                        'Price could not be deleted.',
                ),
        });
    };
    const approve = (price: ProductPrice) =>
        router.patch(
            `/product-prices/${price.id}/approve`,
            {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string) ??
                            'Price could not be approved.',
                    ),
            },
        );
    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Product Pricing
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage retail, wholesale and branch prices with approval
                        history.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/product-prices/create">
                            <Plus className="size-4" /> Add Price
                        </Link>
                    </Button>
                )}
            </header>
            <section className="grid gap-3 sm:grid-cols-4">
                <Summary label="Total Prices" value={summary.total} />
                <Summary label="Pending Approval" value={summary.pending} />
                <Summary label="Approved" value={summary.approved} />
                <Summary label="Rejected" value={summary.rejected} />
            </section>
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search products..."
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
                    value={filters.price_type ?? ''}
                    onChange={(value) =>
                        apply({ price_type: value || undefined })
                    }
                    options={[
                        ['', 'All types'],
                        ['retail', 'Retail'],
                        ['wholesale', 'Wholesale'],
                        ['branch', 'Branch'],
                    ]}
                />
                <Select
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['draft', 'Draft'],
                        ['pending_approval', 'Pending'],
                        ['approved', 'Approved'],
                        ['rejected', 'Rejected'],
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
                <Select
                    value={filters.product ?? ''}
                    onChange={(value) => apply({ product: value || undefined })}
                    options={[
                        ['', 'All products'],
                        ...productOptions.map(
                            (option) =>
                                [
                                    String(option.id),
                                    `${option.name} (${option.code})`,
                                ] as string[],
                        ),
                    ]}
                />
            </section>
            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell>Type</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Price</ListHeadCell>
                        <ListHeadCell>Effective</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {prices.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No prices found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Create a price or adjust your filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            prices.data.map((price) => {
                                const style = STATUS_STYLES[price.status];
                                return (
                                    <ListRow key={price.id}>
                                        <ListCell primary>
                                            <Link
                                                href={`/product-prices/${price.id}`}
                                                className="font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                            >
                                                {price.product?.name ??
                                                    `#${price.product_id}`}
                                            </Link>
                                            {price.product?.code && (
                                                <code className="block text-xs text-slate-400">
                                                    {price.product.code}
                                                </code>
                                            )}
                                        </ListCell>
                                        <ListCell>
                                            <Badge
                                                variant="outline"
                                                className="capitalize"
                                            >
                                                {price.price_type}
                                            </Badge>
                                        </ListCell>
                                        <ListCell>
                                            {price.branch?.name ?? '—'}
                                        </ListCell>
                                        <ListCell>
                                            <span className="font-mono">
                                                {Number(
                                                    price.price,
                                                ).toLocaleString('en-US', {
                                                    maximumFractionDigits: 4,
                                                })}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <span className="text-xs text-slate-500">
                                                {price.effective_from ?? '—'} →{' '}
                                                {price.effective_to ?? '∞'}
                                            </span>
                                        </ListCell>
                                        <ListCell>
                                            <StatusDot
                                                dotClassName={style.dot}
                                                textClassName={style.text}
                                            >
                                                {style.label}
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
                                                        Price actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/product-prices/${price.id}`}
                                                        >
                                                            <ExternalLink className="size-4" />{' '}
                                                            View details
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {canUpdate && (
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/product-prices/${price.id}/edit`}
                                                            >
                                                                <Edit3 className="size-4" />{' '}
                                                                Edit price
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {canApprove &&
                                                        price.status ===
                                                            'pending_approval' && (
                                                            <DropdownMenuItem
                                                                onSelect={() =>
                                                                    approve(
                                                                        price,
                                                                    )
                                                                }
                                                            >
                                                                Approve price
                                                            </DropdownMenuItem>
                                                        )}
                                                    {canDelete &&
                                                        price.status !==
                                                            'approved' && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    variant="destructive"
                                                                    onSelect={() =>
                                                                        setDeleting(
                                                                            price,
                                                                        )
                                                                    }
                                                                >
                                                                    <Trash2 className="size-4" />{' '}
                                                                    Delete price
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </ListCell>
                                    </ListRow>
                                );
                            })
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {prices.data.length} of{' '}
                        {prices.total.toLocaleString()} prices
                    </span>
                    <span className="flex items-center gap-2">
                        <Page
                            href={
                                prices.current_page > 1
                                    ? pageHref(prices.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <span className="text-xs text-slate-500">
                            Page {prices.current_page} of {prices.last_page}
                        </span>
                        <Page
                            href={
                                prices.current_page < prices.last_page
                                    ? pageHref(prices.current_page + 1)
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
                                <DialogTitle>Delete Price?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete this price
                                    entry? This cannot be undone.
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
        { title: 'Product Pricing', href: '/product-prices' },
    ] satisfies BreadcrumbItem[],
};
