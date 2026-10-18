import { UnitForm } from '@/components/unit-form';
import type { Unit, UnitCompany } from '@/types/unit';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    unit,
    companies,
    companyName,
    baseTypes,
}: {
    unit: Unit;
    companies: UnitCompany[];
    companyName: string | null;
    baseTypes: string[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <UnitForm
                unit={unit}
                companies={companies}
                companyName={companyName}
                baseTypes={baseTypes}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Units', href: '/units' },
        { title: 'Edit Unit', href: '#' },
    ] satisfies BreadcrumbItem[],
};
