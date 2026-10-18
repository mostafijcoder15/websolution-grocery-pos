import { UserForm } from '@/components/user-form';
import type { UserBranch, UserCompany, UserRole } from '@/types/user';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    roles,
    branches,
    defaultCompanyId,
    passwordHint,
}: {
    companies: UserCompany[];
    roles: UserRole[];
    branches: UserBranch[];
    defaultCompanyId: number | null;
    passwordHint: string;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <UserForm
                companies={companies}
                initialRoles={roles}
                initialBranches={branches}
                defaultCompanyId={defaultCompanyId}
                passwordHint={passwordHint}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Users', href: '/admin/users' },
        { title: 'Add User', href: '/admin/users/create' },
    ] satisfies BreadcrumbItem[],
};
