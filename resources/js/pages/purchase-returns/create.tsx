import { PurchaseReturnForm } from '@/components/purchase-return-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type { Purchase } from '@/types/purchase';

type BatchOption = {
    id: number;
    batch_no: string;
    product_id: number;
    warehouse_id: number;
    remaining_qty: string | number;
    warehouse?: string | null;
};

export default function Create({
    purchase,
    batchOptions,
}: {
    purchase: Purchase;
    batchOptions: BatchOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
            <PurchaseReturnForm
                purchase={purchase}
                batchOptions={batchOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'All Purchases', href: '/purchases' },
        { title: 'New Return', href: '#' },
    ] satisfies BreadcrumbItem[],
};
