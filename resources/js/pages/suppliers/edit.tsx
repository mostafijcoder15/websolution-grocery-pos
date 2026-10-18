import { SupplierForm } from '@/components/supplier-form';
import type { BreadcrumbItem } from '@/types/navigation';
import type { BranchOption, CompanyOption, Supplier } from '@/types/supplier';

export default function Edit({
    supplier,
    companies,
    companyName,
    branchOptions,
}: {
    supplier: Supplier;
    companies: CompanyOption[];
    companyName: string | null;
    branchOptions: BranchOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <SupplierForm
                supplier={supplier}
                companies={companies}
                companyName={companyName}
                branchOptions={branchOptions}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Purchases', href: '/suppliers' },
        { title: 'Suppliers', href: '/suppliers' },
        { title: 'Edit Supplier', href: '#' },
    ] satisfies BreadcrumbItem[],
};
