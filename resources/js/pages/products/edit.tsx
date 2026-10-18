import { ProductForm } from '@/components/product-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Product,
    ProductCategoryOption,
    ProductCompany,
    ProductOption,
    ProductTaxOption,
    ProductUnitOption,
} from '@/types/product';

export default function Edit({
    product,
    categories,
    brands,
    manufacturers,
    units,
    taxes,
    companies,
    companyName,
}: {
    product: Product;
    categories: ProductCategoryOption[];
    brands: ProductOption[];
    manufacturers: ProductOption[];
    units: ProductUnitOption[];
    taxes: ProductTaxOption[];
    companies: ProductCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ProductForm
                product={product}
                categories={categories}
                brands={brands}
                manufacturers={manufacturers}
                units={units}
                taxes={taxes}
                companies={companies}
                companyName={companyName}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'All Products', href: '/products' },
        { title: 'Edit Product', href: '#' },
    ] satisfies BreadcrumbItem[],
};
