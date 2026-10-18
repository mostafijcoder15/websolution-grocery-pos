import { EmployeeForm } from '@/components/employee-form';
import type {
    CommissionBranchOption,
    CommissionCompanyOption,
    CommissionUserOption,
    Employee,
} from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    employee,
    companies,
    companyName,
    branchOptions,
    userOptions,
}: {
    employee: Employee;
    companies: CommissionCompanyOption[];
    companyName: string | null;
    branchOptions: CommissionBranchOption[];
    userOptions: CommissionUserOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <EmployeeForm
                employee={employee}
                companies={companies}
                companyName={companyName}
                branchOptions={branchOptions}
                userOptions={userOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Management', href: '/employees' },
        { title: 'Employees', href: '/employees' },
        { title: 'Edit Employee', href: '#' },
    ] satisfies BreadcrumbItem[],
};
