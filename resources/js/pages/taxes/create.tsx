import { TaxForm } from '@/components/tax-form';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create() {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <TaxForm />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Taxes', href: '/taxes' },
        { title: 'Add Tax', href: '/taxes/create' },
    ] satisfies BreadcrumbItem[],
};
