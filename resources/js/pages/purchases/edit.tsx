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
    Purchase,
    PurchaseOrderOption,
    PurchaseUnitOption,
    PurchasableProduct,
    PurchasePayment,
    SupplierOption,
    WarehouseOption,
} from '@/types/purchase';

export default function Edit({
    purchase,
    companies,
    companyName,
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
    payments,
    canPay,
}: {
    purchase: Purchase;
    companies: CompanyOption[];
    companyName: string | null;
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
    payments: PurchasePayment[];
    canPay: boolean;
}) {
    return (
        <main className="flex w-full flex-1 flex-col p-4 sm:p-6">
            <PurchaseForm
                purchase={purchase}
                companies={companies}
                companyName={companyName}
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
                payments={payments}
                canPay={canPay}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/purchases' },
        { title: 'Purchase List', href: '/purchases' },
        { title: 'Edit Purchase', href: '#' },
    ] satisfies BreadcrumbItem[],
};
