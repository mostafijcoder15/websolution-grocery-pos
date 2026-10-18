import type { Paginated } from '@/types/company';

export type CustomerGroup = {
    id: number;
    company_id: number;
    company?: { id: number; name: string };
    name: string;
    discount_percent: string | number | null;
    is_default: boolean;
    is_active: boolean;
    customers_count?: number;
    created_at: string;
    updated_at: string;
};

export type CustomerGroupPage = Paginated<CustomerGroup>;

export type CustomerGroupFilters = {
    search: string | null;
    status: string | null;
};

export type CustomerGroupSummary = {
    total: number;
    active: number;
    inactive: number;
};

export type GroupCompany = { id: number; name: string };
