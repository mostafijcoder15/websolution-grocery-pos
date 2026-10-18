import type { Paginated } from '@/types/company';

export type AuditLog = {
    id: number;
    company_id: number;
    company?: { id: number; name: string } | null;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    user_id: number;
    user?: { id: number; name: string } | null;
    action: string;
    entity_type: string;
    entity_id: number | null;
    old_data: Record<string, unknown> | null;
    new_data: Record<string, unknown> | null;
    ip_address: string | null;
    user_agent: string | null;
    created_at: string;
};

export type AuditLogPage = Paginated<AuditLog>;

export type AuditLogFilters = {
    search: string | null;
    entity_type: string | null;
    branch: string | null;
    user: string | null;
    from: string | null;
    to: string | null;
};

export type AuditLogBranchOption = { id: number; name: string };

export type AuditLogUserOption = { id: number; name: string };
