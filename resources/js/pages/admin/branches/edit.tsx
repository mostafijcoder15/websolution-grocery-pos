import { BranchForm } from '@/components/branch-form';
import type { Branch, BranchCompany, BranchManager } from '@/types/branch';
import type { BreadcrumbItem } from '@/types/navigation';
export default function Edit({
    branch,
    companies,
    managers,
    hasMainBranch,
}: {
    branch: Branch;
    companies: BranchCompany[];
    managers: BranchManager[];
    hasMainBranch: boolean;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <BranchForm
                branch={branch}
                companies={companies}
                managers={managers}
                hasMainBranch={hasMainBranch}
            />
        </main>
    );
}
Edit.layout = {
    breadcrumbs: [
        { title: 'Branches', href: '/admin/branches' },
        { title: 'Edit Branch', href: '#' },
    ] satisfies BreadcrumbItem[],
};
