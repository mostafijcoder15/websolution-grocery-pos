import type { Paginated } from '@/types/company';

export type PurchaseOrderStatus =
    | 'draft'
    | 'sent'
    | 'confirmed'
    | 'partially_received'
    | 'received'
    | 'cancelled';

export type PurchaseOrderItem = {
    id: number;
    purchase_order_id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        cost_price?: string | number | null;
    } | null;
    quantity: string | number;
    received_quantity: string | number | null;
    unit_cost: string | number | null;
    line_total: string | number | null;
    note: string | null;
};

export type PurchaseOrder = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string; code?: string } | null;
    supplier_id: number;
    supplier?: {
        id: number;
        name: string;
        phone?: string | null;
        email?: string | null;
    } | null;
    company?: { id: number; name: string };
    po_no: string;
    order_date: string;
    expected_date: string | null;
    status: PurchaseOrderStatus;
    subtotal: string | number | null;
    discount: string | number | null;
    tax: string | number | null;
    total: string | number | null;
    note: string | null;
    approved_by: number | null;
    approver?: { id: number; name: string } | null;
    creator?: { id: number; name: string } | null;
    items?: PurchaseOrderItem[];
    items_count?: number;
    created_at: string;
    updated_at: string;
};

export type PurchaseOrderOption = {
    id: number;
    name: string;
    phone?: string | null;
};

export type BranchOption = {
    id: number;
    name: string;
    is_main: boolean;
};

export type OrderableProduct = {
    id: number;
    name: string;
    code: string;
    sku: string | null;
    cost_price: string | number | null;
};

export type CompanyOption = { id: number; name: string };

export type PurchaseOrderPage = Paginated<PurchaseOrder>;

export type PurchaseOrderSummary = {
    total: number;
    draft: number;
    confirmed: number;
    totalValue: string | number;
};

export type PurchaseOrderFilters = {
    search: string | null;
    status: string | null;
    supplier: string | null;
    branch: string | null;
};
