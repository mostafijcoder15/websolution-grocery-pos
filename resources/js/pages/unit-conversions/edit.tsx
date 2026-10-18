import { ConversionForm } from '@/components/conversion-form';
import type {
    ConversionProductOption,
    UnitConversion,
    UnitOption,
} from '@/types/unit';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    conversion,
    unitOptions,
    productOptions,
}: {
    conversion: UnitConversion;
    unitOptions: UnitOption[];
    productOptions: ConversionProductOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ConversionForm
                conversion={conversion}
                unitOptions={unitOptions}
                productOptions={productOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Units', href: '/units' },
        { title: 'Conversions', href: '/unit-conversions' },
        { title: 'Edit Conversion', href: '#' },
    ] satisfies BreadcrumbItem[],
};
