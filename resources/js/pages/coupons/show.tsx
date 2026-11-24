import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Edit3,
    MoreHorizontal,
    Percent,
    Power,
    Ticket,
    TriangleAlert,
    Trash2,
    User,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { Coupon, CouponDiscount } from '@/types/coupon';
import type { BreadcrumbItem } from '@/types/navigation';

function formatDate(value: string | null): string {
    if (!value) {
        return '—';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return '—';
    }
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

function discountValue(discount: CouponDiscount | undefined): string {
    if (!discount) {
        return '—';
    }

    return discount.discount_type === 'percentage'
        ? `${discount.discount_value}%`
        : `৳${discount.discount_value}`;
}

export default function Show({
    coupon,
    canUpdate,
    canDelete,
}: {
    coupon: Coupon;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [busy, setBusy] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const discount = coupon.discount;

    const reset = (): void => {
        setBusy(true);
        router.patch(
            `/coupons/${coupon.id}/reset`,
            {},
            { preserveScroll: true, onFinish: () => setBusy(false) },
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/coupons/${coupon.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteOpen(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.coupon as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This coupon could not be deleted.';
                setDeleteError(message);
                toast.error(message);
            },
        });
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <Link
                        href="/coupons"
                        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
                    >
                        <ArrowLeft className="size-4" />
                        Back to Coupons
                    </Link>
                    <h1 className="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-900">
                        {coupon.code}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {discount
                            ? `${discountValue(discount)} off ${discount.applicable_on === 'all' ? 'every item' : discount.applicable_on}`
                            : 'The linked discount is no longer available'}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    {canUpdate && (
                        <Button variant="outline" asChild>
                            <Link href={`/coupons/${coupon.id}/edit`}>
                                <Edit3 className="size-4" />
                                Edit
                            </Link>
                        </Button>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="More actions"
                                disabled={busy}
                            >
                                <MoreHorizontal className="size-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {canUpdate && coupon.is_used && (
                                <DropdownMenuItem
                                    onClick={reset}
                                    disabled={busy}
                                >
                                    <Power className="size-4" />
                                    Reset coupon
                                </DropdownMenuItem>
                            )}
                            {canDelete && (
                                <>
                                    {coupon.is_used && (
                                        <DropdownMenuSeparator />
                                    )}
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setDeleteError(null);
                                            setDeleteOpen(true);
                                        }}
                                        className="text-red-600 focus:text-red-600"
                                    >
                                        <Trash2 className="size-4" />
                                        Delete coupon
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>

            <section className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Ticket className="size-4 text-[#1e3a5f]" />
                            Coupon state
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <StatusDot
                            dotClassName={
                                coupon.is_used
                                    ? 'bg-slate-400'
                                    : 'bg-emerald-500'
                            }
                            textClassName={
                                coupon.is_used
                                    ? 'text-slate-500'
                                    : 'text-emerald-700'
                            }
                        >
                            {coupon.is_used ? 'Redeemed' : 'Available'}
                        </StatusDot>
                        <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Issued</dt>
                                <dd className="font-medium text-slate-800">
                                    {formatDate(coupon.created_at)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Redeemed</dt>
                                <dd className="font-medium text-slate-800">
                                    {formatDate(coupon.used_on)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between">
                                <dt className="text-slate-500">Customer</dt>
                                <dd className="font-medium text-slate-800">
                                    {coupon.usedByCustomer ? (
                                        <span className="inline-flex items-center gap-1.5">
                                            <User className="size-3.5" />
                                            {coupon.usedByCustomer.name}
                                        </span>
                                    ) : (
                                        '—'
                                    )}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Company</dt>
                                <dd className="font-medium text-slate-800">
                                    {coupon.company?.name ?? '—'}
                                </dd>
                            </div>
                        </dl>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Percent className="size-4 text-[#1e3a5f]" />
                            Linked discount
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {discount ? (
                            <>
                                <p className="text-sm font-semibold text-slate-900">
                                    {discount.name}
                                </p>
                                {discount.description && (
                                    <p className="mt-1 text-sm text-slate-500">
                                        {discount.description}
                                    </p>
                                )}
                                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                                    <Detail
                                        label="Value"
                                        value={discountValue(discount)}
                                    />
                                    <Detail
                                        label="Applies to"
                                        value={discount.applicable_on}
                                    />
                                    <Detail
                                        label="Valid from"
                                        value={formatDate(
                                            discount.valid_from ?? null,
                                        )}
                                    />
                                    <Detail
                                        label="Valid until"
                                        value={formatDate(
                                            discount.valid_until ?? null,
                                        )}
                                    />
                                    <Detail
                                        label="Used"
                                        value={`${discount.usage_count ?? 0}${
                                            discount.max_usage_count
                                                ? ` / ${discount.max_usage_count}`
                                                : ''
                                        }`}
                                    />
                                    <Detail
                                        label="Minimum purchase"
                                        value={
                                            discount.min_purchase_amount
                                                ? `৳${discount.min_purchase_amount}`
                                                : 'None'
                                        }
                                    />
                                </dl>
                            </>
                        ) : (
                            <p className="inline-flex items-center gap-2 text-sm text-slate-500">
                                <Building2 className="size-4" />
                                The linked discount has been removed, so this
                                coupon can no longer be redeemed.
                            </p>
                        )}
                    </CardContent>
                </Card>
            </section>

            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <TriangleAlert className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Coupon?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {coupon.code}”? This action cannot be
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
                            onClick={() => setDeleteOpen(false)}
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

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
            <dt className="text-xs tracking-wide text-slate-500 uppercase">
                {label}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                {value}
            </dd>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/coupons' },
        { title: 'Coupons', href: '/coupons' },
        { title: 'Coupon Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
