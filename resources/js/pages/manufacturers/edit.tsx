import { ManufacturerForm } from '@/components/manufacturer-form';
import type { Manufacturer, ManufacturerCompany } from '@/types/manufacturer';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    manufacturer,
    companies,
    companyName,
}: {
    manufacturer: Manufacturer;
    companies: ManufacturerCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ManufacturerForm
                manufacturer={manufacturer}
                companies={companies}
                companyName={companyName}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Manufacturers', href: '/manufacturers' },
        { title: 'Edit Manufacturer', href: '#' },
    ] satisfies BreadcrumbItem[],
};
