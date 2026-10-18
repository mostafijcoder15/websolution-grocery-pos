import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Building2,
    Coins,
    FileText,
    MoreHorizontal,
    Pencil,
    Power,
    Star,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { InfoItem } from '@/components/form-controls';
import { Badge } from '@/components/ui/badge';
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
import { StatusDot } from '@/components/ui/list-card';
import type { Currency, CurrencyUsage } from '@/types/currency';
import type { BreadcrumbItem } from '@/types/navigation';

type ConfirmAction = 'base' | 'status' | 'delete' | null;

function formatDateTime(value: string | null): string | null {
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

export default function Show({
    currency,
    usage,
    canManage,
}: {
    currency: Currency;
    usage: CurrencyUsage;
    canManage: boolean;
}) {
    const [confirm, setConfirm] = useState<ConfirmAction>(null);
    const [busy, setBusy] = useState(false);

    const closeConfirm = (): void => {
        if (!busy) {
            setConfirm(null);
        }
    };

    const runConfirm = (): void => {
        if (!confirm) {
            return;
        }
        setBusy(true);
        const done = (): void => {
            setBusy(false);
            setConfirm(null);
        };
        if (confirm === 'base') {
            router.patch(`/admin/currencies/${currency.id}/set-base`, undefined, {
                preserveScroll: true,
                onFinish: done,
            });
        } else if (confirm === 'status') {
            router.patch(
                `/admin/currencies/${currency.id}/status`,
                { is_active: !currency.is_active },
                { preserveScroll: true, onFinish: done },
            );
        } else {
            router.delete(`/admin/currencies/${currency.id}`, {
                onError: (errors: Record<string, string>) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'Unable to complete the request. Please try again.',
                    );
                },
                onFinish: done,
            });
        }
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-xl font-bold text-[#1e3a5f]">
                        {currency.symbol ?? currency.code.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Currency Management
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {currency.name}
                            </h1>
                            <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                                {currency.code}
                            </code>
                            {currency.is_base && (
                                <Badge variant="outline">
                                    <Star className="size-3" />
                                    Base
                                </Badge>
                            )}
                            <StatusDot
                                dotClassName={
                                    currency.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    currency.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {currency.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            Global currency master data used across the Grocery
                            POS system.
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/admin/currencies">
                            <ArrowLeft className="size-4" />
                            Back to Currencies
                        </Link>
                    </Button>
                    {canManage && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            asChild
                        >
                            <Link
                                href={`/admin/currencies/${currency.id}/edit`}
                            >
                                <Pencil className="size-4" />
                                Edit Currency
                            </Link>
                        </Button>
                    )}
                    {canManage && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${currency.code}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {!currency.is_base && (
                                    <DropdownMenuItem
                                        onClick={() => setConfirm('base')}
                                    >
                                        <Star className="size-4" />
                                        Set as base
                                    </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                    onClick={() => setConfirm('status')}
                                >
                                    <Power className="size-4" />
                                    {currency.is_active
                                        ? 'Deactivate'
                                        : 'Activate'}
                                </DropdownMenuItem>
                                {!currency.is_base && (
                                    <DropdownMenuItem
                                        onClick={() => setConfirm('delete')}
                                    >
                                        <Trash2 className="size-4 text-red-500" />
                                        <span className="text-red-600">
                                            Delete
                                        </span>
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <section
                aria-label="Currency summary"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
                <SummaryCard label="Currency Code" value={currency.code} mono />
                <SummaryCard label="Currency Name" value={currency.name} />
                <SummaryCard
                    label="Symbol"
                    value={currency.symbol ?? '—'}
                />
                <SummaryCard
                    label="Decimal Places"
                    value={String(currency.decimal_places)}
                />
            </section>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Coins className="size-4 text-[#1e3a5f]" />
                                Currency Information
                            </CardTitle>
                            <CardDescription>
                                Master data for this global currency.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Currency Code"
                                value={currency.code}
                                mono
                            />
                            <InfoItem
                                label="Currency Name"
                                value={currency.name}
                            />
                            <InfoItem
                                label="Symbol"
                                value={currency.symbol}
                            />
                            <InfoItem
                                label="Decimal Places"
                                value={String(currency.decimal_places)}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Building2 className="size-4 text-[#1e3a5f]" />
                                Usage Information
                            </CardTitle>
                            <CardDescription>
                                Records currently using this currency.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {usage.companies === 0 &&
                            usage.documents === 0 ? (
                                <p className="text-sm text-slate-400">
                                    Not used by any records yet.
                                </p>
                            ) : (
                                <div className="grid gap-5 sm:grid-cols-2">
                                    <InfoItem
                                        label="Used by Companies"
                                        value={String(usage.companies)}
                                    />
                                    <InfoItem
                                        label="Used by Documents"
                                        value={String(usage.documents)}
                                    />
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <FileText className="size-4 text-[#1e3a5f]" />
                                Currency Settings
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Base Currency"
                                value={currency.is_base ? 'Yes' : 'No'}
                            />
                            <InfoItem
                                label="Status"
                                value={
                                    currency.is_active ? 'Active' : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Created"
                                value={formatDateTime(currency.created_at)}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={confirm !== null} onOpenChange={closeConfirm}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>
                                    {confirm === 'base' && 'Set Base Currency?'}
                                    {confirm === 'status' &&
                                        (currency.is_active
                                            ? 'Deactivate Currency?'
                                            : 'Activate Currency?')}
                                    {confirm === 'delete' && 'Delete Currency?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {confirm === 'base' &&
                                        'This will replace the current base currency across the system.'}
                                    {confirm === 'status' &&
                                        (currency.is_active
                                            ? 'This currency will no longer be available for normal selection.'
                                            : 'This currency will become available for normal operations.')}
                                    {confirm === 'delete' &&
                                        `Are you sure you want to delete ${currency.code}? This cannot be undone.`}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={closeConfirm}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={busy}
                            variant={
                                confirm === 'delete' ? 'destructive' : 'default'
                            }
                            onClick={runConfirm}
                            className={
                                confirm === 'delete'
                                    ? undefined
                                    : 'bg-[#1e3a5f] text-white hover:bg-[#17304f]'
                            }
                        >
                            {confirm === 'base' && 'Set as Base Currency'}
                            {confirm === 'status' &&
                                (currency.is_active
                                    ? 'Deactivate'
                                    : 'Activate')}
                            {confirm === 'delete' && 'Delete Currency'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function SummaryCard({
    label,
    value,
    mono,
}: {
    label: string;
    value: string;
    mono?: boolean;
}) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <p className="text-xs text-slate-500">{label}</p>
            <p
                className={
                    mono
                        ? 'mt-0.5 font-mono text-lg font-bold tracking-tight text-slate-900'
                        : 'mt-0.5 truncate text-lg font-bold tracking-tight text-slate-900'
                }
            >
                {value}
            </p>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Currencies', href: '/admin/currencies' },
        { title: 'Currency Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
