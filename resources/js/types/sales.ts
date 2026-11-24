import type { Paginated } from '@/types/company';

export type SaleListItem = {
    id: number;
    sale_no: string;
    sale_date: string;
    customer?: { id: number; name: string; phone?: string | null } | null;
    branch?: { id: number; name: string } | null;
    warehouse?: { id: number; name: string } | null;
    cashier?: { id: number; name: string } | null;
    items_count?: number;
    total_items_count: number;
    subtotal: string | number;
    total_discount: string | number;
    total_tax: string | number;
    total: string | number;
    paid_amount: string | number;
    due_amount: string | number;
    payment_status: string;
    status: string;
    channel: string;
};

export type SalePage = Paginated<SaleListItem>;

export type SaleFilters = {
    search: string;
    status: string;
    payment_status: string;
    channel: string;
    branch_id: number | null;
    warehouse_id: number | null;
    customer_id: number | null;
    cashier_id: number | null;
    from: string;
    to: string;
    min_total: string;
    max_total: string;
};

export type SaleItemDetail = {
    id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code?: string | null;
        sku?: string | null;
        tax_inclusive?: boolean | string | null;
    } | null;
    variant?: { id: number; name: string } | null;
    unit?: { id: number; name: string; short_code?: string | null } | null;
    batch?: {
        id: number;
        batch_no: string;
        expiry_date?: string | null;
    } | null;
    quantity: string | number;
    returned_quantity?: string | number | null;
    is_returned?: boolean | null;
    unit_price: string | number;
    discount: string | number | null;
    discount_type?: string | null;
    tax_rate: string | number | null;
    tax_amount: string | number | null;
    line_total: string | number;
};

export type SaleDetail = SaleListItem & {
    company?: { id: number; name: string } | null;
    customer_id: number | null;
    customer?: {
        id: number;
        name: string;
        phone?: string | null;
        address?: string | null;
        current_balance?: string | number | null;
        credit_limit?: string | number | null;
    } | null;
    cashier_id: number | null;
    creator?: { id: number; name: string } | null;
    change_amount: string | number;
    note?: string | null;
    items: SaleItemDetail[];
    returns?: {
        id: number;
        sale_id: number;
        return_no: string;
        return_date: string;
        total: string | number;
        refund_amount: string | number;
        status: string;
    }[];
};

export type SalePaymentRow = {
    id: number;
    paid_at: string;
    payment_method: string;
    direction: string;
    amount: string | number;
    reference_no?: string | null;
    status: string;
    note?: string | null;
    paid_by?: { id: number; name: string } | null;
};

export type SalesReturnListItem = {
    id: number;
    return_no: string;
    sale_id: number;
    sale?: {
        id: number;
        sale_no: string;
        warehouse?: { id: number; name: string } | null;
    } | null;
    customer?: {
        id: number;
        name: string;
        phone?: string | null;
        address?: string | null;
    } | null;
    returnReason?: { id: number; name: string } | null;
    creator?: { id: number; name: string } | null;
    lines_count?: number;
    qty_sum?: string | number | null;
    return_date: string;
    total: string | number;
    refund_amount: string | number;
    due_reduction?: string | number | null;
    refunded_amount?: string | number | null;
    is_full?: boolean | null;
    refund_method: string;
    status: string;
    discount?: string | number | null;
    restocking_fee?: string | number | null;
    restocking_fee_rate?: string | number | null;
};

export type SalesReturnFilters = {
    search: string;
    status: string;
    customer_id: number | null;
    product_id: number | null;
    branch_id: number | null;
    warehouse_id: number | null;
    return_reason_id: number | null;
    created_by: number | null;
    refund_status: string;
    from: string;
    to: string;
};

export type ReturnRefundRow = {
    id: number;
    paid_at: string;
    payment_method: string;
    amount: string | number;
    reference_no?: string | null;
    status: string;
    note?: string | null;
    paid_by?: { id: number; name: string } | null;
};

export type EditingReturn = {
    id: number;
    return_no: string;
    reason?: string | null;
    return_reason_id?: number | null;
    refund_method?: string | null;
    restocking_fee_rate?: string | number | null;
    items: {
        sale_item_id: number;
        quantity: string | number;
        reason?: string | null;
        condition?: string | null;
    }[];
};

export type SalesReturnPage = Paginated<SalesReturnListItem>;

export type SalesReturnDetail = SalesReturnListItem & {
    company?: {
        id: number;
        name: string;
        legal_name?: string | null;
        vat_number?: string | null;
        phone?: string | null;
        phone_2?: string | null;
        address?: unknown;
        logo?: string | null;
    } | null;
    branch?: {
        id: number;
        name: string;
        address?: unknown;
        phone?: string | null;
        tax_registration_number?: string | null;
    } | null;
    customer_id: number | null;
    reason?: string | null;
    return_reason_id?: number | null;
    returnReason?: {
        id: number;
        name: string;
        category?: string | null;
    } | null;
    subtotal: string | number;
    tax: string | number;
    creator?: { id: number; name: string } | null;
    created_at?: string | null;
    items: {
        id: number;
        sale_item_id: number;
        product_id: number;
        product?: {
            id: number;
            name: string;
            code?: string | null;
            sku?: string | null;
        } | null;
        saleItem?: {
            id: number;
            batch?: {
                id: number;
                batch_no: string;
                expiry_date?: string | null;
            } | null;
            variant?: { id: number; name: string } | null;
            unit?: {
                id: number;
                name: string;
                short_code?: string | null;
            } | null;
        } | null;
        quantity: string | number;
        unit_price: string | number;
        line_total: string | number;
        reason?: string | null;
        condition?: string | null;
        stock_action?: string | null;
    }[];
};

export type QuotationListItem = {
    id: number;
    quote_no: string;
    quote_date: string;
    valid_until?: string | null;
    customer?: {
        id: number;
        name: string;
        phone?: string | null;
        address?: string | null;
    } | null;
    branch?: { id: number; name: string } | null;
    warehouse?: { id: number; name: string } | null;
    creator?: { id: number; name: string } | null;
    items_count?: number;
    subtotal: string | number;
    discount: string | number;
    tax: string | number;
    other_charges?: string | number | null;
    total: string | number;
    status: string;
};

export type QuotationPage = Paginated<QuotationListItem>;

export type QuotationFilters = {
    search: string;
    status: string;
    customer_id: number | null;
    branch_id: number | null;
    from: string;
    to: string;
    expiring: string;
};
