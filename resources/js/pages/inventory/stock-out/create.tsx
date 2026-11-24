import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    StockOutForm,
    blankRow,
    type StockOutPayload,
} from '@/components/stock-out-form';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { WarehouseOption } from '@/types/stock';
import type { StockOutProduct } from '@/types/stock-out';

export default function Create({
    warehouseOptions,
    productOptions,
    reasons,
}: {
    warehouseOptions: WarehouseOption[];
    productOptions: StockOutProduct[];
    reasons: string[];
}) {
    const [busy, setBusy] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const submit = (payload: StockOutPayload): void => {
        setBusy(true);
        setFormErrors({});
        router.post('/inventory/stock-out', payload, {
            preserveScroll: true,
            onSuccess: () => toast.success('Stock out drafted.'),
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
                        'Stock out could not be saved.',
                );
            },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/inventory/stock-out">
                        <ArrowLeft className="size-4" /> Back to stock out
                    </Link>
                </Button>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    New Stock Out
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Draft first, confirm to deduct stock. Confirmed entries can
                    only be reversed by cancellation — never edited.
                </p>
            </div>
            <StockOutForm
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
                reasons={reasons}
                initial={{
                    warehouse_id: '',
                    reason_type: 'damage',
                    stock_out_date: '',
                    reference_number: '',
                    notes: '',
                    rows: [blankRow(0)],
                }}
                busy={busy}
                formErrors={formErrors}
                cancelHref="/inventory/stock-out"
                submitLabel="Save Draft"
                onSubmit={submit}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Out', href: '/inventory/stock-out' },
        { title: 'New Entry', href: '/inventory/stock-out/create' },
    ] satisfies BreadcrumbItem[],
};
