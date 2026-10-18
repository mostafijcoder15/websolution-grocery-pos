import type { Paginated } from '@/types/company';

export type Batch = {
    id: number;
    company_id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        has_expiry?: boolean | null;
        track_batch?: boolean | null;
    } | null;
    warehouse_id: number;
    warehouse?: {
        id: number;
        name: string;
        branch_id?: number | null;
        branch?: { id: number; name: string } | null;
    } | null;
    supplier_id: number | null;
    supplier?: { id: number; name: string } | null;
    purchase_item_id: number | null;
    batch_no: string;
    manufacturing_date: string | null;
    expiry_date: string | null;
    best_before_date: string | null;
    received_qty: string | number | null;
    remaining_qty: string | number | null;
    unit_cost: string | number | null;
    storage_location: string | null;
    qc_status: 'pending' | 'passed' | 'failed' | string;
    qc_checked_by: number | null;
    qcCheckedBy?: { id: number; name: string } | null;
    qc_checked_at: string | null;
    status: 'active' | 'exhausted' | 'expired' | 'written_off' | string;
    created_at?: string;
    updated_at?: string;
};

export type BatchPage = Paginated<Batch>;

export type BatchFilters = {
    search: string | null;
    status: string | null;
    qc: string | null;
    product: string | null;
    warehouse: string | null;
    expiry: string | null;
};

export type BatchSummary = {
    total: number;
    active: number;
    expiring: number;
    expired: number;
    failed_qc: number;
};

export type BatchMovement = {
    id: number;
    warehouse_id: number | null;
    warehouse?: { id: number; name: string } | null;
    reference_type: string | null;
    reference_no: string | null;
    movement_type: string | null;
    quantity: string | number | null;
    unit_cost: string | number | null;
    balance_after: string | number | null;
    reason: string | null;
    created_by: number | null;
    creator?: { id: number; name: string } | null;
    created_at: string;
};

export type BatchOption = { id: number; name: string };
