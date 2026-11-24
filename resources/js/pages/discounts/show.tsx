import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Calendar,
    Edit3,
    ListChecks,
    MoreHorizontal,
    Percent,
    Power,
    Search,
    ShieldCheck,
    Trash2,
    TriangleAlert,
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
import { Input } from '@/components/ui/input';
import { StatusDot } from '@/components/ui/list-card';
import { cn } from '@/lib/utils';
import type {
    Discount,
    DiscountOption,
    DiscountTarget,
} from '@/types/discount';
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

function typeLabel(type: Discount['discount_type']): string {
    const labels: Record<string, string> = {
        percentage: 'Percentage',
        fixed_amount: 'Fixed Amount',
        buy_x_get_y: 'Buy X Get Y',
        bundle: 'Bundle',
    };
    return labels[type] ?? type;
}

function scopeLabel(scope: Discount['applicable_on']): string {
    const labels: Record<string, string> = {
        all: 'All items',
        products: 'Specific products',
        categories: 'Specific categories',
        customers: 'Specific customers',
    };
    return labels[scope] ?? scope;
}

export default function Show({
    discount,
    targets,
    availableTargets,
    canUpdate,
    canDelete,
    canStatus,
    canAssign,
}: {
    discount: Discount;
    targets: DiscountTarget[];
    availableTargets: DiscountOption[];
    canUpdate: boolean;
    canDelete: boolean;
    canStatus: boolean;
    canAssign: boolean;
}) {
    const [busy, setBusy] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [targetSearch, setTargetSearch] = useState('');
    const [selectedTargetIds, setSelectedTargetIds] = useState<number[]>(
        targets.map((target) => target.id),
    );

    const today = new Date().toISOString().split('T')[0];
    const isRunning =
        discount.is_active &&
        discount.valid_from <= today &&
        discount.valid_until >= today;

    const visibleTargets = availableTargets.filter((option) =>
        [option.name, option.meta ?? '']
            .join(' ')
            .toLowerCase()
            .includes(targetSearch.toLowerCase()),
    );

    const toggleStatus = (): void => {
        setBusy(true);
        router.patch(
            `/discounts/${discount.id}/status`,
            { is_active: !discount.is_active },
            {
                preserveScroll: true,
                onFinish: () => setBusy(false),
            },
        );
    };

    const saveTargets = (): void => {
        setBusy(true);
        router.patch(
            `/discounts/${discount.id}/targets`,
            { target_ids: selectedTargetIds },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setBusy(false);
                    toast.success('Discount targets updated.');
                },
                onError: (errors) => {
                    setBusy(false);
                    toast.error(
                        (errors.target_ids as string | undefined) ??
                            (Object.values(errors)[0] as string | undefined) ??
                            'The targets could not be saved.',
                    );
                },
            },
        );
    };

    const toggleTarget = (id: number, checked: boolean): void => {
        setSelectedTargetIds((previous) =>
            checked
                ? [...previous, id]
                : previous.filter((value) => value !== id),
        );
    };

    const confirmDelete = (): void => {
        setBusy(true);
        setDeleteError(null);
        router.delete(`/discounts/${discount.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteOpen(false);
                setBusy(false);
            },
            onError: (errors) => {
                setBusy(false);
                const message =
                    (errors.discount as string | undefined) ??
                    (Object.values(errors)[0] as string | undefined) ??
                    'This discount could not be deleted.';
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
                        href="/discounts"
                        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
                    >
                        <ArrowLeft className="size-4" />
                        Back to Discounts
                    </Link>
                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                        {discount.name}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {typeLabel(discount.discount_type)} &nbsp;•&nbsp;{' '}
                        {discount.discount_type === 'percentage'
                            ? `${discount.discount_value}%`
                            : formatCurrency(discount.discount_value)}{' '}
                        &nbsp;•&nbsp; {scopeLabel(discount.applicable_on)}
                    </p>
                    {discount.description && (
                        <p className="mt-2 max-w-2xl text-sm text-slate-600">
                            {discount.description}
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    {canUpdate && (
                        <Button variant="outline" asChild>
                            <Link href={`/discounts/${discount.id}/edit`}>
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
                            {canStatus && (
                                <DropdownMenuItem
                                    onClick={toggleStatus}
                                    disabled={busy}
                                >
                                    <Power className="size-4" />
                                    {discount.is_active
                                        ? 'Deactivate'
                                        : 'Activate'}
                                </DropdownMenuItem>
                            )}
                            {canDelete && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setDeleteError(null);
                                            setDeleteOpen(true);
                                        }}
                                        className="text-red-600 focus:text-red-600"
                                    >
                                        <Trash2 className="size-4" />
                                        Delete discount
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>

            <section className="grid gap-4 lg:grid-cols-3">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <ShieldCheck className="size-4 text-[#1e3a5f]" />
                            Current state
                        </CardTitle>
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
                                : discount.is_active
                                  ? 'Scheduled'
                                  : 'Inactive'}
                        </StatusDot>
                        <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Valid from</dt>
                                <dd className="font-medium text-slate-800">
                                    {formatDate(discount.valid_from) ?? '—'}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Valid until</dt>
                                <dd className="font-medium text-slate-800">
                                    {formatDate(discount.valid_until) ?? '—'}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Used</dt>
                                <dd className="font-medium text-slate-800">
                                    {discount.usage_count}
                                    {discount.max_usage_count
                                        ? ` / ${discount.max_usage_count}`
                                        : ''}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Company</dt>
                                <dd className="font-medium text-slate-800">
                                    {discount.company?.name ?? '—'}
                                </dd>
                            </div>
                        </dl>
                    </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Percent className="size-4 text-[#1e3a5f]" />
                            Rule details
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <dl className="grid gap-3 sm:grid-cols-2">
                            <Detail
                                label="Type"
                                value={typeLabel(discount.discount_type)}
                            />
                            <Detail
                                label="Value"
                                value={
                                    discount.discount_type === 'percentage'
                                        ? `${discount.discount_value}%`
                                        : formatCurrency(
                                              discount.discount_value,
                                          )
                                }
                            />
                            <Detail
                                label="Minimum purchase"
                                value={formatCurrency(
                                    discount.min_purchase_amount,
                                )}
                            />
                            <Detail
                                label="Maximum discount"
                                value={formatCurrency(
                                    discount.max_discount_amount,
                                )}
                            />
                            <Detail
                                label="Applies to"
                                value={scopeLabel(discount.applicable_on)}
                            />
                            <Detail
                                label="Usage limit"
                                value={
                                    discount.max_usage_count
                                        ? String(discount.max_usage_count)
                                        : 'Unlimited'
                                }
                            />
                        </dl>
                    </CardContent>
                </Card>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-sm font-semibold text-slate-900">
                    Assigned targets ({discount.target_count ?? targets.length})
                </h2>
                {targets.length === 0 ? (
                    <EmptyState
                        icon={ListChecks}
                        title="No targets assigned"
                        description={
                            discount.applicable_on === 'all'
                                ? 'This discount applies to every item, so no individual targets are needed.'
                                : 'Use the assignment panel below to choose targets.'
                        }
                        className="py-6"
                    />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#164e96] bg-[#1b5bb5]">
                                    <th className="pb-2 text-xs font-semibold tracking-wide text-white/85 uppercase">
                                        Name
                                    </th>
                                    <th className="pb-2 text-xs font-semibold tracking-wide text-white/85 uppercase">
                                        Type
                                    </th>
                                    <th className="pb-2 text-xs font-semibold tracking-wide text-white/85 uppercase">
                                        Detail
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {targets.map((target) => (
                                    <tr
                                        key={`${target.type}-${target.id}`}
                                        className="border-b border-slate-100"
                                    >
                                        <td className="py-2 text-slate-900">
                                            {target.name}
                                        </td>
                                        <td className="py-2 text-slate-500 capitalize">
                                            {target.type}
                                        </td>
                                        <td className="py-2 text-slate-500">
                                            {target.meta ?? '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {discount.applicable_on !== 'all' && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Building2 className="size-4 text-[#1e3a5f]" />
                            Assign {scopeLabel(discount.applicable_on)}
                        </CardTitle>
                        <CardDescription>
                            Choose the {discount.applicable_on} this discount
                            applies to. Changes are saved with the button below.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                            <Input
                                value={targetSearch}
                                onChange={(event) =>
                                    setTargetSearch(event.target.value)
                                }
                                placeholder="Search by name or detail..."
                                aria-label="Search targets"
                                className="h-9 pl-9"
                            />
                        </div>

                        {visibleTargets.length === 0 ? (
                            <EmptyState
                                icon={Search}
                                title="No targets match"
                                description="Try a different search term."
                                className="py-6"
                            />
                        ) : (
                            <div className="grid max-h-72 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
                                {visibleTargets.map((option) => {
                                    const checked = selectedTargetIds.includes(
                                        option.id,
                                    );
                                    return (
                                        <label
                                            key={option.id}
                                            className={cn(
                                                'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm transition',
                                                checked
                                                    ? 'border-[#1e3a5f]/40 bg-[#1e3a5f]/5'
                                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
                                            )}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                disabled={!canAssign}
                                                onChange={(event) =>
                                                    toggleTarget(
                                                        option.id,
                                                        event.target.checked,
                                                    )
                                                }
                                                className="mt-0.5 size-4 shrink-0 accent-[#1e3a5f]"
                                            />
                                            <span className="min-w-0">
                                                <span className="block truncate font-medium text-slate-800">
                                                    {option.name}
                                                </span>
                                                <span className="block truncate font-mono text-xs text-slate-400">
                                                    {option.meta ?? '—'}
                                                </span>
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                            <p className="text-xs text-slate-500">
                                {selectedTargetIds.length} target
                                {selectedTargetIds.length === 1 ? '' : 's'}{' '}
                                selected
                            </p>
                            {canAssign && (
                                <Button
                                    size="sm"
                                    onClick={saveTargets}
                                    disabled={busy}
                                    className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                                >
                                    <Calendar className="size-4" />
                                    Save targets
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <TriangleAlert className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Discount?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {discount.name}”? This action cannot be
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
        { title: 'Marketing', href: '/discounts' },
        { title: 'Discounts', href: '/discounts' },
        { title: 'Discount Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
