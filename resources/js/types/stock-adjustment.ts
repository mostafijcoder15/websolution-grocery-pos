import type { Paginated } from '@/types/company';

export type AdjustmentItem = {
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
    unit_id: number | null;
    unit?: { id: number; name: string; short_code: string | null } | null;
    quantity: string | number;
    system_quantity: string | number | null;
    physical_quantity: string | number | null;
    adjustment_type: 'increase' | 'decrease' | string | null;
    unit_cost: string | number | null;
    line_value: string | number | null;
    reason: string | null;
};

export type StockAdjustment = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    warehouse_id: number;
    warehouse?: { id: number; name: string } | null;
    company?: { id: number; name: string };
    adjustment_no: string | null;
    reference_type: string;
    reference_id: number | null;
    adjustment_date: string | null;
    reference_number: string | null;
    reason: string | null;
    notes: string | null;
    status: 'draft' | 'approved' | 'confirmed' | 'cancelled';
    total_items: number | null;
    total_increase_quantity: string | number | null;
    total_decrease_quantity: string | number | null;
    total_adjustment_value: string | number | null;
    creator?: { id: number; name: string } | null;
    approver?: { id: number; name: string } | null;
    confirmer?: { id: number; name: string } | null;
    confirmed_at: string | null;
    cancelledBy?: { id: number; name: string } | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    items?: AdjustmentItem[];
    items_count?: number;
    created_at: string;
    updated_at: string;
};

export type StockAdjustmentPage = Paginated<StockAdjustment>;

export type StockAdjustmentFilters = {
    search: string | null;
    status: string | null;
    type: string | null;
    warehouse: string | null;
};

export type AdjustableProduct = { id: number; name: string; code: string };

export type AdjustableBatch = {
    id: number;
    batch_no: string;
    product_id: number;
    warehouse_id: number;
    remaining_qty: string | number;
};

export type AdjustmentBatchOption = {
    id: number;
    batch_no: string;
    expiry_date: string | null;
    remaining_qty: string | number;
    system_quantity: string;
    unit_cost: string | number | null;
};

export type AdjustmentSearchResult = {
    id: number;
    name: string;
    code: string;
    sku: string | null;
    unit: string | null;
    unit_id: number | null;
    track_batch: boolean;
    has_expiry: boolean;
    barcodes: string[];
    system_quantity: string | null;
};

export function entryNo(adjustment: StockAdjustment): string {
    return adjustment.adjustment_no ?? `ADJ-${adjustment.id}`;
}

export function reasonTypeLabel(type: string): string {
    if (type === 'physical_count') return 'Physical Count';
    if (type === 'damaged') return 'Damage';
    if (type === 'expired') return 'Expired';
    if (type === 'lost') return 'Lost';
    if (type === 'found') return 'Found Stock';
    if (type === 'data_correction') return 'Data Correction';
    if (type === 'opening_balance') return 'Opening Balance';
    if (type === 'stock_take') return 'Stock Take';
    if (type === 'other') return 'Other';
    return 'Manual Correction';
}

export function statusLabel(status: string): string {
    if (status === 'confirmed') return 'Confirmed';
    if (status === 'approved') return 'Approved';
    if (status === 'cancelled') return 'Cancelled';
    return 'Draft';
}

export function isApplied(status: string): boolean {
    return status === 'approved' || status === 'confirmed';
}
