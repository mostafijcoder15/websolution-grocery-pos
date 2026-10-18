import { ConversionForm } from '@/components/conversion-form';
import type { ConversionProductOption, UnitOption } from '@/types/unit';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    unitOptions,
    productOptions,
}: {
    unitOptions: UnitOption[];
    productOptions: ConversionProductOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ConversionForm
                unitOptions={unitOptions}
                productOptions={productOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Units', href: '/units' },
        { title: 'Conversions', href: '/unit-conversions' },
        { title: 'Add Conversion', href: '/unit-conversions/create' },
    ] satisfies BreadcrumbItem[],
};
