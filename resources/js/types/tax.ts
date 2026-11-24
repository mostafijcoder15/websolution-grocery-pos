import type { Paginated } from '@/types/company';

export type TaxProduct = {
    id: number;
    name: string;
    sku?: string | null;
    code?: string | null;
    is_active: boolean;
};

export type Tax = {
    id: number;
    company_id: number;
    name: string;
    code: string | null;
    rate: string | number;
    type: 'percentage' | 'fixed';
    is_compound: boolean;
    is_active: boolean;
    products_count?: number;
    products?: TaxProduct[];
    created_at: string;
    updated_at: string;
};

export type TaxFilters = {
    search: string | null;
    status: string | null;
    type: string | null;
};
export type TaxPage = Paginated<Tax>;
export type TaxSummary = { total: number; active: number; inactive: number };
