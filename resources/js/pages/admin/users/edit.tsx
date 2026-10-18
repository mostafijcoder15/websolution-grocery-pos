import { UserForm } from '@/components/user-form';
import type { ManagedUser, UserBranch, UserRole } from '@/types/user';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    user,
    roles,
    branches,
    canAssignAccess,
    passwordHint,
}: {
    user: ManagedUser;
    roles: UserRole[];
    branches: UserBranch[];
    canAssignAccess: boolean;
    passwordHint: string;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <UserForm
                user={user}
                companies={[]}
                initialRoles={roles}
                initialBranches={branches}
                defaultCompanyId={user.company_id}
                canAssignAccess={canAssignAccess}
                passwordHint={passwordHint}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Users', href: '/admin/users' },
        { title: 'Edit User', href: '#' },
    ] satisfies BreadcrumbItem[],
};
