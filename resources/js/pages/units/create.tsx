import { UnitForm } from '@/components/unit-form';
import type { UnitCompany } from '@/types/unit';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyName,
    baseTypes,
}: {
    companies: UnitCompany[];
    companyName: string | null;
    baseTypes: string[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <UnitForm
                companies={companies}
                companyName={companyName}
                baseTypes={baseTypes}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Units', href: '/units' },
        { title: 'Add Unit', href: '/units/create' },
    ] satisfies BreadcrumbItem[],
};
