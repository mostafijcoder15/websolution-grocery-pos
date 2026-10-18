import { BranchForm } from '@/components/branch-form';
import type { BranchCompany, BranchManager } from '@/types/branch';
import type { BreadcrumbItem } from '@/types/navigation';
export default function Create({
    companies,
    managers,
    hasMainBranch,
}: {
    companies: BranchCompany[];
    managers: BranchManager[];
    hasMainBranch: boolean;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <BranchForm
                companies={companies}
                managers={managers}
                hasMainBranch={hasMainBranch}
            />
        </main>
    );
}
Create.layout = {
    breadcrumbs: [
        { title: 'Branches', href: '/admin/branches' },
        { title: 'Create Branch', href: '/admin/branches/create' },
    ] satisfies BreadcrumbItem[],
};
