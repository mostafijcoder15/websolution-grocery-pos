import { Link, router } from '@inertiajs/react';
import { ArrowLeft, ClipboardCheck, Plus, X } from 'lucide-react';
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
import type { BreadcrumbItem } from '@/types/navigation';
import type { TakeNamedOption, TakeProduct } from '@/types/stock-take';
import type { WarehouseOption } from '@/types/stock';

export default function Create({
    warehouseOptions,
    productOptions,
    categoryOptions,
    brandOptions,
}: {
    warehouseOptions: WarehouseOption[];
    productOptions: TakeProduct[];
    categoryOptions: TakeNamedOption[];
    brandOptions: TakeNamedOption[];
}) {
    const [warehouseId, setWarehouseId] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [brandId, setBrandId] = useState('');
    const [query, setQuery] = useState('');
    const [takeDate, setTakeDate] = useState('');
    const [notes, setNotes] = useState('');
    const [selected, setSelected] = useState<TakeProduct[]>([]);
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const matches =
        query.trim() === ''
            ? []
            : productOptions
                  .filter(
                      (product) =>
                          product.name
                              .toLowerCase()
                              .includes(query.toLowerCase()) ||
                          product.code
                              .toLowerCase()
                              .includes(query.toLowerCase()),
                  )
                  .filter(
                      (product) =>
                          !selected.some((entry) => entry.id === product.id),
                  )
                  .slice(0, 8);

    const submit = () => {
        setBusy(true);
        router.post(
            '/inventory/stock-takes',
            {
                warehouse_id: warehouseId === '' ? null : Number(warehouseId),
                category_id: categoryId === '' ? null : Number(categoryId),
                brand_id: brandId === '' ? null : Number(brandId),
                take_date: takeDate === '' ? null : takeDate,
                notes: notes === '' ? null : notes,
                product_ids:
                    selected.length === 0
                        ? null
                        : selected.map((product) => product.id),
            },
            {
                preserveScroll: true,
                onSuccess: () => setErrors({}),
                onError: (validationErrors) => {
                    setErrors(validationErrors as Record<string, string>);
                    toast.error(
                        (Object.values(validationErrors)[0] as
                            | string
                            | undefined) ?? 'Stock take could not be started.',
                    );
                },
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="flex size-11 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <ClipboardCheck className="size-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Inventory · Stock Takes
                        </p>
                        <h1 className="text-xl font-bold text-slate-900">
                            Start Stock Take
                        </h1>
                        <p className="text-sm text-slate-500">
                            System quantities snapshot instantly — counts come
                            next.
                        </p>
                    </div>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/inventory/stock-takes">
                        <ArrowLeft className="size-4" /> Back
                    </Link>
                </Button>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle>Take Scope</CardTitle>
                    <CardDescription>
                        Take number is auto-generated (STK-YYYY-000001). Leave
                        every scope empty to count the full warehouse.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label
                            htmlFor="warehouse"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Warehouse *
                        </label>
                        <select
                            id="warehouse"
                            value={warehouseId}
                            onChange={(event) =>
                                setWarehouseId(event.target.value)
                            }
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">Select warehouse...</option>
                            {warehouseOptions.map((warehouse) => (
                                <option key={warehouse.id} value={warehouse.id}>
                                    {warehouse.name}
                                </option>
                            ))}
                        </select>
                        {errors.warehouse_id && (
                            <p className="mt-1 text-xs text-red-600">
                                {errors.warehouse_id}
                            </p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="take-date">Take date</Label>
                        <DatePicker
                            id="take-date"
                            name="take_date"
                            value={takeDate}
                            onChange={setTakeDate}
                        />
                    </div>
                    <div>
                        <label
                            htmlFor="category"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Category (optional)
                        </label>
                        <select
                            id="category"
                            value={categoryId}
                            onChange={(event) =>
                                setCategoryId(event.target.value)
                            }
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">All categories</option>
                            {categoryOptions.map((category) => (
                                <option key={category.id} value={category.id}>
                                    {category.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label
                            htmlFor="brand"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Brand (optional)
                        </label>
                        <select
                            id="brand"
                            value={brandId}
                            onChange={(event) => setBrandId(event.target.value)}
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            <option value="">All brands</option>
                            {brandOptions.map((brand) => (
                                <option key={brand.id} value={brand.id}>
                                    {brand.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="sm:col-span-2">
                        <Label htmlFor="take-notes">Notes</Label>
                        <Input
                            id="take-notes"
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            placeholder="e.g. Year-end full count"
                            maxLength={2000}
                            className="h-9"
                        />
                    </div>
                    <div>
                        <label
                            htmlFor="product-search"
                            className="mb-1 block text-xs font-medium text-slate-600"
                        >
                            Limit to Products (optional)
                        </label>
                        <input
                            id="product-search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Type name or code to add..."
                            autoComplete="off"
                            className="border-input h-9 w-full rounded-md border bg-white px-3 text-sm outline-none"
                        />
                        {matches.length > 0 && (
                            <ul className="mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
                                {matches.map((product) => (
                                    <li key={product.id}>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelected((prev) => [
                                                    ...prev,
                                                    product,
                                                ]);
                                                setQuery('');
                                            }}
                                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
                                        >
                                            <span className="font-medium text-slate-900">
                                                {product.name}
                                            </span>
                                            <span className="flex items-center gap-2 font-mono text-xs text-slate-400">
                                                {product.code}
                                                <Plus className="size-3.5" />
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {selected.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {selected.map((product) => (
                                    <span
                                        key={product.id}
                                        className="inline-flex items-center gap-1 rounded-full bg-[#1e3a5f]/10 px-2.5 py-1 text-xs font-medium text-[#1e3a5f]"
                                    >
                                        {product.name}
                                        <button
                                            type="button"
                                            aria-label={`Remove ${product.name}`}
                                            onClick={() =>
                                                setSelected((prev) =>
                                                    prev.filter(
                                                        (entry) =>
                                                            entry.id !==
                                                            product.id,
                                                    ),
                                                )
                                            }
                                            className="text-[#1e3a5f]/60 hover:text-[#1e3a5f]"
                                        >
                                            <X className="size-3" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            <div className="flex justify-end gap-2">
                <Button variant="outline" asChild>
                    <Link href="/inventory/stock-takes">Cancel</Link>
                </Button>
                <Button
                    disabled={busy || warehouseId === ''}
                    onClick={submit}
                >
                    {busy ? 'Starting...' : 'Start Counting'}
                </Button>
            </div>
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Stock Takes', href: '/inventory/stock-takes' },
        { title: 'Start Stock Take', href: '#' },
    ] satisfies BreadcrumbItem[],
};
