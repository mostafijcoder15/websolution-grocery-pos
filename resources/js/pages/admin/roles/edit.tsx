import { RoleForm } from '@/components/role-form';
import type { ManagedRole, PermissionGroup } from '@/types/role';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    role,
    isPlatform,
    permissionGroups,
}: {
    role: ManagedRole;
    isPlatform: boolean;
    permissionGroups: PermissionGroup[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
            <RoleForm
                role={role}
                companies={[]}
                defaultCompanyId={role.company_id}
                isPlatform={isPlatform}
                permissionGroups={permissionGroups}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Roles & Permissions', href: '/admin/roles' },
        { title: 'Edit Role', href: '#' },
    ] satisfies BreadcrumbItem[],
};
