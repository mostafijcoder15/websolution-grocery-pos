import { ExpenseCategoryForm } from '@/components/expense-category-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type {
    ExpenseBranchOption,
    ExpenseCategory,
    ExpenseCompanyOption,
} from '@/types/expense';

export default function Edit({
    category,
    companies,
    companyName,
    branchOptions,
}: {
    category: ExpenseCategory;
    companies: ExpenseCompanyOption[];
    companyName: string | null;
    branchOptions: ExpenseBranchOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <ExpenseCategoryForm
                category={category}
                companies={companies}
                companyName={companyName}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Expenses', href: '/expenses' },
        { title: 'Expense Categories', href: '/expense-categories' },
        { title: 'Edit Category', href: '#' },
    ] satisfies BreadcrumbItem[],
};
