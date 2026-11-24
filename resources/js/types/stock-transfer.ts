import type { Paginated } from '@/types/company';

export type TransferItem = {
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
    quantity: string | number;
    received_quantity: string | number | null;
    damaged_quantity: string | number | null;
    unit_cost: string | number | null;
    note: string | null;
};

export type StockTransfer = {
    id: number;
    company_id: number;
    transfer_no: string;
    from_branch_id: number;
    from_branch?: { id: number; name: string } | null;
    from_warehouse_id: number;
    from_warehouse?: { id: number; name: string } | null;
    to_branch_id: number;
    to_branch?: { id: number; name: string } | null;
    to_warehouse_id: number;
    to_warehouse?: { id: number; name: string } | null;
    company?: { id: number; name: string };
    transfer_date: string;
    expected_receive_date: string | null;
    received_date: string | null;
    status: 'draft' | 'in_transit' | 'partial' | 'received' | 'cancelled';
    note: string | null;
    creator?: { id: number; name: string } | null;
    dispatcher?: { id: number; name: string } | null;
    dispatched_at: string | null;
    received_by_user?: { id: number; name: string } | null;
    receivedBy?: { id: number; name: string } | null;
    cancelledBy?: { id: number; name: string } | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    items?: TransferItem[];
    items_count?: number;
    created_at: string;
    updated_at: string;
};

export type StockTransferPage = Paginated<StockTransfer>;

export type StockTransferFilters = {
    search: string | null;
    status: string | null;
    from_warehouse: string | null;
    to_warehouse: string | null;
    date_from: string | null;
    date_to: string | null;
    product: string | null;
};

export type TransferWarehouse = { id: number; name: string; branch_id: number };

export type TransferableProduct = { id: number; name: string; code: string };

export type TransferableBatch = {
    id: number;
    batch_no: string;
    product_id: number;
    warehouse_id: number;
    remaining_qty: string | number;
};

export type TransferBatchOption = {
    id: number;
    batch_no: string;
    expiry_date: string | null;
    remaining_qty: string | number;
    available: string;
    unit_cost: string | number | null;
};

export type TransferSearchResult = {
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
