import TransferForm, {
    TransferFormHeader,
    rowFromItem,
} from '@/components/transfer-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    StockTransfer,
    TransferableProduct,
    TransferWarehouse,
} from '@/types/stock-transfer';

export default function Edit({
    transfer,
    warehouseOptions,
    productOptions,
}: {
    transfer: StockTransfer;
    warehouseOptions: TransferWarehouse[];
    productOptions: TransferableProduct[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <TransferFormHeader
                backHref={`/inventory/transfers/${transfer.id}`}
                backLabel="Back"
                title={`Edit ${transfer.transfer_no}`}
                subtitle="Only draft transfers can be edited. Availability is re-checked on dispatch."
            />
            <TransferForm
                mode="edit"
                transferId={transfer.id}
                initialWarehouse={{
                    from: String(transfer.from_warehouse_id),
                    to: String(transfer.to_warehouse_id),
                }}
                initialTransfer={{
                    transfer_date: String(transfer.transfer_date).slice(0, 10),
                    expected_receive_date: transfer.expected_receive_date
                        ? String(transfer.expected_receive_date).slice(0, 10)
                        : '',
                    note: transfer.note ?? '',
                    rows: (transfer.items ?? []).map((item, index) =>
                        rowFromItem(item, index),
                    ),
                }}
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Inventory', href: '/inventory' },
        { title: 'Transfers', href: '/inventory/transfers' },
        { title: 'Edit Transfer', href: '#' },
    ] satisfies BreadcrumbItem[],
};
