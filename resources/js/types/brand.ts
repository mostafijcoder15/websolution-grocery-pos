import type { Paginated } from '@/types/company';

export type BrandCompany = { id: number; name: string };

export type Brand = {
    id: number;
    company_id: number;
    name: string;
    logo: string | null;
    logo_url: string | null;
    is_active: boolean;
    company?: { id: number; name: string; slug?: string };
    products_count?: number;
    created_at: string;
    updated_at: string;
};

export type BrandPage = Paginated<Brand>;

export type BrandSummary = {
    total: number;
    active: number;
    inactive: number;
};

export type BrandFilters = {
    search: string | null;
    status: string | null;
    sort: string | null;
    direction: string | null;
};
