import type { Paginated } from '@/types/company';

export type StockTakeItem = {
    id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    batch_id: number | null;
    batch?: {
        id: number;
        batch_no: string;
        expiry_date?: string | null;
    } | null;
    system_quantity: string | number;
    physical_quantity: string | number | null;
    difference: string | number | null;
    unit_cost: string | number | null;
    difference_value: string | number | null;
};

export type StockTake = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    warehouse_id: number;
    warehouse?: { id: number; name: string } | null;
    company?: { id: number; name: string };
    stock_take_no: string | null;
    take_date: string | null;
    notes: string | null;
    status: 'in_progress' | 'pending_approval' | 'approved' | 'cancelled';
    started_by_user?: { id: number; name: string } | null;
    startedBy?: { id: number; name: string } | null;
    approver?: { id: number; name: string } | null;
    cancelledBy?: { id: number; name: string } | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    started_at: string | null;
    approved_at: string | null;
    items?: StockTakeItem[];
    items_count?: number;
    created_at: string;
    updated_at: string;
};

export type StockTakePage = Paginated<StockTake>;

export type StockTakeFilters = {
    search: string | null;
    status: string | null;
    warehouse: string | null;
    date_from: string | null;
    date_to: string | null;
};

export type StockTakeSummary = {
    lines: number;
    counted: number;
    remaining: number;
    matched: number;
    shortage: number;
    surplus: number;
    variance: number;
    shortage_value: string | number;
    surplus_value: string | number;
};

export type TakeProduct = { id: number; name: string; code: string };

export type TakeNamedOption = { id: number; name: string };

export function takeNo(take: StockTake): string {
    return take.stock_take_no ?? `STK-${take.id}`;
}
