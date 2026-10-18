import { TaxForm } from '@/components/tax-form';
import type { Tax } from '@/types/tax';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({ tax }: { tax: Tax }) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <TaxForm tax={tax} />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Taxes', href: '/taxes' },
        { title: 'Edit Tax', href: '#' },
    ] satisfies BreadcrumbItem[],
};
