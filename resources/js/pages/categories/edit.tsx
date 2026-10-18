import { CategoryForm } from '@/components/category-form';
import type {
    Category,
    CategoryCompany,
    CategoryParentOption,
    CategoryTaxOption,
} from '@/types/category';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    category,
    parentOptions,
    taxOptions,
    companies,
    companyName,
}: {
    category: Category;
    parentOptions: CategoryParentOption[];
    taxOptions: CategoryTaxOption[];
    companies: CategoryCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <CategoryForm
                category={category}
                parentOptions={parentOptions}
                taxOptions={taxOptions}
                companies={companies}
                companyName={companyName}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Categories', href: '/categories' },
        { title: 'Edit Category', href: '#' },
    ] satisfies BreadcrumbItem[],
};
