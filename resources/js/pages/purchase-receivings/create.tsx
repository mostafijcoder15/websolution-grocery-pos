import { Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, PackageCheck } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { DatePicker } from '@/components/date-picker';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    ReceivablePurchase,
    ReceivablePurchaseOption,
} from '@/types/purchase-receiving';
import type { WarehouseOption } from '@/types/purchase';

type Row = {
    purchase_item_id: number;
    received_quantity: string;
    unit_cost: string;
    batch_no: string;
    manufacturing_date: string;
    expiry_date: string;
    storage_location: string;
};

export default function Create({
    purchaseOptions,
    warehouseOptions,
    preselectedPurchase,
    preselectedPurchaseId,
}: {
    purchaseOptions: ReceivablePurchaseOption[];
    warehouseOptions: WarehouseOption[];
    preselectedPurchase: ReceivablePurchase | null;
    preselectedPurchaseId: number | null;
}) {
    const [purchaseId, setPurchaseId] = useState<string>(
        preselectedPurchaseId ? String(preselectedPurchaseId) : '',
    );
    // One key per form mount: retries of the same payload are deduplicated
    // server-side instead of receiving stock twice.
    const idempotencyKey = useRef(
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    const [purchase, setPurchase] = useState<ReceivablePurchase | null>(
        preselectedPurchase,
    );
    const [loadingPurchase, setLoadingPurchase] = useState(false);

    const initialRows = useMemo<Row[]>(() => {
        if (!preselectedPurchase) return [];
        return preselectedPurchase.items.map((item) => ({
            purchase_item_id: item.id,
            received_quantity: String(
                Number(item.quantity) - Number(item.received_quantity ?? 0),
            ),
            unit_cost: String(item.unit_cost ?? ''),
            batch_no: '',
            manufacturing_date: item.manufacturing_date
                ? String(item.manufacturing_date).slice(0, 10)
                : '',
            expiry_date: item.expiry_date
                ? String(item.expiry_date).slice(0, 10)
                : '',
            storage_location: '',
        }));
    }, [preselectedPurchase]);

    const { data, setData, post, processing, errors } = useForm<{
        purchase_id: string;
        warehouse_id: string;
        received_date: string;
        note: string;
        items: Row[];
    }>({
        purchase_id: preselectedPurchaseId ? String(preselectedPurchaseId) : '',
        warehouse_id: preselectedPurchase
            ? String(preselectedPurchase.warehouse_id)
            : '',
        received_date: new Date().toISOString().slice(0, 10),
        note: '',
        items: initialRows,
    });

    const pickPurchase = (id: string) => {
        setPurchaseId(id);
        setData('purchase_id', id);
        if (!id) {
            setPurchase(null);
            setData('items', []);
            return;
        }
        const option = purchaseOptions.find((entry) => String(entry.id) === id);
        if (option) {
            setData('warehouse_id', String(option.warehouse_id));
        }
        setLoadingPurchase(true);
        router.get(
            '/purchase-receivings/create',
            { purchase_id: id },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ['preselectedPurchase', 'preselectedPurchaseId'],
                onSuccess: (page) => {
                    const next = (
                        page.props as unknown as {
                            preselectedPurchase: ReceivablePurchase | null;
                        }
                    ).preselectedPurchase;
                    setPurchase(next);
                    setData(
                        'items',
                        (next?.items ?? []).map((item) => ({
                            purchase_item_id: item.id,
                            received_quantity: String(
                                Number(item.quantity) -
                                    Number(item.received_quantity ?? 0),
                            ),
                            unit_cost: String(item.unit_cost ?? ''),
                            batch_no: '',
                            manufacturing_date: item.manufacturing_date
                                ? String(item.manufacturing_date).slice(0, 10)
                                : '',
                            expiry_date: item.expiry_date
                                ? String(item.expiry_date).slice(0, 10)
                                : '',
                            storage_location: '',
                        })),
                    );
                },
                onFinish: () => setLoadingPurchase(false),
            },
        );
    };

    const updateRow = (index: number, patch: Partial<Row>) => {
        const next = [...data.items];
        next[index] = { ...next[index], ...patch };
        setData('items', next);
    };

    const submit = () => {
        post('/purchase-receivings', {
            preserveScroll: true,
            headers: { 'X-Idempotency-Key': idempotencyKey.current },
            onError: (formErrors) =>
                toast.error(
                    (Object.values(formErrors)[0] as string | undefined) ??
                        'Receiving could not be saved.',
                ),
        });
    };

    const warehousesForPurchase = purchase
        ? warehouseOptions.filter(
              (warehouse) => warehouse.branch_id === purchase.branch_id,
          )
        : warehouseOptions;

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <PackageCheck className="size-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Purchases · Goods Receiving
                        </p>
                        <h1 className="text-xl font-bold text-slate-900">
                            Receive Goods
                        </h1>
                        <p className="text-sm text-slate-500">
                            Partial receiving is supported. Batches and stock
                            update automatically.
                        </p>
                    </div>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/purchase-receivings">
                        <ArrowLeft className="size-4" /> Back
                    </Link>
                </Button>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle>Receiving Details</CardTitle>
                    <CardDescription>
                        Select a purchase with remaining quantities.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label
                            htmlFor="purchase"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Purchase
                        </label>
                        <select
                            id="purchase"
                            value={purchaseId}
                            onChange={(event) =>
                                pickPurchase(event.target.value)
                            }
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">Select purchase...</option>
                            {purchaseOptions.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.purchase_no} ·{' '}
                                    {option.supplier_name ?? '—'} · remain{' '}
                                    {option.remaining}
                                </option>
                            ))}
                        </select>
                        {errors.purchase_id && (
                            <p className="mt-1 text-xs text-red-600">
                                {errors.purchase_id}
                            </p>
                        )}
                    </div>
                    <div>
                        <label
                            htmlFor="warehouse"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Warehouse
                        </label>
                        <select
                            id="warehouse"
                            value={data.warehouse_id}
                            onChange={(event) =>
                                setData('warehouse_id', event.target.value)
                            }
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">Same as purchase</option>
                            {warehousesForPurchase.map((warehouse) => (
                                <option key={warehouse.id} value={warehouse.id}>
                                    {warehouse.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label
                            htmlFor="received-date"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Received Date
                        </label>
                        <DatePicker
                            id="received-date"
                            name="received_date"
                            value={data.received_date}
                            max={new Date().toISOString().slice(0, 10)}
                            onChange={(value) =>
                                setData('received_date', value)
                            }
                            ariaInvalid={!!errors.received_date}
                        />
                        {errors.received_date && (
                            <p className="mt-1 text-xs text-red-600">
                                {errors.received_date}
                            </p>
                        )}
                    </div>
                    <div>
                        <label
                            htmlFor="note"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Note
                        </label>
                        <Input
                            id="note"
                            value={data.note}
                            maxLength={2000}
                            placeholder="Optional note"
                            onChange={(event) =>
                                setData('note', event.target.value)
                            }
                            className="h-9"
                        />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Items to Receive</CardTitle>
                    <CardDescription>
                        {purchase
                            ? `${purchase.purchase_no} · ${purchase.items.length} purchase lines`
                            : 'Select a purchase to load its remaining lines.'}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {loadingPurchase ? (
                        <p className="py-6 text-center text-sm text-slate-500">
                            Loading purchase lines...
                        </p>
                    ) : !purchase || purchase.items.length === 0 ? (
                        <EmptyState
                            icon={PackageCheck}
                            title="No purchase selected"
                            description="Choose a purchase invoice with outstanding quantities."
                            className="py-6"
                        />
                    ) : (
                        <div className="grid gap-4">
                            {purchase.items.map((item, index) => {
                                const row = data.items[index];
                                const remaining =
                                    Number(item.quantity) -
                                    Number(item.received_quantity ?? 0);
                                if (!row) return null;
                                return (
                                    <div
                                        key={item.id}
                                        className="grid gap-3 rounded-xl border border-slate-100 p-3"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="text-sm font-medium text-slate-900">
                                                {item.product?.name ??
                                                    `#${item.product_id}`}
                                                <span className="ml-2 font-mono text-xs text-slate-400">
                                                    {item.product?.code ?? ''}
                                                </span>
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                Ordered {String(item.quantity)}{' '}
                                                · Received{' '}
                                                {String(
                                                    item.received_quantity ?? 0,
                                                )}{' '}
                                                · Remain {remaining}
                                            </p>
                                        </div>
                                        <div className="grid gap-3 sm:grid-cols-3">
                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-slate-600">
                                                    Qty to Receive
                                                </label>
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    step="0.001"
                                                    value={
                                                        row.received_quantity
                                                    }
                                                    onChange={(event) =>
                                                        updateRow(index, {
                                                            received_quantity:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-slate-600">
                                                    Unit Cost
                                                </label>
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    step="0.0001"
                                                    value={row.unit_cost}
                                                    placeholder={String(
                                                        item.unit_cost ?? '',
                                                    )}
                                                    onChange={(event) =>
                                                        updateRow(index, {
                                                            unit_cost:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-slate-600">
                                                    Batch No *
                                                </label>
                                                <Input
                                                    value={row.batch_no}
                                                    maxLength={255}
                                                    placeholder="e.g. B-2026-001"
                                                    onChange={(event) =>
                                                        updateRow(index, {
                                                            batch_no:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9"
                                                />
                                            </div>
                                            <div>
                                                <label
                                                    htmlFor={`mfg-${item.id}`}
                                                    className="mb-1 block text-xs font-medium text-slate-600"
                                                >
                                                    Mfg Date
                                                </label>
                                                <DatePicker
                                                    id={`mfg-${item.id}`}
                                                    value={
                                                        row.manufacturing_date
                                                    }
                                                    max={new Date()
                                                        .toISOString()
                                                        .slice(0, 10)}
                                                    onChange={(value) =>
                                                        updateRow(index, {
                                                            manufacturing_date:
                                                                value,
                                                        })
                                                    }
                                                />
                                            </div>
                                            <div>
                                                <label
                                                    htmlFor={`exp-${item.id}`}
                                                    className="mb-1 block text-xs font-medium text-slate-600"
                                                >
                                                    Expiry Date
                                                    {item.product?.has_expiry &&
                                                        ' *'}
                                                </label>
                                                <DatePicker
                                                    id={`exp-${item.id}`}
                                                    value={row.expiry_date}
                                                    min={
                                                        row.manufacturing_date ===
                                                        ''
                                                            ? undefined
                                                            : row.manufacturing_date
                                                    }
                                                    onChange={(value) =>
                                                        updateRow(index, {
                                                            expiry_date: value,
                                                        })
                                                    }
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-slate-600">
                                                    Storage Location
                                                </label>
                                                <Input
                                                    value={row.storage_location}
                                                    maxLength={255}
                                                    placeholder="Aisle / Rack"
                                                    onChange={(event) =>
                                                        updateRow(index, {
                                                            storage_location:
                                                                event.target
                                                                    .value,
                                                        })
                                                    }
                                                    className="h-9"
                                                />
                                            </div>
                                        </div>
                                        {(errors as Record<string, string>)[
                                            `items.${index}.received_quantity`
                                        ] && (
                                            <p className="text-xs text-red-600">
                                                {
                                                    (
                                                        errors as Record<
                                                            string,
                                                            string
                                                        >
                                                    )[
                                                        `items.${index}.received_quantity`
                                                    ]
                                                }
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="flex justify-end gap-2">
                <Button variant="outline" asChild>
                    <Link href="/purchase-receivings">Cancel</Link>
                </Button>
                <Button
                    disabled={
                        processing || !purchase || data.items.length === 0
                    }
                    onClick={submit}
                >
                    {processing ? 'Receiving...' : 'Confirm Receiving'}
                </Button>
            </div>
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Goods Receiving', href: '/purchase-receivings' },
        { title: 'Receive Goods', href: '#' },
    ] satisfies BreadcrumbItem[],
};
