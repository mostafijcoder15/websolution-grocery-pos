import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    StockOutForm,
    blankRow,
    type StockOutPayload,
    type StockOutRow,
} from '@/components/stock-out-form';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';
import type { StockOut, StockOutProduct } from '@/types/stock-out';
import { entryNo } from '@/types/stock-out';

function toDateInput(value: string | null | undefined): string {
    if (!value) return '';
    return value.includes('T') ? (value.split('T')[0] ?? '') : value;
}

function toText(value: string | number | null | undefined): string {
    if (value === null || value === undefined) return '';
    return String(value);
}

export default function Edit({
    entry,
    warehouseOptions,
    productOptions,
    reasons,
}: {
    entry: StockOut;
    warehouseOptions: WarehouseOption[];
    productOptions: StockOutProduct[];
    reasons: string[];
}) {
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const rows: StockOutRow[] = (entry.items ?? []).map((item, index) => ({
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
                          batch_no:
                              item.batch.batch_no ?? item.batch_number ?? '',
                          expiry_date:
                              item.batch.expiry_date ??
                              toDateInput(item.expiry_date) ??
                              null,
                          remaining_qty: item.quantity,
                          available: toText(item.quantity),
                          unit_cost: item.unit_cost,
                      },
                  ]
                : [],
        batches_loading: false,
        available: toText(item.quantity),
        unit_id: item.unit_id ? String(item.unit_id) : '',
        unit_label: item.unit?.short_code ?? item.unit?.name ?? '',
        unit_cost: toText(item.unit_cost),
        quantity: toText(item.quantity),
        notes: '',
    }));

    const submit = (payload: StockOutPayload): void => {
        setBusy(true);
        setFormErrors({});
        router.patch(`/inventory/stock-out/${entry.id}`, payload, {
            preserveScroll: true,
            onSuccess: () => toast.success('Stock out updated.'),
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
                        'Stock out could not be updated.',
                );
            },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href={`/inventory/stock-out/${entry.id}`}>
                        <ArrowLeft className="size-4" /> Back to entry
                    </Link>
                </Button>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    Edit {entryNo(entry)}{' '}
                    <span className="font-mono text-lg text-slate-500">
                        (draft)
                    </span>
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Only draft entries can be edited. Availability is
                    re-validated server-side on save and again on confirm.
                </p>
            </div>
            <StockOutForm
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
                reasons={reasons}
                initial={{
                    warehouse_id: String(entry.warehouse_id),
                    reason_type: entry.reason_type,
                    stock_out_date: toDateInput(entry.stock_out_date),
                    reference_number: entry.reference_number ?? '',
                    notes: entry.notes ?? '',
                    rows: rows.length > 0 ? rows : [blankRow(0)],
                }}
                busy={busy}
                formErrors={formErrors}
                cancelHref={`/inventory/stock-out/${entry.id}`}
                submitLabel="Save Changes"
                onSubmit={submit}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Out', href: '/inventory/stock-out' },
        { title: 'Edit Entry', href: '#' },
    ] satisfies BreadcrumbItem[],
};
