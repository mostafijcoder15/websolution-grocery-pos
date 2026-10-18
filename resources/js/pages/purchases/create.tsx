import { PurchaseForm } from '@/components/purchase-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    BranchOption,
    CompanyOption,
    PurchaseOrderOption,
    PurchaseUnitOption,
    PurchasableProduct,
    SupplierOption,
    WarehouseOption,
} from '@/types/purchase';

export default function Create({
    companies,
    companyName,
    supplierOptions,
    branchOptions,
    warehouseOptions,
    productOptions,
    unitOptions,
    orderOptions,
}: {
    companies: CompanyOption[];
    companyName: string | null;
    supplierOptions: SupplierOption[];
    branchOptions: BranchOption[];
    warehouseOptions: WarehouseOption[];
    productOptions: PurchasableProduct[];
    unitOptions: PurchaseUnitOption[];
    orderOptions: PurchaseOrderOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
            <PurchaseForm
                companies={companies}
                companyName={companyName}
                supplierOptions={supplierOptions}
                branchOptions={branchOptions}
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
                unitOptions={unitOptions}
                orderOptions={orderOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'All Purchases', href: '/purchases' },
        { title: 'New Purchase', href: '/purchases/create' },
    ] satisfies BreadcrumbItem[],
};
