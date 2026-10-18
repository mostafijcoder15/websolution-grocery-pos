import { ManufacturerForm } from '@/components/manufacturer-form';
import type { ManufacturerCompany } from '@/types/manufacturer';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyName,
}: {
    companies: ManufacturerCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ManufacturerForm companies={companies} companyName={companyName} />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Manufacturers', href: '/manufacturers' },
        { title: 'Add Manufacturer', href: '/manufacturers/create' },
    ] satisfies BreadcrumbItem[],
};
