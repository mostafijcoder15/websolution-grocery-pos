import { CommissionForm } from '@/components/commission-form';
import type {
    CommissionBranchOption,
    CommissionCompanyOption,
    CommissionEmployeeOption,
} from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyName,
    companyCurrency,
    branchOptions,
    employeeOptions,
}: {
    companies: CommissionCompanyOption[];
    companyName: string | null;
    companyCurrency: string | null;
    branchOptions: CommissionBranchOption[];
    employeeOptions: CommissionEmployeeOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CommissionForm
                companies={companies}
                companyName={companyName}
                companyCurrency={companyCurrency}
                branchOptions={branchOptions}
                employeeOptions={employeeOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Employee Commissions', href: '/expenses/commissions' },
        { title: 'Record Commission', href: '/expenses/commissions/create' },
    ] satisfies BreadcrumbItem[],
};
