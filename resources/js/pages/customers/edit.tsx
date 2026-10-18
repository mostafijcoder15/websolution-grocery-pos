import { CustomerForm } from '@/components/customer-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Customer,
    CustomerBranchOption,
    CustomerCompany,
    CustomerGroupOption,
} from '@/types/customer';

export default function Edit({
    customer,
    companies,
    companyName,
    groupOptions,
    branchOptions,
}: {
    customer: Customer;
    companies: CustomerCompany[];
    companyName: string | null;
    groupOptions: CustomerGroupOption[];
    branchOptions: CustomerBranchOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CustomerForm
                customer={customer}
                companies={companies}
                companyName={companyName}
                groupOptions={groupOptions}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Customers', href: '/customers' },
        { title: 'All Customers', href: '/customers' },
        { title: 'Edit Customer', href: '#' },
    ] satisfies BreadcrumbItem[],
};
