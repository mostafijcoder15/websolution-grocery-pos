import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Calendar,
    Edit3,
    Megaphone,
    MoreHorizontal,
    Percent,
    Power,
    ShieldCheck,
    Tag,
    TriangleAlert,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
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
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { Promotion } from '@/types/promotion';
import type { BreadcrumbItem } from '@/types/navigation';

function formatDate(value: string | null): string | null {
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
    }).format(date);
}

function formatCurrency(value: string | null): string {
    if (!value) {
        return '—';
    }
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
    }).format(parseFloat(value));
}

function typeBadge(type: Promotion['type']): React.ReactNode {
    const variants: Record<string, { icon: React.ReactNode; label: string }> = {
        percentage: {
            icon: <Percent className="size-4" />,
            label: 'Percentage',
        },
        fixed: { icon: <Tag className="size-4" />, label: 'Fixed Amount' },
        bxgy: { icon: <Tag className="size-4" />, label: 'Buy X Get Y' },
        promotional_price: {
            icon: <ShieldCheck className="size-4" />,
            label: 'Promotional Price',
        },
    };
    const variant = variants[type] ?? variants.percentage;
    return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1e3a5f]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1e3a5f]">
            {variant.icon} {variant.label}
        </span>
    );
}

export default function Show({
    promotion,
    canUpdate,
    canDelete,
    canStatus,
}: {
    promotion: Promotion;
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
}) {
    const [deleteTarget, setDeleteTarget] = useState<boolean | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const today = new Date().toISOString().split('T')[0];
    const isRunning =
        promotion.is_active &&
        promotion.start_date <= today &&
        promotion.end_date >= today;

    const confirmDelete = (): void => {
        setDeleting(true);
        setDeleteError(null);
        router.delete(`/promotions/${promotion.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                const message =
                    (errors.promotion as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This promotion could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Marketing
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        {promotion.name}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {typeBadge(promotion.type)} &nbsp;
                        {promotion.description && (
                            <span className="ml-2 text-sm text-slate-600">
                                {promotion.description}
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex items-end gap-2">
                    {canUpdate && (
                        <Link href={`/promotions/${promotion.id}/edit`}>
                            <Button variant="outline">
                                <Edit3 className="mr-2 size-4" />
                                Edit
                            </Button>
                        </Link>
                    )}
                    {canStatus && (
                        <Button
                            variant="outline"
                            onClick={() =>
                                router.patch(
                                    `/promotions/${promotion.id}/status`,
                                    { is_active: !promotion.is_active },
                                    { preserveScroll: true },
                                )
                            }
                        >
                            <Power className="mr-2 size-4" />
                            {promotion.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                    )}
                    {canDelete && (
                        <Button
                            variant="outline"
                            onClick={() => setDeleteTarget(true)}
                            className="text-red-600 hover:bg-red-50"
                        >
                            <Trash2 className="mr-2 size-4" />
                            Delete
                        </Button>
                    )}
                    <Link href="/promotions">
                        <Button variant="ghost">
                            <ArrowLeft className="mr-2 size-4" />
                            Back
                        </Button>
                    </Link>
                </div>
            </header>

            <section className="grid gap-4 sm:grid-cols-3">
                <Card>
                    <CardHeader>
                        <CardTitle>Status</CardTitle>
                        <CardDescription>
                            Current promotion state
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <StatusDot
                            dotClassName={
                                isRunning ? 'bg-emerald-500' : 'bg-slate-400'
                            }
                            textClassName={
                                isRunning
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                            }
                        >
                            {isRunning
                                ? 'Running'
                                : promotion.is_active
                                  ? 'Scheduled'
                                  : 'Inactive'}
                        </StatusDot>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Type</CardTitle>
                        <CardDescription>
                            How the discount is calculated
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <span className="text-sm font-medium text-slate-700">
                            {typeBadge(promotion.type)}
                        </span>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Discount Value</CardTitle>
                        <CardDescription>
                            Amount or percentage off
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <span className="text-lg font-bold text-slate-900">
                            {promotion.type === 'percentage'
                                ? `${promotion.value}%`
                                : promotion.type === 'bxgy'
                                  ? `Buy ${promotion.buy_quantity ?? 0} Get ${promotion.get_quantity ?? 0}`
                                  : formatCurrency(promotion.value)}
                        </span>
                    </CardContent>
                </Card>
            </section>

            <section className="grid gap-4 sm:grid-cols-3">
                <Card>
                    <CardHeader>
                        <CardTitle>Validity Period</CardTitle>
                        <CardDescription>Start and end dates</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl className="grid gap-2">
                            <div className="flex items-start gap-3">
                                <Calendar className="mt-0.5 size-4 text-slate-400" />
                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Start Date
                                    </span>
                                    <span className="block text-sm font-medium text-slate-900">
                                        {formatDate(promotion.start_date)}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <Calendar className="mt-0.5 size-4 text-slate-400" />
                                <div>
                                    <span className="block text-xs text-slate-500">
                                        End Date
                                    </span>
                                    <span className="block text-sm font-medium text-slate-900">
                                        {formatDate(promotion.end_date)}
                                    </span>
                                </div>
                            </div>
                        </dl>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Usage Limits</CardTitle>
                        <CardDescription>Redemption controls</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl className="grid gap-2">
                            {promotion.min_quantity !== null && (
                                <div className="flex items-start gap-3">
                                    <Tag className="mt-0.5 size-4 text-slate-400" />
                                    <div>
                                        <span className="block text-xs text-slate-500">
                                            Min Quantity
                                        </span>
                                        <span className="block text-sm font-medium text-slate-900">
                                            {promotion.min_quantity}
                                        </span>
                                    </div>
                                </div>
                            )}
                            {promotion.min_amount !== null && (
                                <div className="flex items-start gap-3">
                                    <Tag className="mt-0.5 size-4 text-slate-400" />
                                    <div>
                                        <span className="block text-xs text-slate-500">
                                            Min Amount
                                        </span>
                                        <span className="block text-sm font-medium text-slate-900">
                                            {formatCurrency(
                                                promotion.min_amount,
                                            )}
                                        </span>
                                    </div>
                                </div>
                            )}
                            {promotion.max_uses_total !== null && (
                                <div className="flex items-start gap-3">
                                    <Tag className="mt-0.5 size-4 text-slate-400" />
                                    <div>
                                        <span className="block text-xs text-slate-500">
                                            Max Uses (Total)
                                        </span>
                                        <span className="block text-sm font-medium text-slate-900">
                                            {promotion.max_uses_total}
                                        </span>
                                    </div>
                                </div>
                            )}
                            {promotion.max_uses_per_customer !== null && (
                                <div className="flex items-start gap-3">
                                    <Tag className="mt-0.5 size-4 text-slate-400" />
                                    <div>
                                        <span className="block text-xs text-slate-500">
                                            Max Uses per Customer
                                        </span>
                                        <span className="block text-sm font-medium text-slate-900">
                                            {promotion.max_uses_per_customer}
                                        </span>
                                    </div>
                                </div>
                            )}
                            <div className="flex items-start gap-3">
                                <Tag className="mt-0.5 size-4 text-slate-400" />
                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Current Uses
                                    </span>
                                    <span className="block text-sm font-medium text-slate-900">
                                        {promotion.current_uses}
                                    </span>
                                </div>
                            </div>
                        </dl>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Scope</CardTitle>
                        <CardDescription>
                            Company, branch, and targets
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <dl className="grid gap-2">
                            <div className="flex items-start gap-3">
                                <Building2 className="mt-0.5 size-4 text-slate-400" />
                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Company
                                    </span>
                                    <span className="block text-sm font-medium text-slate-900">
                                        {promotion.company?.name ?? '—'}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <Building2 className="mt-0.5 size-4 text-slate-400" />
                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Branch
                                    </span>
                                    <span className="block text-sm font-medium text-slate-900">
                                        {promotion.branch?.name ??
                                            'All branches'}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <ShieldCheck className="mt-0.5 size-4 text-slate-400" />
                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Stackable
                                    </span>
                                    <span className="block text-sm font-medium text-slate-900">
                                        {promotion.stackable ? 'Yes' : 'No'}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <Tag className="mt-0.5 size-4 text-slate-400" />
                                <div>
                                    <span className="block text-xs text-slate-500">
                                        Priority
                                    </span>
                                    <span className="block text-sm font-medium text-slate-900">
                                        {promotion.priority}
                                    </span>
                                </div>
                            </div>
                        </dl>
                    </CardContent>
                </Card>
            </section>

            {(promotion.products?.length ?? 0) > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h2 className="mb-3 text-sm font-semibold text-slate-900">
                        Targeted Products (
                        {promotion.product_count ??
                            promotion.products?.length ??
                            0}
                        )
                    </h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5]">
                                    <th className="pb-2 text-xs font-semibold text-white/85 uppercase">
                                        Name
                                    </th>
                                    <th className="pb-2 text-xs font-semibold text-white/85 uppercase">
                                        SKU
                                    </th>
                                    <th className="pb-2 text-xs font-semibold text-white/85 uppercase">
                                        Code
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {promotion.products?.map((product) => (
                                    <tr
                                        key={product.id}
                                        className="border-b border-slate-100"
                                    >
                                        <td className="py-2 text-slate-900">
                                            {product.name}
                                        </td>
                                        <td className="py-2 text-slate-500">
                                            {product.sku ?? '—'}
                                        </td>
                                        <td className="py-2 text-slate-500">
                                            {product.code ?? '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {(promotion.categories?.length ?? 0) > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h2 className="mb-3 text-sm font-semibold text-slate-900">
                        Targeted Categories ({promotion.categories?.length ?? 0}
                        )
                    </h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5]">
                                    <th className="pb-2 text-xs font-semibold text-white/85 uppercase">
                                        Name
                                    </th>
                                    <th className="pb-2 text-xs font-semibold text-white/85 uppercase">
                                        Slug
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {promotion.categories?.map((category) => (
                                    <tr
                                        key={category.id}
                                        className="border-b border-slate-100"
                                    >
                                        <td className="py-2 text-slate-900">
                                            {category.name}
                                        </td>
                                        <td className="py-2 text-slate-500">
                                            {category.slug}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {(promotion.customer_groups?.length ?? 0) > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h2 className="mb-3 text-sm font-semibold text-slate-900">
                        Eligible Customer Groups (
                        {promotion.customer_groups?.length ?? 0})
                    </h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5]">
                                    <th className="pb-2 text-xs font-semibold text-white/85 uppercase">
                                        Name
                                    </th>
                                    <th className="pb-2 text-xs font-semibold text-white/85 uppercase">
                                        Discount %
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {promotion.customer_groups?.map((group) => (
                                    <tr
                                        key={group.id}
                                        className="border-b border-slate-100"
                                    >
                                        <td className="py-2 text-slate-900">
                                            {group.name}
                                        </td>
                                        <td className="py-2 text-slate-500">
                                            {group.discount_percent ?? '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <div className="mt-6 flex items-end justify-between gap-3">
                <div className="text-xs text-slate-500">
                    Created {formatDate(promotion.created_at)} &nbsp;•&nbsp;
                    Last updated {formatDate(promotion.updated_at)}
                </div>
            </div>

            <Dialog
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setDeleteTarget(null);
                        setDeleteError(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <TriangleAlert className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Promotion?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {promotion.name}”? This action cannot be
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
                            disabled={deleting}
                            onClick={() => {
                                setDeleteTarget(null);
                                setDeleteError(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleting}
                            onClick={confirmDelete}
                        >
                            {deleting ? 'Deleting...' : 'Delete'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/promotions' },
        { title: 'Promotions', href: '/promotions' },
        { title: 'Promotion Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
