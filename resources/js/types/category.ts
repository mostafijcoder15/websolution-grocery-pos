import type { Paginated } from '@/types/company';

export type CategoryParentOption = {
    id: number;
    name: string;
    level: number;
    parent_id: number | null;
    path: string;
};

export type CategoryTaxOption = {
    code: string;
    name: string;
    rate: string;
};

export type CategoryCompany = { id: number; name: string };

export type Category = {
    id: number;
    company_id: number;
    parent_id: number | null;
    name: string;
    slug: string | null;
    image: string | null;
    image_url: string | null;
    icon: string | null;
    level: number | null;
    sort_order: number | null;
    tax_profile: string | null;
    require_expiry_entry: boolean;
    require_batch_entry: boolean;
    is_active: boolean;
    parent?: { id: number; name: string; slug?: string | null } | null;
    company?: { id: number; name: string; slug?: string };
    children?: Category[];
    children_count?: number;
    products_count?: number;
    created_at: string;
    updated_at: string;
};

export type CategoryPage = Paginated<Category>;

export type CategorySummary = {
    total: number;
    active: number;
    inactive: number;
    roots: number;
};

export type CategoryFilters = {
    search: string | null;
    status: string | null;
    parent: string | number | null;
    expiry: string | null;
    batch: string | null;
    sort: string | null;
    direction: string | null;
};
