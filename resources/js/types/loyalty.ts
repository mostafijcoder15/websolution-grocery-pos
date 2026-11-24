import type { Paginated } from '@/types/company';

export type LoyaltyCompany = { id: number; name: string };

export type LoyaltyMember = {
    id: number;
    name: string;
    phone: string | null;
    loyalty_points: number;
};

export type LoyaltyTransaction = {
    id: number;
    company_id: number;
    customer_id: number;
    program_id: number;
    sale_id: number | null;
    points: number;
    type: 'earn' | 'redeem' | 'expire' | 'adjust';
    balance_after: number;
    note: string | null;
    created_at: string;
    customer?: { id: number; name: string; phone: string | null };
    sale?: { id: number; sale_no: string } | null;
};

export type LoyaltyProgram = {
    id: number;
    company_id: number;
    name: string;
    points_per_currency: string;
    redemption_rate: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    company?: LoyaltyCompany;
    transactions_count?: number;
    members_count?: number;
    transactions_sum_points?: number | null;
};

export type LoyaltyProgramPage = Paginated<LoyaltyProgram>;

export type LoyaltyFilters = {
    search: string | null;
    status: string | null;
};
