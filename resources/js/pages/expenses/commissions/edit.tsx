import { CommissionForm } from '@/components/commission-form';
import type {
    CommissionBranchOption,
    CommissionCompanyOption,
    CommissionEmployeeOption,
    EmployeeCommission,
} from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    commission,
    companies,
    companyName,
    companyCurrency,
    branchOptions,
    employeeOptions,
}: {
    commission: EmployeeCommission;
    companies: CommissionCompanyOption[];
    companyName: string | null;
    companyCurrency: string | null;
    branchOptions: CommissionBranchOption[];
    employeeOptions: CommissionEmployeeOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CommissionForm
                commission={commission}
                companies={companies}
                companyName={companyName}
                companyCurrency={companyCurrency}
                branchOptions={branchOptions}
                employeeOptions={employeeOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Employee Commissions', href: '/expenses/commissions' },
        { title: 'Edit Commission', href: '#' },
    ] satisfies BreadcrumbItem[],
};
