import type { Paginated } from '@/types/company';

export type PromotionCompany = { id: number; name: string };
export type PromotionBranch = { id: number; name: string; company_id: number };
export type PromotionProduct = {
    id: number;
    name: string;
    sku: string | null;
    code: string | null;
};
export type PromotionCategory = { id: number; name: string; slug: string };
export type PromotionCustomerGroup = {
    id: number;
    name: string;
    discount_percent: string | null;
};

export type Promotion = {
    id: number;
    company_id: number;
    branch_id: number | null;
    name: string;
    description: string | null;
    type: 'percentage' | 'fixed' | 'bxgy' | 'promotional_price';
    value: string;
    buy_quantity: number | null;
    get_quantity: number | null;
    get_discount_percent: string | null;
    min_quantity: number | null;
    min_amount: string | null;
    start_date: string;
    end_date: string;
    stackable: boolean;
    priority: number;
    max_uses_total: number | null;
    max_uses_per_customer: number | null;
    current_uses: number;
    is_active: boolean;
    company?: PromotionCompany;
    branch?: PromotionBranch;
    products?: PromotionProduct[];
    categories?: PromotionCategory[];
    customer_groups?: PromotionCustomerGroup[];
    product_count?: number;
    created_at: string;
    updated_at: string;
};

export type PromotionPage = Paginated<Promotion>;

export type PromotionSummary = {
    total: number;
    active: number;
    inactive: number;
    running: number;
    upcoming: number;
    expired: number;
};

export type PromotionFilters = {
    search: string | null;
    status: string | null;
    type: string | null;
    sort: string | null;
    direction: string | null;
};

export type PromotionTypeOption = {
    value: 'percentage' | 'fixed' | 'bxgy' | 'promotional_price';
    label: string;
};
