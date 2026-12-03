import type { CompanyAddress, Paginated } from '@/types/company';

export type PurchaseItem = {
    id: number;
    purchase_id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
        track_batch?: boolean | null;
    } | null;
    return_items?: { id: number; quantity: string | number }[] | null;
    returnItems?: { id: number; quantity: string | number }[] | null;
    unit_id: number;
    unit?: { id: number; name: string; short_code: string | null } | null;
    quantity: string | number;
    received_quantity: string | number | null;
    unit_cost: string | number | null;
    discount: string | number | null;
    tax_rate: string | number | null;
    tax_amount: string | number | null;
    line_total: string | number | null;
    expiry_date: string | null;
    manufacturing_date: string | null;
};

export type PurchaseReturnSummary = {
    id: number;
    return_no: string;
    return_date: string;
    total: string | number | null;
    refund_amount: string | number | null;
    status: string;
};

export type PurchaseReceivingSummary = {
    id: number;
    warehouse?: { id: number; name: string } | null;
    received_by?: { id: number; name: string } | null;
    receivedBy?: { id: number; name: string } | null;
    received_date: string;
    status: string;
    items_count?: number;
};

export type Purchase = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    warehouse_id: number;
    warehouse?: { id: number; name: string } | null;
    supplier_id: number;
    supplier?: {
        id: number;
        name: string;
        phone?: string | null;
        email?: string | null;
    } | null;
    company?: { id: number; name: string };
    purchase_order_id: number | null;
    purchase_order?: { id: number; po_no: string } | null;
    purchase_no: string;
    reference_no: string | null;
    purchase_date: string;
    received_date: string | null;
    currency_code: string | null;
    currency_rate: string | number | null;
    subtotal: string | number | null;
    discount: string | number | null;
    tax: string | number | null;
    shipping_cost: string | number | null;
    other_charges: string | number | null;
    total: string | number | null;
    paid_amount: string | number | null;
    due_amount: string | number | null;
    due_date: string | null;
    note: string | null;
    creator?: { id: number; name: string } | null;
    updater?: { id: number; name: string } | null;
    items?: PurchaseItem[];
    items_count?: number;
    returns?: PurchaseReturnSummary[];
    receivings?: PurchaseReceivingSummary[];
    created_at: string;
    updated_at: string;
};

export type PurchasePayment = {
    id: number;
    paid_at: string;
    method: string | null;
    note: string | null;
    amount: string | number;
    created_by?: string | null;
    purchase_no?: string;
};

export type SupplierProductPayments = {
    has_previous_purchase: boolean;
    payments: PurchasePayment[];
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
    cash: 'Cash',
    bank: 'Bank Transfer',
    mobile: 'Mobile Banking',
    card: 'Card',
    credit: 'Credit',
};

export type PurchasePaymentDetails = {
    purchase: {
        id: number;
        purchase_no: string;
        purchase_date: string;
        total: string;
        paid_amount: string;
        due_amount: string;
    };
    supplier: {
        name: string;
        phone: string | null;
        email: string | null;
    };
    payments: PurchasePayment[];
};

export type PurchaseLedgerEntry = {
    id: number;
    type: string;
    amount: string | number;
    balance_before: string | number | null;
    balance_after: string | number | null;
    note: string | null;
    created_at: string;
};

export type PurchaseReturnItem = {
    id: number;
    purchase_item_id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    batch_id: number | null;
    batch?: { id: number; batch_no: string } | null;
    quantity: string | number;
    unit_cost: string | number | null;
    tax_rate: string | number | null;
    line_total: string | number | null;
    reason: string | null;
};

export type PurchaseReturnSupplier = {
    id: number;
    name: string;
    contact_name?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: CompanyAddress | null;
};

export type PurchaseReturnCompany = {
    id: number;
    name: string;
    legal_name?: string | null;
    email?: string | null;
    phone?: string | null;
    website?: string | null;
    vat_number?: string | null;
    tax_id?: string | null;
    logo?: string | null;
    currency?: string | null;
    address?: CompanyAddress | null;
};

export type PurchaseReturn = {
    id: number;
    company_id: number;
    branch_id: number;
    warehouse_id: number;
    supplier_id: number;
    supplier?: PurchaseReturnSupplier | null;
    purchase_id: number;
    purchase?: {
        id: number;
        purchase_no: string;
        purchase_date?: string | null;
    } | null;
    company?: PurchaseReturnCompany | null;
    branch?: {
        id: number;
        name: string;
        address?: string | null;
        phone?: string | null;
    } | null;
    warehouse?: { id: number; name: string } | null;
    return_no: string;
    return_date: string;
    reason: string | null;
    subtotal: string | number | null;
    tax: string | number | null;
    total: string | number | null;
    refund_amount: string | number | null;
    status: string;
    creator?: { id: number; name: string } | null;
    items?: PurchaseReturnItem[];
    created_at: string;
    updated_at: string;
};

export type SupplierOption = { id: number; name: string };

export type BranchOption = { id: number; name: string; is_main?: boolean };

export type WarehouseOption = { id: number; name: string; branch_id: number };

export type PurchasableProduct = {
    id: number;
    name: string;
    code: string;
    sku: string | null;
    cost_price: string | number | null;
    unit_id: number;
};

export type PurchaseUnitOption = {
    id: number;
    name: string;
    short_code: string | null;
};

export type PurchaseOrderOption = {
    id: number;
    po_no: string;
    supplier_id: number;
    branch_id: number;
};

export type CompanyOption = { id: number; name: string };

export type PurchasePage = Paginated<Purchase>;

export type PurchaseReturnPage = Paginated<PurchaseReturn>;

export type PurchaseSummary = {
    total: number;
    totalValue: string | number;
    totalPaid: string | number;
    totalDue: string | number;
};

export type PurchaseFilters = {
    search: string | null;
    payment: string | null;
    supplier: string | null;
    branch: string | null;
};

export type PurchaseReturnFilters = {
    search: string | null;
    status: string | null;
};
