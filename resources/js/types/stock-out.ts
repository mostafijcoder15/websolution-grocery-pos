import type { Paginated } from '@/types/company';

export type StockOutItem = {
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
    batch_number: string | null;
    expiry_date: string | null;
    unit_id: number | null;
    unit?: { id: number; name: string; short_code: string | null } | null;
    quantity: string | number;
    unit_cost: string | number | null;
    line_total: string | number | null;
    notes: string | null;
};

export type StockOut = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    warehouse_id: number;
    warehouse?: { id: number; name: string } | null;
    stock_out_no: string | null;
    company?: { id: number; name: string };
    reason_type: string;
    stock_out_date: string | null;
    reference_number: string | null;
    notes: string | null;
    total_quantity: string | number | null;
    total_value: string | number | null;
    status: 'draft' | 'confirmed' | 'cancelled';
    creator?: { id: number; name: string } | null;
    confirmer?: { id: number; name: string } | null;
    confirmed_at: string | null;
    cancelledBy?: { id: number; name: string } | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    items?: StockOutItem[];
    items_count?: number;
    created_at: string;
    updated_at: string;
};

export type StockOutPage = Paginated<StockOut>;

export type StockOutFilters = {
    search: string | null;
    status: string | null;
    reason: string | null;
    warehouse: string | null;
};

export type StockOutProduct = {
    id: number;
    name: string;
    code: string;
};

export type StockOutBatchOption = {
    id: number;
    batch_no: string;
    expiry_date: string | null;
    remaining_qty: string | number;
    available: string;
    unit_cost: string | number | null;
};

export type StockOutSearchResult = {
    id: number;
    name: string;
    code: string;
    sku: string | null;
    unit: string | null;
    unit_id: number | null;
    track_batch: boolean;
    has_expiry: boolean;
    barcodes: string[];
    available: string | null;
};

export function entryNo(entry: StockOut): string {
    return entry.stock_out_no ?? `STO-${entry.id}`;
}

export function reasonLabel(reason: string): string {
    if (reason === 'internal_use') return 'Internal Use';
    if (reason === 'transfer_out') return 'Transfer Out';
    if (reason === 'damage') return 'Damage';
    if (reason === 'expired') return 'Expired';
    if (reason === 'sample') return 'Sample';
    if (reason === 'lost') return 'Lost';
    if (reason === 'adjustment') return 'Adjustment';
    return 'Other';
}
