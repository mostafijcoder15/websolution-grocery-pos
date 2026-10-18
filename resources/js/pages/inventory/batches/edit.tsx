import { Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Batch } from '@/types/batch';
import type { BreadcrumbItem } from '@/types/navigation';

function toDateInput(value: string | null | undefined): string {
    if (!value) return '';
    return value.includes('T') ? (value.split('T')[0] ?? '') : value;
}

export default function Edit({
    batch,
    supplierOptions,
}: {
    batch: Batch;
    supplierOptions: { id: number; name: string }[];
}) {
    const [supplierId, setSupplierId] = useState(
        batch.supplier_id ? String(batch.supplier_id) : '',
    );
    const [manufacturingDate, setManufacturingDate] = useState(
        toDateInput(batch.manufacturing_date),
    );
    const [expiryDate, setExpiryDate] = useState(
        toDateInput(batch.expiry_date),
    );
    const [bestBeforeDate, setBestBeforeDate] = useState(
        toDateInput(batch.best_before_date),
    );
    const [storageLocation, setStorageLocation] = useState(
        batch.storage_location ?? '',
    );
    const [busy, setBusy] = useState(false);

    const submit = (event: React.FormEvent): void => {
        event.preventDefault();
        setBusy(true);
        router.patch(
            `/inventory/batches/${batch.id}`,
            {
                supplier_id: supplierId || null,
                manufacturing_date: manufacturingDate || null,
                expiry_date: expiryDate || null,
                best_before_date: bestBeforeDate || null,
                storage_location: storageLocation || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Batch updated.'),
                onError: (errors) =>
                    toast.error(
                        (Object.values(errors)[0] as string | undefined) ??
                            'Batch could not be updated.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-4 sm:p-6">
            <div>
                <Button variant="ghost" size="sm" asChild>
                    <Link href={`/inventory/batches/${batch.id}`}>
                        <ArrowLeft className="size-4" /> Back to batch
                    </Link>
                </Button>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    Edit Batch{' '}
                    <span className="font-mono">{batch.batch_no}</span>
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Only traceability fields can be edited. Received, remaining
                    and cost quantities are managed by stock operations.
                </p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Traceability</CardTitle>
                    <CardDescription>
                        {batch.product?.name ?? ''} ·{' '}
                        {batch.warehouse?.name ?? ''} · remaining{' '}
                        {Number(batch.remaining_qty ?? 0).toLocaleString(
                            'en-US',
                            { maximumFractionDigits: 3 },
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={submit} className="grid gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="supplier">Supplier</Label>
                            <select
                                id="supplier"
                                value={supplierId}
                                onChange={(event) =>
                                    setSupplierId(event.target.value)
                                }
                                className="border-input h-10 rounded-md border bg-white px-3 text-sm outline-none"
                            >
                                <option value="">No supplier</option>
                                {supplierOptions.map((supplier) => (
                                    <option
                                        key={supplier.id}
                                        value={String(supplier.id)}
                                    >
                                        {supplier.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <div className="grid gap-2">
                                <Label htmlFor="manufacturing">
                                    Manufacturing
                                </Label>
                                <DatePicker
                                    id="manufacturing"
                                    name="manufacturing_date"
                                    value={manufacturingDate}
                                    onChange={setManufacturingDate}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="expiry">Expiry</Label>
                                <DatePicker
                                    id="expiry"
                                    name="expiry_date"
                                    value={expiryDate}
                                    min={
                                        manufacturingDate === ''
                                            ? undefined
                                            : manufacturingDate
                                    }
                                    onChange={setExpiryDate}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="best-before">
                                    Best Before
                                </Label>
                                <DatePicker
                                    id="best-before"
                                    name="best_before_date"
                                    value={bestBeforeDate}
                                    onChange={setBestBeforeDate}
                                />
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="location">Storage Location</Label>
                            <Input
                                id="location"
                                value={storageLocation}
                                onChange={(event) =>
                                    setStorageLocation(event.target.value)
                                }
                                placeholder="Aisle A · Rack 3 · Bin 12"
                                maxLength={255}
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" asChild>
                                <Link
                                    href={`/inventory/batches/${batch.id}`}
                                >
                                    Cancel
                                </Link>
                            </Button>
                            <Button type="submit" disabled={busy}>
                                {busy ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Batches', href: '/inventory/batches' },
        { title: 'Edit Batch', href: '#' },
    ] satisfies BreadcrumbItem[],
};
