import type { Paginated } from '@/types/company';

export type ManufacturerCompany = { id: number; name: string };

export type Manufacturer = {
    id: number;
    company_id: number;
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    postal_code: string | null;
    country: string | null;
    is_active: boolean;
    company?: { id: number; name: string; slug?: string };
    products_count?: number;
    created_at: string;
    updated_at: string;
};

export type ManufacturerPage = Paginated<Manufacturer>;

export type ManufacturerSummary = {
    total: number;
    active: number;
    inactive: number;
};

export type ManufacturerFilters = {
    search: string | null;
    status: string | null;
    sort: string | null;
    direction: string | null;
};
