import { CompanyForm } from '@/components/company-form';
import type { Company, CompanyCurrencyOption } from '@/types/company';
import type { BreadcrumbItem } from '@/types/navigation';

type Props = {
    company: Company;
    currencies: CompanyCurrencyOption[];
    timezones: string[];
};

export default function Edit({ company, currencies, timezones }: Props) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CompanyForm
                company={company}
                currencies={currencies}
                timezones={timezones}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Companies', href: '/admin/company' },
        { title: 'Edit Company', href: '#' },
    ] satisfies BreadcrumbItem[],
};
