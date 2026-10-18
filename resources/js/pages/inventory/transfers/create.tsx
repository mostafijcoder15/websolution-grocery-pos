import TransferForm, {
    TransferFormHeader,
    emptyRow,
} from '@/components/transfer-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    TransferableProduct,
    TransferWarehouse,
} from '@/types/stock-transfer';

export default function Create({
    warehouseOptions,
    productOptions,
}: {
    warehouseOptions: TransferWarehouse[];
    productOptions: TransferableProduct[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <TransferFormHeader
                backHref="/inventory/transfers"
                backLabel="Back"
                title="New Transfer"
                subtitle="Request stock movement between warehouses. Source stock deducts on dispatch — availability is re-checked then."
            />
            <TransferForm
                mode="create"
                initialWarehouse={{ from: '', to: '' }}
                initialTransfer={{
                    transfer_date: new Date().toISOString().slice(0, 10),
                    expected_receive_date: '',
                    note: '',
                    rows: [emptyRow(0)],
                }}
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Transfers', href: '/inventory/transfers' },
        { title: 'New Transfer', href: '#' },
    ] satisfies BreadcrumbItem[],
};
