import type { Paginated } from '@/types/company';

export type BranchManager = {
    id: number;
    company_id?: number;
    name: string;
    email?: string | null;
    phone?: string | null;
};
export type BranchCompany = { id: number; name: string };
export type OpeningDay = {
    is_open: boolean;
    open: string | null;
    close: string | null;
};
export type Branch = {
    id: number;
    company_id: number;
    name: string;
    code: string;
    address: string | null;
    phone: string | null;
    tax_registration_number: string | null;
    latitude: string | null;
    longitude: string | null;
    opening_hours: Record<string, OpeningDay> | null;
    manager_id: number | null;
    manager?: BranchManager | null;
    company?: BranchCompany;
    is_main: boolean;
    is_active: boolean;
    created_at: string;
};
export type BranchPage = Paginated<Branch>;
