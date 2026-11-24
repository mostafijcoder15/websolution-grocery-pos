import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Edit3,
    MoreHorizontal,
    Star,
    TrendingUp,
    TriangleAlert,
    Users,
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
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { LoyaltyMember, LoyaltyTransaction } from '@/types/loyalty';
import type { BreadcrumbItem } from '@/types/navigation';

function formatDateTime(value: string | null): string {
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
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
}

function typeLabel(type: LoyaltyTransaction['type']): string {
    return {
        earn: 'Earned',
        redeem: 'Redeemed',
        expire: 'Expired',
        adjust: 'Adjustment',
    }[type];
}

export default function Show({
    program,
    transactions,
    members,
    canManage,
    canAdjust,
}: {
    program: {
        id: number;
        company_id: number;
        name: string;
        points_per_currency: string;
        redemption_rate: string;
        is_active: boolean;
        created_at: string;
        updated_at: string;
        transactions_count?: number;
        members_count?: number;
    };
    transactions: LoyaltyTransaction[];
    members: LoyaltyMember[];
    canManage: boolean;
    canAdjust: boolean;
}) {
    const [busy, setBusy] = useState(false);
    const [adjustOpen, setAdjustOpen] = useState(false);
    const [adjustForm, setAdjustForm] = useState({
        customer_id: '',
        type: 'adjust',
        points: '',
        note: '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});

    const submitAdjustment = (): void => {
        setBusy(true);
        setErrors({});

        router.patch(
            `/loyalty/${program.id}/adjust`,
            {
                customer_id: adjustForm.customer_id || null,
                type: adjustForm.type,
                points: adjustForm.points,
                note: adjustForm.note || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setBusy(false);
                    setAdjustOpen(false);
                    setAdjustForm({
                        customer_id: '',
                        type: 'adjust',
                        points: '',
                        note: '',
                    });
                    toast.success('Points updated.');
                },
                onError: (serverErrors) => {
                    setBusy(false);
                    setErrors(serverErrors as Record<string, string>);
                    toast.error('The adjustment could not be applied.');
                },
            },
        );
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <Link
                        href="/loyalty"
                        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
                    >
                        <ArrowLeft className="size-4" />
                        Back to Loyalty
                    </Link>
                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                        {program.name}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Earn {program.points_per_currency} points per ৳1 spent ·{' '}
                        {program.redemption_rate} points = ৳1
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    {canAdjust && (
                        <Button
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            onClick={() => setAdjustOpen(true)}
                        >
                            <TrendingUp className="size-4" />
                            Adjust Points
                        </Button>
                    )}
                    {canManage && (
                        <Button variant="outline" asChild>
                            <Link href={`/loyalty/${program.id}/edit`}>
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
                            <DropdownMenuItem asChild>
                                <Link href={`/loyalty/${program.id}/edit`}>
                                    <Edit3 className="size-4" />
                                    Edit program
                                </Link>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-3">
                <SummaryCard
                    icon={<Star className="size-4" />}
                    label="Transactions"
                    value={(program.transactions_count ?? 0).toLocaleString()}
                />
                <SummaryCard
                    icon={<Users className="size-4" />}
                    label="Members"
                    value={(program.members_count ?? 0).toLocaleString()}
                />
                <SummaryCard
                    icon={<TrendingUp className="size-4" />}
                    label="Program"
                    value={program.is_active ? 'Active' : 'Paused'}
                />
            </section>

            <Card>
                <CardHeader>
                    <CardTitle>Recent point activity</CardTitle>
                    <CardDescription>
                        Every earn, redeem, expiry and adjustment, newest first.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {transactions.length === 0 ? (
                        <EmptyState
                            icon={Star}
                            title="No points movement yet"
                            description="Points appear here as soon as a member shops or an adjustment is made."
                            className="py-6"
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5]">
                                        <th className="pb-2 text-xs font-semibold tracking-wide text-white/85 uppercase">
                                            Member
                                        </th>
                                        <th className="pb-2 text-xs font-semibold tracking-wide text-white/85 uppercase">
                                            Type
                                        </th>
                                        <th className="pb-2 text-right text-xs font-semibold tracking-wide text-white/85 uppercase">
                                            Points
                                        </th>
                                        <th className="pb-2 text-right text-xs font-semibold tracking-wide text-white/85 uppercase">
                                            Balance
                                        </th>
                                        <th className="pb-2 text-xs font-semibold tracking-wide text-white/85 uppercase">
                                            When
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {transactions.map((transaction) => (
                                        <tr
                                            key={transaction.id}
                                            className="border-b border-slate-100"
                                        >
                                            <td className="py-2 font-medium text-slate-900">
                                                {transaction.customer?.name ??
                                                    '—'}
                                                {transaction.sale && (
                                                    <span className="block font-mono text-xs text-slate-400">
                                                        {
                                                            transaction.sale
                                                                .sale_no
                                                        }
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2 text-slate-500">
                                                {typeLabel(transaction.type)}
                                                {transaction.note && (
                                                    <span className="block text-xs text-slate-400">
                                                        {transaction.note}
                                                    </span>
                                                )}
                                            </td>
                                            <td
                                                className={`py-2 text-right font-mono font-semibold ${
                                                    transaction.points >= 0
                                                        ? 'text-emerald-700'
                                                        : 'text-red-600'
                                                }`}
                                            >
                                                {transaction.points >= 0
                                                    ? '+'
                                                    : ''}
                                                {transaction.points}
                                            </td>
                                            <td className="py-2 text-right font-mono text-slate-700">
                                                {transaction.balance_after}
                                            </td>
                                            <td className="py-2 whitespace-nowrap text-slate-500">
                                                {formatDateTime(
                                                    transaction.created_at,
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Top members</CardTitle>
                    <CardDescription>
                        Members with a balance, highest first.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {members.length === 0 ? (
                        <EmptyState
                            icon={Users}
                            title="No members have points yet"
                            description="Points are earned automatically when a member completes a sale."
                            className="py-6"
                        />
                    ) : (
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {members.map((member) => (
                                <div
                                    key={member.id}
                                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                                >
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm font-medium text-slate-800">
                                            {member.name}
                                        </span>
                                        <span className="block truncate font-mono text-xs text-slate-400">
                                            {member.phone ?? '—'}
                                        </span>
                                    </span>
                                    <span className="font-mono text-sm font-bold text-[#1e3a5f]">
                                        {member.loyalty_points.toLocaleString()}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                                <TrendingUp className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Adjust Points</DialogTitle>
                                <DialogDescription>
                                    Grant points with a positive number, or take
                                    them off with a negative one.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    <div className="grid gap-3">
                        <div>
                            <label
                                htmlFor="adjust_customer"
                                className="text-sm font-medium text-slate-700"
                            >
                                Member
                            </label>
                            <select
                                id="adjust_customer"
                                value={adjustForm.customer_id}
                                onChange={(event) =>
                                    setAdjustForm({
                                        ...adjustForm,
                                        customer_id: event.target.value,
                                    })
                                }
                                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="">Select a member</option>
                                {members.map((member) => (
                                    <option
                                        key={member.id}
                                        value={String(member.id)}
                                    >
                                        {member.name} ({member.loyalty_points}{' '}
                                        pts)
                                    </option>
                                ))}
                            </select>
                            {errors.customer_id && (
                                <p className="mt-1 text-xs text-red-600">
                                    {errors.customer_id}
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label
                                    htmlFor="adjust_type"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Type
                                </label>
                                <select
                                    id="adjust_type"
                                    value={adjustForm.type}
                                    onChange={(event) =>
                                        setAdjustForm({
                                            ...adjustForm,
                                            type: event.target.value,
                                        })
                                    }
                                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                                >
                                    <option value="adjust">
                                        Manual adjustment
                                    </option>
                                    <option value="expire">Expiry</option>
                                </select>
                            </div>
                            <div>
                                <label
                                    htmlFor="adjust_points"
                                    className="text-sm font-medium text-slate-700"
                                >
                                    Points
                                </label>
                                <input
                                    id="adjust_points"
                                    value={adjustForm.points}
                                    onChange={(event) =>
                                        setAdjustForm({
                                            ...adjustForm,
                                            points: event.target.value,
                                        })
                                    }
                                    placeholder="e.g. 50 or -50"
                                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 font-mono text-sm"
                                />
                                {errors.points && (
                                    <p className="mt-1 text-xs text-red-600">
                                        {errors.points}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div>
                            <label
                                htmlFor="adjust_note"
                                className="text-sm font-medium text-slate-700"
                            >
                                Note
                            </label>
                            <input
                                id="adjust_note"
                                value={adjustForm.note}
                                onChange={(event) =>
                                    setAdjustForm({
                                        ...adjustForm,
                                        note: event.target.value,
                                    })
                                }
                                placeholder="Why is this adjustment being made?"
                                className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setAdjustOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={busy}
                            onClick={submitAdjustment}
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            {busy ? 'Saving...' : 'Apply'}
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
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block text-xs text-slate-500">{label}</span>
                <span className="block truncate text-lg font-bold tracking-tight text-slate-900">
                    {value}
                </span>
            </span>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/loyalty' },
        { title: 'Loyalty', href: '/loyalty' },
        { title: 'Program Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
