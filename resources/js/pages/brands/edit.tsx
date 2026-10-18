import { BrandForm } from '@/components/brand-form';
import type { Brand, BrandCompany } from '@/types/brand';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    brand,
    companies,
    companyName,
}: {
    brand: Brand;
    companies: BrandCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <BrandForm
                brand={brand}
                companies={companies}
                companyName={companyName}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Brands', href: '/brands' },
        { title: 'Edit Brand', href: '#' },
    ] satisfies BreadcrumbItem[],
};
