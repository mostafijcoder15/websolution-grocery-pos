import { EmployeeForm } from '@/components/employee-form';
import type {
    CommissionBranchOption,
    CommissionCompanyOption,
    CommissionUserOption,
} from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyName,
    branchOptions,
    userOptions,
}: {
    companies: CommissionCompanyOption[];
    companyName: string | null;
    branchOptions: CommissionBranchOption[];
    userOptions: CommissionUserOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <EmployeeForm
                companies={companies}
                companyName={companyName}
                branchOptions={branchOptions}
                userOptions={userOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Management', href: '/employees' },
        { title: 'Employees', href: '/employees' },
        { title: 'Add Employee', href: '/employees/create' },
    ] satisfies BreadcrumbItem[],
};
