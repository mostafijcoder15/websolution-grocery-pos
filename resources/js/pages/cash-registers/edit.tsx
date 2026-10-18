import { CashRegisterForm } from '@/components/cash-register-form';
import type {
    CashRegister,
    CashRegisterBranchOption,
    CashRegisterCompanyOption,
    CashRegisterUserOption,
} from '@/types/cash-register';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    register,
    companies,
    companyName,
    branchOptions,
    userOptions,
}: {
    register: CashRegister;
    companies: CashRegisterCompanyOption[];
    companyName: string | null;
    branchOptions: CashRegisterBranchOption[];
    userOptions: CashRegisterUserOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CashRegisterForm
                register={register}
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
        { title: 'Sales', href: '/cash-registers' },
        { title: 'Cash Registers', href: '/cash-registers' },
        { title: 'Edit Register', href: '#' },
    ] satisfies BreadcrumbItem[],
};
