import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    ClipboardCheck,
    MoreHorizontal,
    Printer,
    Send,
    Undo2,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/list-card';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    StockTake,
    StockTakeItem,
    StockTakeSummary,
} from '@/types/stock-take';
import { takeNo } from '@/types/stock-take';

function formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

function formatDateTime(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

function statusState(status: string): {
    dot: string;
    text: string;
    label: string;
} {
    if (status === 'approved')
        return {
            dot: 'bg-emerald-500',
            text: 'text-emerald-700',
            label: 'Approved',
        };
    if (status === 'cancelled')
        return {
            dot: 'bg-slate-400',
            text: 'text-slate-600',
            label: 'Cancelled',
        };
    if (status === 'pending_approval')
        return {
            dot: 'bg-blue-500',
            text: 'text-blue-700',
            label: 'Pending Approval',
        };
    return {
        dot: 'bg-amber-500',
        text: 'text-amber-700',
        label: 'In Progress',
    };
}

function lineState(item: StockTakeItem): {
    label: string;
    className: string;
} {
    if (item.physical_quantity === null)
        return {
            label: 'Not counted',
            className: 'bg-slate-100 text-slate-500',
        };
    const diff = Number(item.difference ?? 0);
    if (diff === 0)
        return { label: 'Matched', className: 'bg-slate-100 text-slate-600' };
    if (diff > 0)
        return {
            label: 'Surplus',
            className: 'bg-emerald-50 text-emerald-700',
        };
    return { label: 'Shortage', className: 'bg-red-50 text-red-700' };
}

function money(value: string | number | null | undefined): string {
    return Number(value ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function SummaryCard({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block font-mono text-lg font-bold text-slate-900">
                {value}
            </span>
        </div>
    );
}

type ReviewFilter = 'all' | 'not_counted' | 'matched' | 'shortage' | 'surplus';

export default function Show({
    take,
    summary,
    canCount,
    canSubmit,
    canApprove,
    canCancel,
    canDelete,
}: {
    take: StockTake;
    summary: StockTakeSummary;
    canCount: boolean;
    canSubmit: boolean;
    canApprove: boolean;
    canCancel: boolean;
    canDelete: boolean;
}) {
    const items = take.items ?? [];
    const [counts, setCounts] = useState<Record<number, string>>(() =>
        Object.fromEntries(
            items
                .filter((item) => item.physical_quantity !== null)
                .map((item) => [item.id, String(item.physical_quantity)]),
        ),
    );
    const [review, setReview] = useState<ReviewFilter>('all');
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [showApproveDialog, setShowApproveDialog] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [dialogError, setDialogError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const state = statusState(take.status);
    const cancelled = take.status === 'cancelled';

    const liveDiff = (system: string | number, physical: string): number =>
        physical.trim() === '' || Number.isNaN(Number(physical))
            ? 0
            : Number(physical) - Number(system);

    const visible = items.filter((item) => {
        if (review === 'all') return true;
        if (review === 'not_counted') return item.physical_quantity === null;
        const diff = Number(item.difference ?? 0);
        if (review === 'matched')
            return item.physical_quantity !== null && diff === 0;
        if (review === 'shortage') return diff < 0;
        return diff > 0;
    });

    const progress =
        summary.lines === 0
            ? 0
            : Math.round((summary.counted / summary.lines) * 100);

    const runAction = (
        method: 'patch' | 'post' | 'delete',
        url: string,
        payload:
            | { items?: { take_item_id: number; physical_quantity: string }[] }
            | { reason?: string | null },
        success: string,
    ): void => {
        setBusy(true);
        setDialogError(null);
        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setShowDeleteDialog(false);
                setShowCancelDialog(false);
                setShowApproveDialog(false);
                setCancelReason('');
                setBusy(false);
                toast.success(success);
            },
            onError: (errors: Record<string, string>) => {
                setBusy(false);
                const message =
                    (Object.values(errors)[0] as string | undefined) ??
                    'Action could not be completed.';
                setDialogError(message);
                toast.error(message);
            },
        };
        if (method === 'patch') router.patch(url, payload, options);
        else if (method === 'delete') router.delete(url, options);
        else router.post(url, payload, options);
    };

    const saveCounts = (): void => {
        const payload = items
            .filter(
                (item) =>
                    counts[item.id] !== undefined && counts[item.id] !== '',
            )
            .map((item) => ({
                take_item_id: item.id,
                physical_quantity: counts[item.id],
            }));
        if (payload.length === 0) {
            toast.error('Enter at least one counted quantity.');
            return;
        }
        runAction(
            'post',
            `/inventory/stock-takes/${take.id}/count`,
            { items: payload },
            'Counts recorded.',
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6 print:max-w-none print:p-0">
            <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <ClipboardCheck className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Stock Takes
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">
                                {takeNo(take)}
                            </h1>
                            <StatusDot
                                dotClassName={state.dot}
                                textClassName={state.text}
                            >
                                {state.label}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {take.warehouse?.name} · {take.branch?.name} ·
                            Started {formatDateTime(take.started_at)}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/inventory/stock-takes">
                            <ArrowLeft className="size-4" /> Back
                        </Link>
                    </Button>
                    {canSubmit && (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                                runAction(
                                    'patch',
                                    `/inventory/stock-takes/${take.id}/submit`,
                                    {},
                                    'Submitted for approval.',
                                )
                            }
                            className="h-9"
                        >
                            <Send className="size-4" /> Submit for Approval
                        </Button>
                    )}
                    {canApprove && (
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                                setDialogError(null);
                                setShowApproveDialog(true);
                            }}
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <CheckCircle2 className="size-4" /> Approve & Apply
                        </Button>
                    )}
                    {canCancel && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-9"
                            onClick={() => {
                                setDialogError(null);
                                setCancelReason('');
                                setShowCancelDialog(true);
                            }}
                        >
                            <Undo2 className="size-4" /> Cancel
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-9"
                        onClick={() => window.print()}
                    >
                        <Printer className="size-4" /> Print
                    </Button>
                    {canDelete && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${takeNo(take)}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onClick={() => {
                                        setDialogError(null);
                                        setShowDeleteDialog(true);
                                    }}
                                    className="text-red-600 focus:text-red-600"
                                >
                                    Delete take
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <div className="hidden print:block">
                <h1 className="text-xl font-bold">Stock Take {takeNo(take)}</h1>
                <p className="text-sm text-slate-600">
                    {take.company?.name ?? ''} · {take.branch?.name ?? ''} ·{' '}
                    {take.warehouse?.name ?? ''} · {formatDate(take.take_date)}
                </p>
            </div>

            {cancelled && (
                <p className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700 print:hidden">
                    This stock take was cancelled
                    {take.cancelledBy?.name
                        ? ` by ${take.cancelledBy.name}`
                        : ''}
                    {take.cancel_reason ? ` — ${take.cancel_reason}` : ''}. No
                    inventory was changed.
                </p>
            )}

            <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
                <SummaryCard
                    label="Total Lines"
                    value={String(summary.lines)}
                />
                <SummaryCard
                    label={`Counted (${progress}%)`}
                    value={`${summary.counted} / ${summary.lines}`}
                />
                <SummaryCard label="Matched" value={String(summary.matched)} />
                <SummaryCard
                    label="Shortage"
                    value={String(summary.shortage)}
                />
                <SummaryCard label="Surplus" value={String(summary.surplus)} />
                <SummaryCard
                    label="Short / Surplus Value"
                    value={`${money(summary.shortage_value)} / ${money(summary.surplus_value)}`}
                />
            </section>

            <div
                className="h-1.5 overflow-hidden rounded-full bg-slate-200 print:hidden"
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <div
                    className="h-full rounded-full bg-[#1e3a5f]"
                    style={{ width: `${progress}%` }}
                />
            </div>

            <Card className="overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2 print:hidden">
                    <p className="text-xs font-semibold tracking-[0.12em] text-slate-400 uppercase">
                        Count Sheet
                    </p>
                    <div className="flex gap-1">
                        {(
                            [
                                ['all', 'All'],
                                ['not_counted', 'Not counted'],
                                ['matched', 'Matched'],
                                ['shortage', 'Shortage'],
                                ['surplus', 'Surplus'],
                            ] as [ReviewFilter, string][]
                        ).map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setReview(value)}
                                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                    review === value
                                        ? 'bg-[#1b5bb5] text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-[#1b5bb5] text-left text-[11px] font-semibold tracking-[0.08em] text-white uppercase">
                                <th className="w-10 px-3 py-2.5 font-semibold">
                                    #
                                </th>
                                <th className="min-w-48 px-3 py-2.5 font-semibold">
                                    Product
                                </th>
                                <th className="min-w-28 px-3 py-2.5 font-semibold">
                                    Batch
                                </th>
                                <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                    System
                                </th>
                                <th className="w-36 px-3 py-2.5 text-right font-semibold">
                                    {canCount ? 'Physical *' : 'Physical'}
                                </th>
                                <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                    Diff
                                </th>
                                <th className="w-28 px-3 py-2.5 font-semibold">
                                    Status
                                </th>
                                <th className="w-28 px-3 py-2.5 text-right font-semibold">
                                    Value
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={8}
                                        className="px-5 py-14 text-center"
                                    >
                                        <EmptyState
                                            icon={ClipboardCheck}
                                            title={
                                                items.length === 0
                                                    ? 'No lines'
                                                    : 'No lines in this view'
                                            }
                                            description={
                                                items.length === 0
                                                    ? 'This take has no count lines.'
                                                    : 'Try a different review filter.'
                                            }
                                            className="py-0"
                                        />
                                    </td>
                                </tr>
                            ) : (
                                visible.map((item, index) => {
                                    const draft =
                                        counts[item.id] ??
                                        (item.physical_quantity !== null
                                            ? String(item.physical_quantity)
                                            : '');
                                    const diff =
                                        draft === ''
                                            ? Number(item.difference ?? 0)
                                            : liveDiff(
                                                  item.system_quantity,
                                                  draft,
                                              );
                                    const st = lineState({
                                        ...item,
                                        physical_quantity:
                                            draft === ''
                                                ? null
                                                : item.physical_quantity,
                                        difference: diff,
                                    });
                                    return (
                                        <tr
                                            key={item.id}
                                            className="border-t border-slate-100 bg-white transition-colors first:border-t-0 hover:bg-slate-50/70"
                                        >
                                            <td className="px-3 py-2 align-middle">
                                                <span className="inline-flex size-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                                                    {index + 1}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2 align-middle">
                                                <span className="font-medium text-slate-900">
                                                    {item.product?.name ??
                                                        `#${item.product_id}`}
                                                </span>
                                                {item.product?.code && (
                                                    <code className="block text-xs text-slate-400">
                                                        {item.product.code}
                                                        {item.product.sku
                                                            ? ` · ${item.product.sku}`
                                                            : ''}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="px-3 py-2 align-middle font-mono text-xs">
                                                {item.batch?.batch_no ?? '—'}
                                            </td>
                                            <td className="px-3 py-2 text-right align-middle font-mono text-slate-500">
                                                {String(item.system_quantity)}
                                            </td>
                                            <td className="px-3 py-2 align-middle">
                                                {canCount ? (
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step="0.001"
                                                        value={draft}
                                                        inputMode="decimal"
                                                        placeholder="0"
                                                        aria-label={`Physical count for ${item.product?.name ?? item.id}`}
                                                        onChange={(event) =>
                                                            setCounts(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    [item.id]:
                                                                        event
                                                                            .target
                                                                            .value,
                                                                }),
                                                            )
                                                        }
                                                        className="h-9 text-right font-mono"
                                                    />
                                                ) : (
                                                    <span className="block text-right font-mono">
                                                        {item.physical_quantity !==
                                                        null
                                                            ? String(
                                                                  item.physical_quantity,
                                                              )
                                                            : '—'}
                                                    </span>
                                                )}
                                            </td>
                                            <td
                                                className={`px-3 py-2 text-right align-middle font-mono font-medium ${diff > 0 ? 'text-emerald-700' : diff < 0 ? 'text-red-600' : 'text-slate-400'}`}
                                            >
                                                {diff > 0
                                                    ? `+${diff.toLocaleString('en-US', { maximumFractionDigits: 3 })}`
                                                    : diff.toLocaleString(
                                                          'en-US',
                                                          {
                                                              maximumFractionDigits: 3,
                                                          },
                                                      )}
                                            </td>
                                            <td className="px-3 py-2 align-middle">
                                                <span
                                                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${st.className}`}
                                                >
                                                    {st.label}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2 text-right align-middle font-mono">
                                                {money(item.difference_value)}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
                {canCount && items.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 print:hidden">
                        <p className="text-sm text-slate-500">
                            System quantities are frozen at take start — only
                            physical counts are editable. Empty means not
                            counted.
                        </p>
                        <Button
                            onClick={saveCounts}
                            disabled={busy}
                            className="h-9 bg-[#1b5bb5] text-white shadow-xs hover:bg-[#164e96]"
                        >
                            {busy ? 'Saving...' : 'Save Counts'}
                        </Button>
                    </div>
                )}
                {dialogError && (
                    <p
                        role="alert"
                        className="border-t border-slate-200 px-4 py-2 text-xs text-red-600 print:hidden"
                    >
                        {dialogError}
                    </p>
                )}
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>Timeline</CardTitle>
                        <CardDescription>
                            Every stage with who and when.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ol className="text-sm">
                            <li className="flex gap-3">
                                <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-emerald-500" />
                                <span className="pb-3">
                                    <span className="block font-medium text-slate-900">
                                        Created
                                    </span>
                                    <span className="block text-xs text-slate-500">
                                        {take.startedBy?.name ??
                                            take.started_by_user?.name ??
                                            ''}{' '}
                                        · {formatDateTime(take.started_at)}
                                    </span>
                                </span>
                            </li>
                            <li className="flex gap-3">
                                <span
                                    className={`mt-1.5 size-2.5 shrink-0 rounded-full ${take.status === 'in_progress' ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                />
                                <span className="pb-3">
                                    <span className="block font-medium text-slate-900">
                                        Counting
                                        {take.status === 'in_progress' &&
                                            ` (${progress}%)`}
                                    </span>
                                    <span className="block text-xs text-slate-500">
                                        {summary.counted} of {summary.lines}{' '}
                                        lines counted
                                    </span>
                                </span>
                            </li>
                            <li className="flex gap-3">
                                <span
                                    className={`mt-1.5 size-2.5 shrink-0 rounded-full ${take.status === 'pending_approval' ? 'bg-blue-500' : take.status === 'approved' ? 'bg-emerald-500' : 'bg-slate-200'}`}
                                />
                                <span className="pb-3">
                                    <span className="block font-medium text-slate-900">
                                        Submitted & Applied
                                    </span>
                                    <span className="block text-xs text-slate-500">
                                        {take.approver?.name
                                            ? `${take.approver.name} · ${formatDateTime(take.approved_at)}`
                                            : take.status === 'approved'
                                              ? formatDateTime(take.approved_at)
                                              : 'Awaiting approval'}
                                    </span>
                                </span>
                            </li>
                            {cancelled && (
                                <li className="flex gap-3">
                                    <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-slate-400" />
                                    <span>
                                        <span className="block font-medium text-slate-900">
                                            Cancelled
                                        </span>
                                        <span className="block text-xs text-slate-500">
                                            {take.cancelledBy?.name ?? ''}{' '}
                                            {take.cancel_reason
                                                ? `— ${take.cancel_reason}`
                                                : ''}
                                        </span>
                                    </span>
                                </li>
                            )}
                        </ol>
                    </CardContent>
                </Card>
                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Take Info</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <InfoItem label="Status" value={state.label} />
                            <InfoItem
                                label="Take Date"
                                value={formatDate(take.take_date)}
                            />
                            <InfoItem
                                label="Warehouse"
                                value={take.warehouse?.name}
                            />
                            <InfoItem
                                label="Branch"
                                value={take.branch?.name}
                            />
                            <InfoItem
                                label="Started By"
                                value={
                                    take.startedBy?.name ??
                                    take.started_by_user?.name
                                }
                            />
                            <InfoItem
                                label="Started At"
                                value={formatDateTime(take.started_at)}
                            />
                            <InfoItem
                                label="Approved By"
                                value={take.approver?.name}
                            />
                            <InfoItem
                                label="Approved At"
                                value={formatDateTime(take.approved_at)}
                            />
                            <InfoItem
                                label="Cancelled By"
                                value={take.cancelledBy?.name}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <div className="hidden text-sm text-slate-600 print:block">
                <p>
                    Counted by: .............................. Checked by:
                    ..............................
                </p>
                <p className="mt-2">
                    Signature: .............................. Date:
                    ..............................
                </p>
            </div>

            <Dialog
                open={showApproveDialog}
                onOpenChange={setShowApproveDialog}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Approve and apply variances?</DialogTitle>
                        <DialogDescription>
                            {summary.shortage} shortage and {summary.surplus}{' '}
                            surplus line(s) will update inventory through stock
                            adjustments. Live stock is re-checked first — lines
                            that changed since the count are rejected.
                        </DialogDescription>
                    </DialogHeader>
                    {dialogError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {dialogError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowApproveDialog(false)}
                            disabled={busy}
                        >
                            Review More
                        </Button>
                        <Button
                            disabled={busy}
                            onClick={() =>
                                runAction(
                                    'patch',
                                    `/inventory/stock-takes/${take.id}/approve`,
                                    {},
                                    'Variances applied to stock.',
                                )
                            }
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            {busy ? 'Applying...' : 'Approve & Apply'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Cancel this stock take?</DialogTitle>
                        <DialogDescription>
                            Counting stops here and no inventory is changed.
                            History is preserved.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="cancel-reason">Reason (optional)</Label>
                        <Input
                            id="cancel-reason"
                            value={cancelReason}
                            onChange={(event) =>
                                setCancelReason(event.target.value)
                            }
                            placeholder="e.g. wrong warehouse scope"
                            maxLength={2000}
                        />
                    </div>
                    {dialogError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {dialogError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowCancelDialog(false)}
                            disabled={busy}
                        >
                            Keep Take
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() =>
                                runAction(
                                    'patch',
                                    `/inventory/stock-takes/${take.id}/cancel`,
                                    { reason: cancelReason || null },
                                    'Take cancelled.',
                                )
                            }
                            disabled={busy}
                        >
                            {busy ? 'Cancelling...' : 'Cancel Take'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={showDeleteDialog}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setShowDeleteDialog(false);
                        setDialogError(null);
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
                                <DialogTitle>Delete Stock Take?</DialogTitle>
                                <DialogDescription>
                                    {takeNo(take)} and its counts will be
                                    removed. Nothing was applied to stock unless
                                    already approved.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    {dialogError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                            {dialogError}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                                setShowDeleteDialog(false);
                                setDialogError(null);
                            }}
                        >
                            Keep
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={() =>
                                runAction(
                                    'delete',
                                    `/inventory/stock-takes/${take.id}`,
                                    {},
                                    'Take deleted.',
                                )
                            }
                        >
                            {busy ? 'Deleting...' : 'Delete Take'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Takes', href: '/inventory/stock-takes' },
        { title: 'Take Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
