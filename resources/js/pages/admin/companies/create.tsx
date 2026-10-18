import { CompanyForm } from '@/components/company-form';
import type { CompanyCurrencyOption } from '@/types/company';
import type { BreadcrumbItem } from '@/types/navigation';

type Props = {
    currencies: CompanyCurrencyOption[];
    timezones: string[];
};

export default function Create({ currencies, timezones }: Props) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CompanyForm currencies={currencies} timezones={timezones} />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Companies', href: '/admin/company' },
        { title: 'Create Company', href: '/admin/company/create' },
    ] satisfies BreadcrumbItem[],
};
