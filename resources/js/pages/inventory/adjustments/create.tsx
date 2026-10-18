import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    StockAdjustmentForm,
    blankRow,
    type AdjustmentPayload,
} from '@/components/stock-adjustment-form';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';
import type { AdjustableProduct } from '@/types/stock-adjustment';

export default function Create({
    warehouseOptions,
    productOptions,
    reasonTypes,
}: {
    warehouseOptions: WarehouseOption[];
    productOptions: AdjustableProduct[];
    reasonTypes: string[];
}) {
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const submit = (payload: AdjustmentPayload): void => {
        setBusy(true);
        setFormErrors({});
        router.post('/inventory/adjustments', payload, {
            preserveScroll: true,
            onSuccess: () => toast.success('Adjustment drafted.'),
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
                        'Adjustment could not be saved.',
                );
            },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/adjustments">
                        <ArrowLeft className="size-4" /> Back to adjustments
                    </Link>
                </Button>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    New Stock Adjustment
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Count the physical stock — the difference is calculated
                    for you. Confirming applies it to inventory; confirmed
                    entries can only be reversed by cancellation.
                </p>
            </div>
            <StockAdjustmentForm
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
                reasonTypes={reasonTypes}
                initial={{
                    warehouse_id: '',
                    reference_type: 'physical_count',
                    adjustment_date: '',
                    reference_number: '',
                    reason: '',
                    notes: '',
                    rows: [blankRow(0)],
                }}
                busy={busy}
                formErrors={formErrors}
                cancelHref="/inventory/adjustments"
                submitLabel="Save Draft"
                onSubmit={submit}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Adjustments', href: '/inventory/adjustments' },
        { title: 'New Adjustment', href: '#' },
    ] satisfies BreadcrumbItem[],
};
