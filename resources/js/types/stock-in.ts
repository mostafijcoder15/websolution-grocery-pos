import type { Paginated } from '@/types/company';

export type StockInItem = {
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
    batch_no: string;
    manufacturing_date: string | null;
    expiry_date: string | null;
    best_before_date: string | null;
    quantity: string | number;
    free_quantity: string | number | null;
    unit_cost: string | number | null;
    discount_amount: string | number | null;
    tax_rate: string | number | null;
    tax_amount: string | number | null;
    line_total: string | number | null;
};

export type StockIn = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    warehouse_id: number;
    warehouse?: { id: number; name: string } | null;
    supplier_id: number | null;
    supplier?: { id: number; name: string } | null;
    stock_in_no: string | null;
    company?: { id: number; name: string };
    source_type: 'opening' | 'gift' | 'production' | 'found' | 'other' | string;
    entry_date: string | null;
    reference_number: string | null;
    note: string | null;
    status: 'draft' | 'posted' | 'cancelled';
    subtotal: string | number | null;
    discount_amount: string | number | null;
    tax_amount: string | number | null;
    grand_total: string | number | null;
    creator?: { id: number; name: string } | null;
    poster?: { id: number; name: string } | null;
    posted_at: string | null;
    cancelledBy?: { id: number; name: string } | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    items?: StockInItem[];
    items_count?: number;
    created_at: string;
    updated_at: string;
};

export type StockInPage = Paginated<StockIn>;

export type StockInFilters = {
    search: string | null;
    status: string | null;
    source: string | null;
    warehouse: string | null;
    supplier: string | null;
};

export type StockInProduct = {
    id: number;
    name: string;
    code: string;
    has_expiry: boolean;
};

export type StockInSupplier = { id: number; name: string };

export function entryNo(entry: StockIn): string {
    return entry.stock_in_no ?? `SIN-${entry.id}`;
}
