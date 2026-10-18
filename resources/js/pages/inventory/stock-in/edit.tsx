import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    StockInForm,
    blankRow,
    type StockInPayload,
    type StockInRow,
} from '@/components/stock-in-form';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';
import type {
    StockIn,
    StockInProduct,
    StockInSupplier,
} from '@/types/stock-in';
import { entryNo } from '@/types/stock-in';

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
    supplierOptions,
    productOptions,
}: {
    entry: StockIn;
    warehouseOptions: WarehouseOption[];
    supplierOptions: StockInSupplier[];
    productOptions: StockInProduct[];
}) {
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const rows: StockInRow[] = (entry.items ?? []).map((item, index) => ({
        key: index,
        product_id: String(item.product_id),
        batch_no: item.batch_no,
        manufacturing_date: toDateInput(item.manufacturing_date),
        expiry_date: toDateInput(item.expiry_date),
        best_before_date: toDateInput(item.best_before_date),
        quantity: toText(item.quantity),
        free_quantity: toText(item.free_quantity),
        unit_cost: toText(item.unit_cost),
        discount_amount: toText(item.discount_amount),
        tax_rate: toText(item.tax_rate),
    }));

    const submit = (payload: StockInPayload): void => {
        setBusy(true);
        setFormErrors({});
        router.patch(`/inventory/stock-in/${entry.id}`, payload, {
            preserveScroll: true,
            onSuccess: () => toast.success('Stock in updated.'),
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
                        'Entry could not be updated.',
                );
            },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href={`/inventory/stock-in/${entry.id}`}>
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
                    Only draft entries can be edited. Totals recalculate
                    server-side on save.
                </p>
            </div>
            <StockInForm
                warehouseOptions={warehouseOptions}
                supplierOptions={supplierOptions}
                productOptions={productOptions}
                initial={{
                    warehouse_id: String(entry.warehouse_id),
                    supplier_id: entry.supplier_id
                        ? String(entry.supplier_id)
                        : '',
                    source_type: entry.source_type,
                    entry_date: toDateInput(entry.entry_date),
                    reference_number: entry.reference_number ?? '',
                    note: entry.note ?? '',
                    rows: rows.length > 0 ? rows : [blankRow(0)],
                }}
                busy={busy}
                formErrors={formErrors}
                cancelHref={`/inventory/stock-in/${entry.id}`}
                submitLabel="Save Changes"
                onSubmit={submit}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock In', href: '/inventory/stock-in' },
        { title: 'Edit Entry', href: '#' },
    ] satisfies BreadcrumbItem[],
};
