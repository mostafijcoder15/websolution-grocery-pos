import { PurchaseForm } from '@/components/purchase-form';
import type {
    ProductCategoryOption,
    ProductOption,
    ProductTaxOption,
    ProductWarehouseOption,
} from '@/types/product';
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
    defaultCompanyId,
    supplierOptions,
    branchOptions,
    warehouseOptions,
    productOptions,
    unitOptions,
    orderOptions,
    canCreateSupplier,
    canCreateProduct,
    productCategoryOptions,
    productTaxOptions,
    productBrandOptions,
    productManufacturerOptions,
    productWarehouseOptions,
    nextPurchaseNo,
}: {
    companies: CompanyOption[];
    companyName: string | null;
    defaultCompanyId: number | null;
    supplierOptions: SupplierOption[];
    branchOptions: BranchOption[];
    warehouseOptions: WarehouseOption[];
    productOptions: PurchasableProduct[];
    unitOptions: PurchaseUnitOption[];
    orderOptions: PurchaseOrderOption[];
    canCreateSupplier: boolean;
    canCreateProduct: boolean;
    productCategoryOptions: ProductCategoryOption[];
    productTaxOptions: ProductTaxOption[];
    productBrandOptions: ProductOption[];
    productManufacturerOptions: ProductOption[];
    productWarehouseOptions: ProductWarehouseOption[];
    nextPurchaseNo: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 sm:p-6">
            <PurchaseForm
                companies={companies}
                companyName={companyName}
                defaultCompanyId={defaultCompanyId}
                supplierOptions={supplierOptions}
                branchOptions={branchOptions}
                warehouseOptions={warehouseOptions}
                productOptions={productOptions}
                unitOptions={unitOptions}
                orderOptions={orderOptions}
                canCreateSupplier={canCreateSupplier}
                canCreateProduct={canCreateProduct}
                productCategoryOptions={productCategoryOptions}
                productTaxOptions={productTaxOptions}
                productBrandOptions={productBrandOptions}
                productManufacturerOptions={productManufacturerOptions}
                productWarehouseOptions={productWarehouseOptions}
                nextPurchaseNo={nextPurchaseNo}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Purchase List', href: '/purchases' },
        { title: 'New Purchase', href: '/purchases/create' },
    ] satisfies BreadcrumbItem[],
};
