import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    ChevronDown,
    Search,
    UserPlus,
    UserRound,
    Users,
    X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fetchJson, firstValidationMessage } from '@/lib/pos-api';
import type { PosCustomer } from '@/types/pos';

function initial(name: string): string {
    return (name.trim().charAt(0) || '?').toUpperCase();
}

function dueOf(c: PosCustomer): number {
    return Number(c.current_balance ?? 0) || 0;
}

export default function PosCustomerSelector({
    customer,
    branchId,
    warehouseId,
    companyId,
    onSelect,
}: {
    customer: PosCustomer | null;
    branchId: number;
    warehouseId: number;
    companyId?: number | null;
    onSelect: (c: PosCustomer | null) => void;
}) {
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState('');
    const [results, setResults] = useState<PosCustomer[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeIdx, setActiveIdx] = useState(-1);
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [saving, setSaving] = useState(false);
    const searchRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!open || creating) return;
        const t = window.setTimeout(async () => {
            setLoading(true);
            try {
                const json = await fetchJson(
                    `/pos/customers/search?q=${encodeURIComponent(q)}&branch_id=${branchId}&warehouse_id=${warehouseId}${companyId ? `&company_id=${companyId}` : ''}`,
                );
                const list = (json.data ?? []) as PosCustomer[];
                setResults(list);
                setActiveIdx(list.length > 0 ? 0 : -1);
            } catch {
                setResults([]);
                setActiveIdx(-1);
            } finally {
                setLoading(false);
            }
        }, 250);
        return () => window.clearTimeout(t);
    }, [q, open, creating, branchId, warehouseId, companyId]);

    const choose = (c: PosCustomer | null) => {
        onSelect(c);
        setOpen(false);
        setCreating(false);
        setQ('');
    };

    const quickCreate = async () => {
        if (name.trim().length < 2) {
            toast.error('Customer name must be at least 2 characters.');
            return;
        }
        setSaving(true);
        try {
            const json = await fetchJson('/pos/customers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name.trim(),
                    phone: phone.trim() || null,
                    branch_id: branchId,
                    warehouse_id: warehouseId,
                    company_id: companyId ?? undefined,
                }),
            });
            onSelect(json.data as PosCustomer);
            setOpen(false);
            setCreating(false);
            setName('');
            setPhone('');
            setQ('');
            toast.success(`${(json.data as PosCustomer).name} registered`);
        } catch (e) {
            const err = e as { message?: string; json?: { message?: string } };
            toast.error(
                firstValidationMessage((err as { json?: unknown }).json) ??
                    err.json?.message ??
                    err.message ??
                    'Could not create customer',
            );
        } finally {
            setSaving(false);
        }
    };

    if (!open) {
        return (
            <div className="flex w-full items-center gap-2">
                <button
                    id="pos-customer-open"
                    type="button"
                    onClick={() => setOpen(true)}
                    className="hover:border-primary/40 flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 text-left shadow-sm transition hover:shadow"
                >
                    {customer ? (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#2f4f7a]/10 text-sm font-black text-[#2f4f7a]">
                            {initial(customer.name)}
                        </span>
                    ) : (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                            <UserRound className="size-4" />
                        </span>
                    )}
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-900">
                            {customer?.name ?? 'Walk-in Customer'}
                        </span>
                        <span className="block truncate text-[11px] text-slate-400">
                            {customer
                                ? `${customer.phone ?? 'No phone'} · Tap to change (F3)`
                                : 'Tap to search by name or phone (F3)'}
                        </span>
                    </span>
                    {customer && dueOf(customer) > 0 ? (
                        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 ring-1 ring-amber-200 ring-inset">
                            Due ৳{dueOf(customer).toFixed(2)}
                        </span>
                    ) : (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">
                            {customer ? 'No due' : 'Walk-in'}
                        </span>
                    )}
                    <ChevronDown className="size-4 shrink-0 text-slate-400" />
                </button>
                {customer && (
                    <>
                        {customer.credit_limit && (
                            <span className="hidden shrink-0 rounded-full bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-500 xl:block">
                                Limit ৳
                                {Number(customer.credit_limit).toFixed(0)}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={() => onSelect(null)}
                            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="Remove customer"
                            title="Back to walk-in"
                        >
                            <X className="size-4" />
                        </button>
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="border-primary/25 rounded-xl border bg-white p-2 shadow-2xl">
            <div className="flex items-center gap-2">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" />
                    <Input
                        ref={searchRef}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setActiveIdx((i) =>
                                    Math.min(i + 1, results.length - 1),
                                );
                            } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setActiveIdx((i) => Math.max(i - 1, -1));
                            } else if (e.key === 'Enter') {
                                e.preventDefault();
                                if (activeIdx === -1) choose(null);
                                else if (results[activeIdx])
                                    choose(results[activeIdx]);
                            }
                        }}
                        placeholder="Search customer by name or phone…"
                        className="h-10 rounded-lg pl-8"
                        autoFocus={!creating}
                    />
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                        setOpen(false);
                        setCreating(false);
                        setQ('');
                    }}
                    aria-label="Close customer search"
                >
                    <X className="size-4" />
                </Button>
            </div>

            {creating ? (
                <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3">
                    <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                        New customer
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="col-span-2">
                            <Label className="text-[11px]">Name *</Label>
                            <Input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Rahim Uddin"
                                className="h-9 bg-white"
                                autoFocus
                            />
                        </div>
                        <div className="col-span-2">
                            <Label className="text-[11px]">Phone</Label>
                            <Input
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="01XXXXXXXXX"
                                className="h-9 bg-white"
                                inputMode="tel"
                            />
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 flex-1"
                            onClick={() => setCreating(false)}
                        >
                            Back
                        </Button>
                        <Button
                            size="sm"
                            className="h-9 flex-1"
                            onClick={quickCreate}
                            disabled={saving}
                        >
                            {saving ? 'Saving…' : 'Save customer'}
                        </Button>
                    </div>
                </div>
            ) : (
                <>
                    <div className="mt-2 max-h-60 overflow-y-auto">
                        <button
                            type="button"
                            onMouseEnter={() => setActiveIdx(-1)}
                            onClick={() => choose(null)}
                            className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition ${activeIdx === -1 ? 'bg-primary/5' : 'hover:bg-slate-50'}`}
                        >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                <Users className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-bold text-slate-900">
                                    Walk-in Customer
                                </span>
                                <span className="block text-[11px] text-slate-400">
                                    No due tracking
                                </span>
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">
                                Cash
                            </span>
                        </button>
                        {loading && (
                            <p className="px-2 py-4 text-center text-xs text-slate-400">
                                Searching customers…
                            </p>
                        )}
                        {!loading &&
                            results.map((c, idx) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onMouseEnter={() => setActiveIdx(idx)}
                                    onClick={() => choose(c)}
                                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition ${idx === activeIdx ? 'bg-primary/5' : 'hover:bg-slate-50'}`}
                                >
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#2f4f7a]/10 text-sm font-black text-[#2f4f7a]">
                                        {initial(c.name)}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-bold text-slate-900">
                                            {c.name}
                                        </span>
                                        <span className="block truncate font-mono text-[11px] text-slate-400">
                                            {c.phone ?? 'No phone'}
                                        </span>
                                    </span>
                                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                                        <span
                                            className={`rounded-full px-2 py-px font-mono text-[11px] font-bold ring-1 ring-inset ${dueOf(c) > 0 ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}
                                        >
                                            {dueOf(c) > 0
                                                ? `Due ৳${dueOf(c).toFixed(2)}`
                                                : 'No due'}
                                        </span>
                                        {c.credit_limit && (
                                            <span className="font-mono text-[10px] text-slate-400">
                                                Limit ৳
                                                {Number(c.credit_limit).toFixed(
                                                    0,
                                                )}
                                            </span>
                                        )}
                                    </span>
                                </button>
                            ))}
                        {!loading &&
                            q.trim().length >= 1 &&
                            results.length === 0 && (
                                <p className="px-2 py-4 text-center text-xs text-slate-400">
                                    No customer found — create one below.
                                </p>
                            )}
                    </div>
                    <Button
                        size="sm"
                        className="mt-2 h-9 w-full font-bold"
                        onClick={() => {
                            setCreating(true);
                            setName(q);
                        }}
                    >
                        <UserPlus className="size-3.5" /> New customer
                    </Button>
                </>
            )}
        </div>
    );
}
