import type { Paginated } from '@/types/company';

export type Currency = {
    id: number;
    code: string;
    name: string;
    symbol: string | null;
    decimal_places: number;
    is_base: boolean;
    is_active: boolean;
    created_at: string;
};

export type CurrencySummary = {
    total: number;
    active: number;
    inactive: number;
    base: string | null;
};

export type CurrencyUsage = {
    companies: number;
    documents: number;
};

export type CurrencyPage = Paginated<Currency>;
