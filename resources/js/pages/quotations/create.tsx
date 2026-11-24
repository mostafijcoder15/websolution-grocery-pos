import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { BreadcrumbItem } from '@/types/navigation';

type QuoteLine = {
    product_id: number;
    product_name: string;
    unit_id: number | null;
    unit_price: string;
    quantity: string;
    discount: string;
    discount_type: string;
    tax_rate: string;
};

type SearchHit = {
    id: number;
    name: string;
    sku?: string | null;
    code?: string | null;
    unit_id?: number | null;
    price?: string | number | null;
    selling_price?: string | number | null;
};

export default function Create({
    branches,
    warehouses,
    customers,
    initial,
    submitUrl = '/quotations',
    submitLabel = 'Create Quotation',
    title = 'New Quotation',
    backHref = '/quotations',
    backLabel = 'Back',
    method = 'post',
}: {
    branches: { id: number; name: string }[];
    warehouses: { id: number; name: string; branch_id: number }[];
    customers: { id: number; name: string; phone?: string | null }[];
    initial?: {
        branch_id?: number | null;
        warehouse_id?: number | null;
        customer_id?: number | null;
        quote_date?: string | null;
        valid_until?: string | null;
        reference?: string | null;
        note?: string | null;
        terms?: string | null;
        other_charges?: string | number | null;
        items?: {
            product_id: number;
            product_name?: string | null;
            unit_id?: number | null;
            quantity: string | number;
            unit_price: string | number;
            discount?: string | number | null;
            discount_type?: string | null;
            tax_rate?: string | number | null;
        }[];
    } | null;
    submitUrl?: string;
    submitLabel?: string;
    title?: string;
    backHref?: string;
    backLabel?: string;
    method?: 'post' | 'patch';
}) {
    const [branchId, setBranchId] = useState(
        initial?.branch_id
            ? String(initial.branch_id)
            : branches.length > 0
              ? String(branches[0].id)
              : '',
    );
    const [warehouseId, setWarehouseId] = useState(
        initial?.warehouse_id ? String(initial.warehouse_id) : '',
    );
    const [customerId, setCustomerId] = useState(
        initial?.customer_id ? String(initial.customer_id) : '',
    );
    const [quoteDate, setQuoteDate] = useState(
        initial?.quote_date
            ? String(initial.quote_date).slice(0, 10)
            : new Date().toISOString().slice(0, 10),
    );
    const [validUntil, setValidUntil] = useState(
        initial?.valid_until ? String(initial.valid_until).slice(0, 10) : '',
    );
    const [reference, setReference] = useState(initial?.reference ?? '');
    const [note, setNote] = useState(initial?.note ?? '');
    const [terms, setTerms] = useState(initial?.terms ?? '');
    const [otherCharges, setOtherCharges] = useState(
        initial?.other_charges ? String(initial.other_charges) : '',
    );
    const [query, setQuery] = useState('');
    const [hits, setHits] = useState<SearchHit[]>([]);
    const [lines, setLines] = useState<QuoteLine[]>(
        (initial?.items ?? []).map((item) => ({
            product_id: item.product_id,
            product_name: item.product_name ?? `#${item.product_id}`,
            unit_id: item.unit_id ?? null,
            unit_price: String(item.unit_price),
            quantity: String(item.quantity),
            discount: String(item.discount ?? '0'),
            discount_type: item.discount_type ?? 'fixed',
            tax_rate: String(item.tax_rate ?? '0'),
        })),
    );
    const [busy, setBusy] = useState(false);
    const timer = useRef<number | null>(null);

    useEffect(() => {
        if (timer.current) window.clearTimeout(timer.current);
        if (query.trim().length < 1) {
            setHits([]);
            return;
        }
        timer.current = window.setTimeout(() => {
            const params = new URLSearchParams({
                q: query.trim(),
                ...(branchId ? { branch_id: branchId } : {}),
            });
            fetch(`/pos/products/search?${params.toString()}`, {
                headers: { Accept: 'application/json' },
            })
                .then((response) => response.json())
                .then((payload) => setHits(payload.data ?? []))
                .catch(() => setHits([]));
        }, 300);
        return () => {
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, [query, branchId]);

    const addLine = (hit: SearchHit): void => {
        if (lines.some((line) => line.product_id === hit.id)) {
            toast.error('This product is already on the quotation.');
            return;
        }
        const price = hit.selling_price ?? hit.price ?? '0';
        setLines((prev) => [
            ...prev,
            {
                product_id: hit.id,
                product_name: hit.name,
                unit_id: hit.unit_id ?? null,
                unit_price: String(price),
                quantity: '1',
                discount: '0',
                discount_type: 'fixed',
                tax_rate: '0',
            },
        ]);
        setQuery('');
        setHits([]);
    };

    const submit = (): void => {
        if (lines.length === 0) {
            toast.error('Add at least one product.');
            return;
        }
        setBusy(true);
        const payload = {
            branch_id: branchId ? Number(branchId) : undefined,
            warehouse_id: warehouseId ? Number(warehouseId) : undefined,
            customer_id: customerId ? Number(customerId) : undefined,
            quote_date: quoteDate || undefined,
            valid_until: validUntil || undefined,
            reference: reference || undefined,
            note: note || undefined,
            terms: terms || undefined,
            other_charges: otherCharges || undefined,
            items: lines.map((line) => ({
                product_id: line.product_id,
                unit_id: line.unit_id,
                unit_price: line.unit_price,
                quantity: line.quantity,
                discount: line.discount,
                discount_type: line.discount_type,
                tax_rate: line.tax_rate,
            })),
        };
        const options = {
            preserveScroll: true,
            onError: (errors: Record<string, string>) =>
                toast.error(
                    Object.values(errors)[0] ?? 'Quotation could not be saved.',
                ),
            onFinish: () => setBusy(false),
        };
        if (method === 'patch') {
            router.patch(submitUrl, payload, options);
        } else {
            router.post(submitUrl, payload, options);
        }
    };

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Sales · Quotations
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                        {title}
                    </h1>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={backHref}>
                        <ArrowLeft className="size-4" />
                        {backLabel}
                    </Link>
                </Button>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle>Quote header</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Branch</span>
                        <select
                            value={branchId}
                            onChange={(event) =>
                                setBranchId(event.target.value)
                            }
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        >
                            {branches.map((branch) => (
                                <option key={branch.id} value={branch.id}>
                                    {branch.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Customer</span>
                        <select
                            value={customerId}
                            onChange={(event) =>
                                setCustomerId(event.target.value)
                            }
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        >
                            <option value="">Walk-in / none</option>
                            {customers.map((customer) => (
                                <option key={customer.id} value={customer.id}>
                                    {customer.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Quote date</span>
                        <DatePicker
                            id="quote-date"
                            value={quoteDate}
                            onChange={setQuoteDate}
                        />
                    </label>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Valid until</span>
                        <DatePicker
                            id="valid-until"
                            value={validUntil}
                            onChange={setValidUntil}
                            min={quoteDate === '' ? undefined : quoteDate}
                            placeholder="No expiry"
                        />
                    </label>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Warehouse</span>
                        <select
                            value={warehouseId}
                            onChange={(event) =>
                                setWarehouseId(event.target.value)
                            }
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                        >
                            <option value="">Default at conversion</option>
                            {warehouses.map((warehouse) => (
                                <option key={warehouse.id} value={warehouse.id}>
                                    {warehouse.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Reference</span>
                        <Input
                            value={reference}
                            onChange={(event) =>
                                setReference(event.target.value)
                            }
                            placeholder="PO / reference no."
                        />
                    </label>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Other charges</span>
                        <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={otherCharges}
                            onChange={(event) =>
                                setOtherCharges(event.target.value)
                            }
                            placeholder="0.00"
                        />
                    </label>
                    <div />
                    <label className="grid gap-1 text-sm sm:col-span-2">
                        <span className="font-medium">Note</span>
                        <Input
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Internal / delivery notes..."
                        />
                    </label>
                    <label className="grid gap-1 text-sm sm:col-span-2">
                        <span className="font-medium">Terms & conditions</span>
                        <Input
                            value={terms}
                            onChange={(event) => setTerms(event.target.value)}
                            placeholder="Payment terms, validity, warranty..."
                        />
                    </label>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Lines</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                    <div className="relative">
                        <Input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search products by name, code, SKU or barcode..."
                            className="h-9"
                        />
                        {hits.length > 0 && (
                            <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
                                {hits.map((hit) => (
                                    <li key={hit.id}>
                                        <button
                                            type="button"
                                            onClick={() => addLine(hit)}
                                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
                                        >
                                            <span className="font-medium">
                                                {hit.name}
                                                <code className="ml-2 text-xs text-slate-400">
                                                    {hit.sku ?? hit.code ?? ''}
                                                </code>
                                            </span>
                                            <Plus className="size-4 shrink-0 text-slate-400" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {lines.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500">
                            No lines yet — search and add products above.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-[#164e96] bg-[#1b5bb5] text-left text-xs text-white/85">
                                        <th className="py-2 pr-3 font-medium">
                                            Product
                                        </th>
                                        <th className="w-24 py-2 pr-3 text-right font-medium">
                                            Qty
                                        </th>
                                        <th className="w-28 py-2 pr-3 text-right font-medium">
                                            Unit Price
                                        </th>
                                        <th className="w-24 py-2 pr-3 text-right font-medium">
                                            Discount
                                        </th>
                                        <th className="w-24 py-2 pr-3 font-medium">
                                            Disc. Type
                                        </th>
                                        <th className="w-24 py-2 pr-3 text-right font-medium">
                                            Tax %
                                        </th>
                                        <th className="w-12 py-2" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {lines.map((line, index) => (
                                        <tr
                                            key={line.product_id}
                                            className="border-b border-slate-50 last:border-0"
                                        >
                                            <td className="py-2 pr-3 font-medium">
                                                {line.product_name}
                                            </td>
                                            {(
                                                [
                                                    ['quantity', '0.001'],
                                                    ['unit_price', '0.01'],
                                                    ['discount', '0.01'],
                                                    ['tax_rate', '0.01'],
                                                ] as const
                                            ).map(([field, step]) => (
                                                <td
                                                    key={field}
                                                    className="py-2 pr-3"
                                                >
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step={step}
                                                        value={line[field]}
                                                        onChange={(event) =>
                                                            setLines((prev) =>
                                                                prev.map(
                                                                    (
                                                                        entry,
                                                                        i,
                                                                    ) =>
                                                                        i ===
                                                                        index
                                                                            ? {
                                                                                  ...entry,
                                                                                  [field]:
                                                                                      event
                                                                                          .target
                                                                                          .value,
                                                                              }
                                                                            : entry,
                                                                ),
                                                            )
                                                        }
                                                        className="h-9 text-right font-mono"
                                                    />
                                                </td>
                                            ))}
                                            <td className="py-2 pr-3">
                                                <select
                                                    value={line.discount_type}
                                                    onChange={(event) =>
                                                        setLines((prev) =>
                                                            prev.map(
                                                                (entry, i) =>
                                                                    i === index
                                                                        ? {
                                                                              ...entry,
                                                                              discount_type:
                                                                                  event
                                                                                      .target
                                                                                      .value,
                                                                          }
                                                                        : entry,
                                                            ),
                                                        )
                                                    }
                                                    className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm"
                                                    aria-label="Discount type"
                                                >
                                                    <option value="fixed">
                                                        Fixed
                                                    </option>
                                                    <option value="percent">
                                                        %
                                                    </option>
                                                </select>
                                            </td>
                                            <td className="py-2">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() =>
                                                        setLines((prev) =>
                                                            prev.filter(
                                                                (_, i) =>
                                                                    i !== index,
                                                            ),
                                                        )
                                                    }
                                                    aria-label={`Remove ${line.product_name}`}
                                                >
                                                    <Trash2 className="size-4" />
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="flex justify-end">
                        <Button
                            disabled={busy || lines.length === 0}
                            onClick={submit}
                        >
                            {busy
                                ? 'Saving...'
                                : `${submitLabel} (${lines.length})`}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Quotations', href: '/quotations' },
        { title: 'New Quotation', href: '#' },
    ] satisfies BreadcrumbItem[],
};
