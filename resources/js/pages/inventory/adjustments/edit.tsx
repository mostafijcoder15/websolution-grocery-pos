import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    StockAdjustmentForm,
    blankRow,
    type AdjustmentPayload,
    type AdjustmentRow,
} from '@/components/stock-adjustment-form';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';
import type {
    AdjustableProduct,
    StockAdjustment,
} from '@/types/stock-adjustment';
import { entryNo } from '@/types/stock-adjustment';

function toDateInput(value: string | null | undefined): string {
    if (!value) return '';
    return value.includes('T') ? (value.split('T')[0] ?? '') : value;
}

function toText(value: string | number | null | undefined): string {
    if (value === null || value === undefined) return '';
    return String(value);
}

export default function Edit({
    adjustment,
    warehouseOptions,
    productOptions,
    reasonTypes,
}: {
    adjustment: StockAdjustment;
    warehouseOptions: WarehouseOption[];
    productOptions: AdjustableProduct[];
    reasonTypes: string[];
}) {
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const rows: AdjustmentRow[] = (adjustment.items ?? []).map(
        (item, index) => ({
            key: index,
            product_id: String(item.product_id),
            product_name: item.product?.name ?? `#${item.product_id}`,
            track_batch: item.batch_id !== null,
            batch_id: item.batch_id ? String(item.batch_id) : '',
            batch_options:
                item.batch_id && item.batch
                    ? [
                          {
                              id: item.batch_id,
                              batch_no: item.batch.batch_no ?? '',
                              expiry_date: item.batch.expiry_date ?? null,
                              remaining_qty: item.quantity,
                              system_quantity: toText(item.system_quantity),
                              unit_cost: item.unit_cost,
                          },
                      ]
                    : [],
            batches_loading: false,
            system_quantity: toText(item.system_quantity),
            unit_id: item.unit_id ? String(item.unit_id) : '',
            unit_label: item.unit?.short_code ?? item.unit?.name ?? '',
            unit_cost: toText(item.unit_cost),
            physical_quantity: toText(item.physical_quantity),
            // Preserve any per-line reason recorded by another client.
            reason: item.reason ?? '',
        }),
    );

    const submit = (payload: AdjustmentPayload): void => {
        setBusy(true);
        setFormErrors({});
        router.patch(`/inventory/adjustments/${adjustment.id}`, payload, {
            preserveScroll: true,
            onSuccess: () => toast.success('Adjustment updated.'),
            onError: (errors) => {
                const mapped: Record<string, string> = {};
                for (const [key, value] of Object.entries(errors)) {
                    mapped[key] = Array.isArray(value)
                        ? String(value[0])
                        : String(value);
                }
                setFormErrors(mapped);
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'Adjustment could not be updated.',
                );
            },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href={`/inventory/adjustments/${adjustment.id}`}>
                        <ArrowLeft className="size-4" /> Back to adjustment
                    </Link>
                </Button>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    Edit {entryNo(adjustment)}{' '}
                    <span className="font-mono text-lg text-slate-500">
                        (draft)
                    </span>
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Saving refreshes every system quantity from live stock —
                    review the differences before confirming.
                </p>
            </div>
            <StockAdjustmentForm
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
                reasonTypes={reasonTypes}
                initial={{
                    warehouse_id: String(adjustment.warehouse_id),
                    reference_type: adjustment.reference_type,
                    adjustment_date: toDateInput(adjustment.adjustment_date),
                    reference_number: adjustment.reference_number ?? '',
                    reason: adjustment.reason ?? '',
                    notes: adjustment.notes ?? '',
                    rows: rows.length > 0 ? rows : [blankRow(0)],
                }}
                busy={busy}
                formErrors={formErrors}
                cancelHref={`/inventory/adjustments/${adjustment.id}`}
                submitLabel="Save Changes"
                onSubmit={submit}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Adjustments', href: '/inventory/adjustments' },
        { title: 'Edit Adjustment', href: '#' },
    ] satisfies BreadcrumbItem[],
};
