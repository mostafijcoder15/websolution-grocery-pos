import { CustomerGroupForm } from '@/components/customer-group-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type { GroupCompany } from '@/types/customer-group';

export default function Create({
    companies,
    companyName,
}: {
    companies: GroupCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CustomerGroupForm
                companies={companies}
                companyName={companyName}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers/groups' },
        { title: 'Customer Groups', href: '/customers/groups' },
        { title: 'New Group', href: '/customers/groups/create' },
    ] satisfies BreadcrumbItem[],
};
