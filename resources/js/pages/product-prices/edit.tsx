import { ProductPriceForm } from '@/components/product-price-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    BranchPriceOption,
    ProductPrice,
    ProductPriceOption,
} from '@/types/product-price';

export default function Edit({
    price,
    productOptions,
    branchOptions,
}: {
    price: ProductPrice;
    productOptions: ProductPriceOption[];
    branchOptions: BranchPriceOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ProductPriceForm
                price={price}
                productOptions={productOptions}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Product Pricing', href: '/product-prices' },
        { title: 'Edit Price', href: '#' },
    ] satisfies BreadcrumbItem[],
};
