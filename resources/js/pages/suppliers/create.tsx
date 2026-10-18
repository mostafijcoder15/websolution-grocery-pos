import { SupplierForm } from '@/components/supplier-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type { BranchOption, CompanyOption } from '@/types/supplier';

export default function Create({
    companies,
    companyName,
    branchOptions,
}: {
    companies: CompanyOption[];
    companyName: string | null;
    branchOptions: BranchOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <SupplierForm
                companies={companies}
                companyName={companyName}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/suppliers' },
        { title: 'Suppliers', href: '/suppliers' },
        { title: 'Add Supplier', href: '/suppliers/create' },
    ] satisfies BreadcrumbItem[],
};
