import { CurrencyForm } from '@/components/currency-form';
import type { Currency } from '@/types/currency';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    currency,
    existingBase,
}: {
    currency: Currency;
    existingBase: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CurrencyForm currency={currency} existingBase={existingBase} />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Currencies', href: '/admin/currencies' },
        { title: 'Edit Currency', href: '#' },
    ] satisfies BreadcrumbItem[],
};
