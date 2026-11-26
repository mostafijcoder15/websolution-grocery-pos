import type { Paginated } from '@/types/company';

export type UnitCompany = { id: number; name: string };

export type Unit = {
    id: number;
    company_id: number;
    name: string;
    short_code: string | null;
    base_type: string | null;
    decimal_places: number | null;
    is_active: boolean;
    company?: { id: number; name: string; slug?: string };
    outgoing_conversions?: UnitConversion[];
    incoming_conversions?: UnitConversion[];
    outgoing_conversions_count?: number;
    incoming_conversions_count?: number;
    products_count?: number;
    purchase_products_count?: number;
    created_at: string;
    updated_at: string;
};

export type UnitConversion = {
    id: number;
    company_id: number;
    product_id: number | null;
    from_unit_id: number;
    to_unit_id: number;
    factor: string | number;
    from_unit?: {
        id: number;
        name: string;
        short_code?: string | null;
        base_type?: string | null;
    } | null;
    to_unit?: {
        id: number;
        name: string;
        short_code?: string | null;
        base_type?: string | null;
    } | null;
    product?: { id: number; name: string } | null;
    created_at: string;
    updated_at: string;
};

export type UnitOption = {
    id: number;
    name: string;
    short_code: string | null;
    base_type: string | null;
    is_active: boolean;
};

export type ConversionProductOption = { id: number; name: string };

export type UnitPage = Paginated<Unit>;
export type UnitConversionPage = Paginated<UnitConversion>;

export type UnitSummary = {
    total: number;
    active: number;
    inactive: number;
    quantity: number;
    packaging: number;
    weight: number;
    volume: number;
    length: number;
};

export type UnitFilters = {
    search: string | null;
    base_type: string | null;
    status: string | null;
    sort: string | null;
    direction: string | null;
};

export type ConversionFilters = {
    search: string | null;
    scope: string | null;
    product_id: string | number | null;
    unit_id: string | number | null;
    sort: string | null;
    direction: string | null;
};

export const BASE_TYPE_LABELS: Record<string, string> = {
    quantity: 'Quantity',
    packaging: 'Packaging',
    weight: 'Weight',
    volume: 'Volume',
    length: 'Length',
};
