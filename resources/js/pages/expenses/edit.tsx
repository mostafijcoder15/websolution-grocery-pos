import { ExpenseForm } from '@/components/expense-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    Expense,
    ExpenseBranchOption,
    ExpenseCategoryOption,
    ExpenseCompanyOption,
    ExpenseSessionOption,
} from '@/types/expense';

export default function Edit({
    expense,
    companies,
    companyName,
    companyCurrency,
    branchOptions,
    categoryOptions,
    sessionOptions,
    paymentMethods,
}: {
    expense: Expense;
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
                expense={expense}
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

Edit.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Expense List', href: '/expenses' },
        { title: 'Edit Expense', href: '#' },
    ] satisfies BreadcrumbItem[],
};
