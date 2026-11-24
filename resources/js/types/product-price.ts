import type { Paginated } from '@/types/company';

export type ProductPriceType = 'retail' | 'wholesale' | 'branch';

export type ProductPriceStatus =
    | 'draft'
    | 'pending_approval'
    | 'approved'
    | 'rejected';

export type ProductPriceOption = {
    id: number;
    name: string;
    code: string | null;
    sku: string | null;
};

export type BranchPriceOption = { id: number; name: string };

export type ProductPrice = {
    id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        price?: string | number | null;
        wholesale_price?: string | number | null;
    } | null;
    price_type: ProductPriceType;
    branch_id: number | null;
    branch?: { id: number; name: string } | null;
    effective_from: string | null;
    effective_to: string | null;
    price: string | number;
    status: ProductPriceStatus;
    approved_by: number | null;
    approver?: { id: number; name: string } | null;
    approved_at: string | null;
    creator?: { id: number; name: string } | null;
    created_at: string;
    updated_at: string;
};

export type PriceHistoryEntry = {
    id: number;
    price_type: string;
    old_price: string | number;
    new_price: string | number;
    change_reason: string | null;
    effective_date: string | null;
    changed_by: number | null;
    changed_by_name?: string;
    changedBy?: { id: number; name: string } | null;
    created_at: string;
};

export type ProductPriceFilters = {
    search: string | null;
    price_type: string | null;
    status: string | null;
    branch: string | null;
    product: string | null;
};

export type ProductPricePage = Paginated<ProductPrice>;

export type ProductPriceSummary = {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
};
