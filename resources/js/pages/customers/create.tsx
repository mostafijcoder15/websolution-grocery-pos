import { CustomerForm } from '@/components/customer-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    CustomerBranchOption,
    CustomerCompany,
    CustomerGroupOption,
} from '@/types/customer';

export default function Create({
    companies,
    companyName,
    groupOptions,
    branchOptions,
}: {
    companies: CustomerCompany[];
    companyName: string | null;
    groupOptions: CustomerGroupOption[];
    branchOptions: CustomerBranchOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CustomerForm
                companies={companies}
                companyName={companyName}
                groupOptions={groupOptions}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers' },
        { title: 'All Customers', href: '/customers' },
        { title: 'New Customer', href: '/customers/create' },
    ] satisfies BreadcrumbItem[],
};
