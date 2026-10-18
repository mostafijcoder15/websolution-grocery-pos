import { CurrencyForm } from '@/components/currency-form';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    existingBase,
}: {
    existingBase: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CurrencyForm existingBase={existingBase} />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Currencies', href: '/admin/currencies' },
        { title: 'Create Currency', href: '/admin/currencies/create' },
    ] satisfies BreadcrumbItem[],
};
