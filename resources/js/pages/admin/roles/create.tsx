import { RoleForm } from '@/components/role-form';
import type { PermissionGroup, RoleCompany } from '@/types/role';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    defaultCompanyId,
    isPlatform,
    permissionGroups,
}: {
    companies: RoleCompany[];
    defaultCompanyId: number | null;
    isPlatform: boolean;
    permissionGroups: PermissionGroup[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
            <RoleForm
                companies={companies}
                defaultCompanyId={defaultCompanyId}
                isPlatform={isPlatform}
                permissionGroups={permissionGroups}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Roles & Permissions', href: '/admin/roles' },
        { title: 'Create Role', href: '/admin/roles/create' },
    ] satisfies BreadcrumbItem[],
};
