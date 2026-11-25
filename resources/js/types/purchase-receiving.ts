import type { Paginated } from '@/types/company';

export type ReceivingItem = {
    id: number;
    purchase_item_id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    batch?: {
        id: number;
        batch_no: string;
        expiry_date: string | null;
        manufacturing_date: string | null;
    } | null;
    purchase_item?: {
        id: number;
        quantity: string | number;
        received_quantity: string | number | null;
    } | null;
    received_quantity: string | number;
    unit_cost: string | number | null;
};

export type PurchaseReceiving = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    warehouse_id: number;
    warehouse?: { id: number; name: string } | null;
    purchase_id: number;
    purchase?: {
        id: number;
        purchase_no: string;
        supplier?: { id: number; name: string } | null;
    } | null;
    company?: { id: number; name: string };
    received_date: string;
    received_by: number;
    received_by_user?: { id: number; name: string } | null;
    receivedBy?: { id: number; name: string } | null;
    status: 'in_progress' | 'completed';
    note: string | null;
    items?: ReceivingItem[];
    items_count?: number;
    created_at: string;
    updated_at: string;
};

export type PurchaseReceivingPage = Paginated<PurchaseReceiving>;

export type PurchaseReceivingFilters = {
    search: string | null;
    status: string | null;
    branch: string | null;
};

export type ReceivablePurchaseOption = {
    id: number;
    purchase_no: string;
    supplier_name: string | null;
    branch_id: number;
    warehouse_id: number;
    remaining: string | number;
};

export type ReceivablePurchaseItem = {
    id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        has_expiry?: boolean | null;
    } | null;
    quantity: string | number;
    received_quantity: string | number | null;
    unit_cost: string | number | null;
    expiry_date: string | null;
    manufacturing_date: string | null;
};

export type ReceivableOrderItem = {
    purchase_order_item_id: number;
    product_id: number;
    product_name: string | null;
    product_code: string | null;
    quantity: string | number;
    received_quantity: string | number | null;
    unit_cost: string | number | null;
    has_expiry: boolean;
};

export type ReceivableOrder = {
    id: number;
    po_no: string;
    order_date: string | null;
    expected_date: string | null;
    total: string | number;
    supplier?: { id: number; name: string } | null;
    branch?: { id: number; name: string } | null;
    items: ReceivableOrderItem[];
};

export type ReceivablePurchase = {
    id: number;
    purchase_no: string;
    branch_id: number;
    warehouse_id: number;
    supplier?: { id: number; name: string } | null;
    warehouse?: { id: number; name: string; branch_id: number } | null;
    branch?: { id: number; name: string } | null;
    items: ReceivablePurchaseItem[];
};
