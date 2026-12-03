export type PosProduct = {
    id: number;
    name: string;
    code: string | null;
    sku: string | null;
    image: string | null;
    unit: {
        id: number;
        name: string;
        short_code: string;
        decimal_places: number;
    } | null;
    unit_id: number | null;
    brand: string | null;
    manufacturer: string | null;
    category: string | null;
    category_id: number | null;
    barcodes: string[];
    variants: {
        id: number;
        name: string;
        sku_suffix: string | null;
        selling_price: string;
    }[];
    track_batch: boolean;
    has_expiry: boolean;
    tax_inclusive: boolean;
    default_tax_rate: string;
    max_discount_percent: string | null;
    price: string;
    wholesale_price: string;
    regular_price: string;
    regular_wholesale_price: string;
    available: string;
};

export type PosCartItem = {
    key: string;
    product_id: number;
    product_name: string;
    image: string | null;
    variant_id: number | null;
    variant_name: string | null;
    batch_id: number | null;
    batch_no: string | null;
    unit_id: number | null;
    unit_label: string;
    quantity: string;
    unit_price: string;
    retail_price: string;
    wholesale_price: string;
    discount_type: 'percent' | 'fixed' | null;
    discount_value: string;
    available: string;
    track_batch: boolean;
    max_discount_percent: string | null;
    /** Manual tax % for this line; null uses the product's configured tax. */
    tax_rate_override?: string | null;
    /** The product's own tax %, shown as the placeholder. */
    default_tax_rate?: string | null;
};

export type PosCustomer = {
    id: number;
    name: string;
    phone: string | null;
    current_balance: string;
    credit_limit: string | null;
};

export type PosPayment = {
    method:
        | 'cash'
        | 'card'
        | 'mobile'
        | 'bank'
        | 'gift_card'
        | 'store_credit'
        | 'other';
    amount: string;
    wallet_provider?: string;
    reference_no?: string;
};

export type PosSaleResult = {
    id: number;
    sale_no: string;
    sale_date: string;
    status: string;
    payment_status: string;
    subtotal: string;
    total_discount: string;
    total_tax: string;
    total: string;
    paid: string;
    due: string;
    change: string;
    customer: PosCustomer | null;
    branch: {
        id: number;
        name: string;
        address?: unknown;
        phone?: string | null;
        tax_registration_number?: string | null;
    } | null;
    warehouse: { id: number; name: string } | null;
    cashier: { id: number; name: string } | null;
    company: {
        id: number;
        name: string;
        legal_name?: string | null;
        vat_number?: string | null;
        phone?: string | null;
        phone_2?: string | null;
        address?: unknown;
        logo?: string | null;
    } | null;
    payments: { method: string; label: string; amount: string }[];
    created_at: string;
    items: {
        id: number;
        product: {
            id: number;
            name: string;
            code: string | null;
            sku: string | null;
        } | null;
        variant: { id: number; name: string } | null;
        unit: { id: number; name: string; short_code: string } | null;
        batch: {
            id: number;
            batch_no: string;
            expiry_date: string | null;
        } | null;
        quantity: string;
        unit_price: string;
        discount: string;
        tax_rate: string;
        tax_amount: string;
        line_total: string;
    }[];
};

export type PosBatchOption = {
    id: number;
    batch_no: string;
    expiry_date: string | null;
    remaining_qty: string;
    unit_cost: string;
};

export type PosRecentSale = {
    id: number;
    sale_no: string;
    customer: string;
    total: string;
    paid: string;
    due: string;
    change: string;
    payment_status: string;
    created_at: string;
};

export type PosHeldSale = {
    id: number;
    sale_no: string;
    customer: { id: number; name: string; phone: string | null } | null;
    total: string;
    items_count: number;
    held_at: string;
    held_by: string | null;
    hold_reason: string | null;
};

export function money(value: string | number): string {
    const n = typeof value === 'string' ? Number(value) : value;
    if (!Number.isFinite(n)) return '0.00';
    return n.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export function qty(value: string | number): string {
    const n = typeof value === 'string' ? Number(value) : value;
    if (!Number.isFinite(n)) return '0';
    return n.toLocaleString('en-US', { maximumFractionDigits: 3 });
}
