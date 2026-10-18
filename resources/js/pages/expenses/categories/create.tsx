import { ExpenseCategoryForm } from '@/components/expense-category-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    ExpenseBranchOption,
    ExpenseCompanyOption,
} from '@/types/expense';

export default function Create({
    companies,
    companyName,
    branchOptions,
}: {
    companies: ExpenseCompanyOption[];
    companyName: string | null;
    branchOptions: ExpenseBranchOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ExpenseCategoryForm
                companies={companies}
                companyName={companyName}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Expense Categories', href: '/expense-categories' },
        { title: 'Add Category', href: '/expense-categories/create' },
    ] satisfies BreadcrumbItem[],
};
