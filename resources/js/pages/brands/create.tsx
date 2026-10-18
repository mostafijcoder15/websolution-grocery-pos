import { BrandForm } from '@/components/brand-form';
import type { BrandCompany } from '@/types/brand';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyName,
}: {
    companies: BrandCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <BrandForm companies={companies} companyName={companyName} />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Brands', href: '/brands' },
        { title: 'Add Brand', href: '/brands/create' },
    ] satisfies BreadcrumbItem[],
};
