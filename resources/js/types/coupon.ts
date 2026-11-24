import type { Paginated } from '@/types/company';
import type { DiscountType, DiscountApplicableOn } from '@/types/discount';

export type CouponCompany = { id: number; name: string };

export type CouponDiscount = {
    id: number;
    name: string;
    description?: string | null;
    discount_type: DiscountType;
    discount_value: string;
    applicable_on: DiscountApplicableOn;
    min_purchase_amount?: string | null;
    max_discount_amount?: string | null;
    valid_from?: string;
    valid_until?: string;
    usage_count?: number;
    max_usage_count?: number | null;
    is_active?: boolean;
};

export type CouponDiscountOption = {
    id: number;
    name: string;
    discount_type: DiscountType;
    discount_value: string;
    applicable_on: DiscountApplicableOn;
    valid_until: string | null;
};

export type Coupon = {
    id: number;
    company_id: number;
    code: string;
    discount_id: number;
    is_used: boolean;
    used_on: string | null;
    used_by_customer_id: number | null;
    company?: CouponCompany;
    discount?: CouponDiscount;
    usedByCustomer?: { id: number; name: string; phone: string | null };
    created_at: string;
    updated_at?: string;
};

export type CouponPage = Paginated<Coupon>;

export type CouponSummary = {
    total: number;
    available: number;
    used: number;
};

export type CouponFilters = {
    search: string | null;
    status: string | null;
    sort: string | null;
    direction: string | null;
};
