import { CustomerGroupForm } from '@/components/customer-group-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    CustomerGroup,
    GroupCompany,
} from '@/types/customer-group';

export default function Edit({
    group,
    companies,
    companyName,
}: {
    group: CustomerGroup;
    companies: GroupCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CustomerGroupForm
                group={group}
                companies={companies}
                companyName={companyName}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers/groups' },
        { title: 'Customer Groups', href: '/customers/groups' },
        { title: 'Edit Group', href: '#' },
    ] satisfies BreadcrumbItem[],
};
