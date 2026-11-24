import { ProductPriceForm } from '@/components/product-price-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    BranchPriceOption,
    ProductPriceOption,
} from '@/types/product-price';

export default function Create({
    productOptions,
    branchOptions,
}: {
    productOptions: ProductPriceOption[];
    branchOptions: BranchPriceOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ProductPriceForm
                productOptions={productOptions}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Product Pricing', href: '/product-prices' },
        { title: 'Add Price', href: '/product-prices/create' },
    ] satisfies BreadcrumbItem[],
};
