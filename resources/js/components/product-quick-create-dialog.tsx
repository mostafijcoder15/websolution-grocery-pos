import { ProductForm } from '@/components/product-form';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type {
    ProductCategoryOption,
    ProductOption,
    ProductTaxOption,
    ProductUnitOption,
    ProductWarehouseOption,
} from '@/types/product';
import type { PurchasableProduct } from '@/types/purchase';

export function ProductQuickCreateDialog({
    open,
    onOpenChange,
    companyId,
    initialName,
    categoryOptions,
    brandOptions,
    manufacturerOptions,
    unitOptions,
    taxOptions,
    warehouseOptions,
    onCreated,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companyId: string;
    initialName: string;
    categoryOptions: ProductCategoryOption[];
    brandOptions: ProductOption[];
    manufacturerOptions: ProductOption[];
    unitOptions: ProductUnitOption[];
    taxOptions: ProductTaxOption[];
    warehouseOptions: ProductWarehouseOption[];
    onCreated: (product: PurchasableProduct) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-4xl [&>button]:text-white">
                <DialogHeader className="bg-[#1b5bb5] px-6 py-5 text-white">
                    <DialogTitle className="text-white">
                        Add Product
                    </DialogTitle>
                    <DialogDescription className="text-white/80">
                        Create a full product record without leaving this
                        purchase.
                    </DialogDescription>
                </DialogHeader>
                <ProductForm
                    categories={categoryOptions}
                    brands={brandOptions}
                    manufacturers={manufacturerOptions}
                    units={unitOptions}
                    taxes={taxOptions}
                    warehouses={warehouseOptions}
                    companies={[]}
                    companyName={null}
                    modal={{
                        companyId,
                        initialName,
                        onSaved: (product) => {
                            onCreated(product);
                            onOpenChange(false);
                        },
                        onCancel: () => onOpenChange(false),
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}
