import type { Paginated } from '@/types/company';

export type RolePermissionItem = {
    slug: string;
    name: string;
    description: string;
    selected?: boolean;
};

export type PermissionGroup = {
    group: string;
    label: string;
    permissions: RolePermissionItem[];
};

export type RoleCompany = { id: number; name: string };

export type ManagedRole = {
    id: number;
    company_id: number;
    name: string;
    slug: string;
    description: string | null;
    is_system: boolean;
    is_active: boolean;
    company?: RoleCompany | null;
    users_count?: number;
    active_users_count?: number;
    permissions_count?: number;
    created_at: string;
    updated_at: string;
};

export type ManagedRolePage = Paginated<ManagedRole>;

export type RoleFilters = {
    search: string;
    company_id: number | null;
    type: 'system' | 'company' | null;
    status: 'active' | 'inactive' | null;
    sort: 'name' | 'created' | 'updated' | 'users' | 'permissions';
    dir: 'asc' | 'desc';
    per_page: 10 | 25 | 50 | 100;
};

export type RoleAssignedUser = {
    id: number;
    name: string;
    email: string;
    is_active: boolean;
    branch?: { id: number; name: string } | null;
    pivot?: { created_at: string | null };
};

export type RoleCandidate = {
    id: number;
    name: string;
    email: string;
};

export type RoleShowPermissions = {
    canUpdate: boolean;
    canDelete: boolean;
    canAssignUsers: boolean;
};

export type PermissionBrowserItem = {
    slug: string;
    name: string;
    description: string;
    roles_count: number;
};

export type PermissionBrowserGroup = {
    group: string;
    label: string;
    permissions: PermissionBrowserItem[];
};
