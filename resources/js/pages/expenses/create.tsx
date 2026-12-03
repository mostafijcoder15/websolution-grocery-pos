import { ExpenseForm } from '@/components/expense-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    ExpenseBranchOption,
    ExpenseCategoryOption,
    ExpenseCompanyOption,
    ExpenseSessionOption,
} from '@/types/expense';

export default function Create({
    companies,
    companyName,
    companyCurrency,
    branchOptions,
    categoryOptions,
    sessionOptions,
    paymentMethods,
}: {
    companies: ExpenseCompanyOption[];
    companyName: string | null;
    companyCurrency: string | null;
    branchOptions: ExpenseBranchOption[];
    categoryOptions: ExpenseCategoryOption[];
    sessionOptions: ExpenseSessionOption[];
    paymentMethods: string[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ExpenseForm
                companies={companies}
                companyName={companyName}
                companyCurrency={companyCurrency}
                branchOptions={branchOptions}
                categoryOptions={categoryOptions}
                sessionOptions={sessionOptions}
                paymentMethods={paymentMethods}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Expense List', href: '/expenses' },
        { title: 'Add Expense', href: '/expenses/create' },
    ] satisfies BreadcrumbItem[],
};
