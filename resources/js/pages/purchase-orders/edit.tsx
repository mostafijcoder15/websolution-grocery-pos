import { PurchaseOrderForm } from '@/components/purchase-order-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    BranchOption,
    CompanyOption,
    OrderableProduct,
    PurchaseOrder,
    PurchaseOrderOption,
} from '@/types/purchase-order';

export default function Edit({
    order,
    companies,
    companyName,
    supplierOptions,
    branchOptions,
    productOptions,
    canCreateSupplier,
}: {
    order: PurchaseOrder;
    companies: CompanyOption[];
    companyName: string | null;
    supplierOptions: PurchaseOrderOption[];
    branchOptions: BranchOption[];
    productOptions: OrderableProduct[];
    canCreateSupplier: boolean;
}) {
    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
            <PurchaseOrderForm
                order={order}
                companies={companies}
                companyName={companyName}
                supplierOptions={supplierOptions}
                branchOptions={branchOptions}
                productOptions={productOptions}
                canCreateSupplier={canCreateSupplier}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchase-orders' },
        { title: 'Purchase Orders', href: '/purchase-orders' },
        { title: 'Edit Order', href: '#' },
    ] satisfies BreadcrumbItem[],
};
