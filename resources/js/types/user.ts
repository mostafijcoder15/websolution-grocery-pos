import type { Paginated } from '@/types/company';

export type UserRole = {
    id: number;
    name: string;
    slug: string;
    permissions?: UserPermission[];
};

export type UserPermission = {
    id: number;
    name: string;
    slug: string;
    group: string | null;
};

export type UserCompany = { id: number; name: string };

export type UserBranch = { id: number; company_id: number; name: string };

export type ManagedUser = {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    avatar: string | null;
    email_verified_at: string | null;
    company_id: number | null;
    branch_id: number | null;
    company?: UserCompany | null;
    branch?: UserBranch | null;
    roles?: UserRole[];
    createdBy?: { id: number; name: string; email?: string | null } | null;
    is_active: boolean;
    last_login_at: string | null;
    deleted_at: string | null;
    created_at: string;
    updated_at: string;
};

export type UserSummary = {
    sales: number;
    payments: number;
    sales_returns: number;
    purchases: number;
    expenses: number;
};

export type ManagedUserPage = Paginated<ManagedUser>;

export type UserFilters = {
    search: string;
    status: 'active' | 'inactive' | null;
    role_id: number | null;
    company_id: number | null;
    branch_id: number | null;
    date: 'today' | 'week' | 'month' | 'custom' | null;
    from: string | null;
    to: string | null;
    sort: 'name' | 'email' | 'status' | 'created' | 'last_login';
    dir: 'asc' | 'desc';
    per_page: 10 | 20 | 50 | 100;
};

export type UserEmployee = {
    id: number;
    employee_code: string | null;
    designation: string | null;
    department: string | null;
    hire_date: string | null;
    is_active: boolean;
};

export type UserActivity = {
    id: number;
    action: string;
    entity_type: string;
    entity_id: number | null;
    old_data: Record<string, unknown> | null;
    new_data: Record<string, unknown> | null;
    created_at: string;
    user?: { id: number; name: string } | null;
};

export type UserShowPermissions = {
    canUpdate: boolean;
    canToggleStatus: boolean;
    canResetPassword: boolean;
    canDelete: boolean;
    canRestore: boolean;
    canManageRoles: boolean;
    isSelf: boolean;
};
