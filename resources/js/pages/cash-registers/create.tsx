import { CashRegisterForm } from '@/components/cash-register-form';
import type {
    CashRegisterBranchOption,
    CashRegisterCompanyOption,
    CashRegisterUserOption,
} from '@/types/cash-register';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyName,
    branchOptions,
    userOptions,
}: {
    companies: CashRegisterCompanyOption[];
    companyName: string | null;
    branchOptions: CashRegisterBranchOption[];
    userOptions: CashRegisterUserOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CashRegisterForm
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
        { title: 'Sales', href: '/cash-registers' },
        { title: 'Cash Registers', href: '/cash-registers' },
        { title: 'Add Register', href: '/cash-registers/create' },
    ] satisfies BreadcrumbItem[],
};
