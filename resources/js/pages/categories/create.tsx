import { CategoryForm } from '@/components/category-form';
import type {
    CategoryCompany,
    CategoryParentOption,
    CategoryTaxOption,
} from '@/types/category';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    parentOptions,
    taxOptions,
    companies,
    companyName,
}: {
    parentOptions: CategoryParentOption[];
    taxOptions: CategoryTaxOption[];
    companies: CategoryCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CategoryForm
                parentOptions={parentOptions}
                taxOptions={taxOptions}
                companies={companies}
                companyName={companyName}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Categories', href: '/categories' },
        { title: 'Add Category', href: '/categories/create' },
    ] satisfies BreadcrumbItem[],
};
