import type { Paginated } from '@/types/company';

export type DiscountType =
    | 'percentage'
    | 'fixed_amount'
    | 'buy_x_get_y'
    | 'bundle';

export type DiscountApplicableOn =
    | 'all'
    | 'products'
    | 'categories'
    | 'customers';

export type DiscountCompany = { id: number; name: string };
export type DiscountBranch = { id: number; name: string; company_id: number };

export type DiscountTarget = {
    id: number;
    type: 'product' | 'category' | 'customer';
    name: string;
    meta: string | null;
};

export type DiscountOption = { id: number; name: string; meta: string | null };

export type Discount = {
    id: number;
    company_id: number;
    name: string;
    description: string | null;
    discount_type: DiscountType;
    discount_value: string;
    applicable_on: DiscountApplicableOn;
    min_purchase_amount: string | null;
    max_discount_amount: string | null;
    valid_from: string;
    valid_until: string;
    usage_count: number;
    max_usage_count: number | null;
    is_active: boolean;
    company?: DiscountCompany;
    targets_count?: number;
    target_count?: number;
    created_at: string;
    updated_at: string;
};

export type DiscountPage = Paginated<Discount>;

export type DiscountSummary = {
    total: number;
    active: number;
    inactive: number;
    running: number;
    upcoming: number;
    expired: number;
};

export type DiscountFilters = {
    search: string | null;
    status: string | null;
    type: string | null;
    applicableOn: string | null;
    sort: string | null;
    direction: string | null;
};

export type DiscountTypeOption = { value: DiscountType; label: string };
export type DiscountApplicableOnOption = {
    value: DiscountApplicableOn;
    label: string;
};
