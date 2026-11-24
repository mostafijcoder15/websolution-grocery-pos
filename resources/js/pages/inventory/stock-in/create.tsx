import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    StockInForm,
    blankRow,
    type StockInPayload,
} from '@/components/stock-in-form';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';
import type { StockInProduct, StockInSupplier } from '@/types/stock-in';

export default function Create({
    warehouseOptions,
    supplierOptions,
    productOptions,
}: {
    warehouseOptions: WarehouseOption[];
    supplierOptions: StockInSupplier[];
    productOptions: StockInProduct[];
}) {
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const submit = (payload: StockInPayload): void => {
        setBusy(true);
        setFormErrors({});
        router.post('/inventory/stock-in', payload, {
            preserveScroll: true,
            onSuccess: () => toast.success('Stock in drafted.'),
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
                        'Entry could not be saved.',
                );
            },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/stock-in">
                        <ArrowLeft className="size-4" /> Back to stock in
                    </Link>
                </Button>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    New Stock In
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Draft first, post to apply batches and stock. Posting cannot
                    be undone — cancel with reversal instead.
                </p>
            </div>
            <StockInForm
                warehouseOptions={warehouseOptions}
                supplierOptions={supplierOptions}
                productOptions={productOptions}
                initial={{
                    warehouse_id: '',
                    supplier_id: '',
                    source_type: 'opening',
                    entry_date: '',
                    reference_number: '',
                    note: '',
                    rows: [blankRow(0)],
                }}
                busy={busy}
                formErrors={formErrors}
                cancelHref="/inventory/stock-in"
                submitLabel="Save Draft"
                onSubmit={submit}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock In', href: '/inventory/stock-in' },
        { title: 'New Entry', href: '/inventory/stock-in/create' },
    ] satisfies BreadcrumbItem[],
};
