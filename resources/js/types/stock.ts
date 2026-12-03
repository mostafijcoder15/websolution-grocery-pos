import type { Paginated } from '@/types/company';

export type StockGroupBatch = {
    id: number;
    batch_no: string | null;
    expiry_date: string | null;
    quantity: string | number | null;
    reserved_quantity: string | number | null;
    avg_cost: string | number | null;
};

/** One row per product and warehouse; `batches` lists the stock lines behind it. */
export type StockGroup = {
    key: string;
    product_id: number;
    warehouse_id: number;
    branch?: { id: number; name: string } | null;
    warehouse?: { id: number; name: string } | null;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        reorder_level: string | number | null;
        min_stock: string | number | null;
        unit?: { id: number; name: string; short_code: string | null } | null;
    } | null;
    quantity: string | number | null;
    reserved_quantity: string | number | null;
    avg_cost: string | number | null;
    line_count: number;
    batches: StockGroupBatch[];
};

export type StockGroupPage = Paginated<StockGroup>;

export type StockFilters = {
    search: string | null;
    status: string | null;
    warehouse: string | null;
    branch: string | null;
};

export type StockSummary = {
    lines: number;
    products: number;
    quantity: string | number;
    value: string | number;
    low: number;
    out: number;
    expiring: number;
};

export type ExpiringBatch = {
    id: number;
    batch_no: string;
    expiry_date: string | null;
    remaining_qty: string | number | null;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    warehouse?: { id: number; name: string } | null;
};

export type WarehouseOption = { id: number; name: string };

export type BranchOption = { id: number; name: string };

export type StockMovementRow = {
    id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    batch_id: number | null;
    batch?: { id: number; batch_no: string } | null;
    warehouse_id: number | null;
    warehouse?: {
        id: number;
        name: string;
        branch?: { id: number; name: string } | null;
    } | null;
    reference_type: string | null;
    reference_no: string | null;
    movement_type: 'IN' | 'OUT' | string;
    quantity: string | number | null;
    unit_cost: string | number | null;
    balance_after: string | number | null;
    reason: string | null;
    creator?: { id: number; name: string } | null;
    created_at: string;
};

export type StockMovementPage = Paginated<StockMovementRow>;

export type StockMovementFilters = {
    search: string | null;
    type: string | null;
    reference: string | null;
    product: string | null;
    warehouse: string | null;
    branch: string | null;
    user: string | null;
    from: string | null;
    to: string | null;
    sort: string | null;
    per_page: number | null;
};

export type StockMovementSummary = {
    total: number;
    in_qty: string | number;
    out_qty: string | number;
    net_qty: string | number;
};
