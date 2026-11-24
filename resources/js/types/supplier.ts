import type { Paginated } from '@/types/company';

export type SupplierAddress = {
    line?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
} | null;

export type Supplier = {
    id: number;
    company_id: number;
    branch_id: number | null;
    branch?: { id: number; name: string } | null;
    name: string;
    contact_name: string | null;
    email: string | null;
    phone: string | null;
    tax_id: string | null;
    address: SupplierAddress;
    opening_balance: string | number | null;
    opening_balance_date: string | null;
    current_balance: string | number | null;
    credit_limit: string | number | null;
    payment_terms_days: number | null;
    lead_time_days: number | null;
    minimum_order_amount: string | number | null;
    bank_name: string | null;
    bank_account_number: string | null;
    bank_routing_number: string | null;
    payment_method_preference: string | null;
    website: string | null;
    notes: string | null;
    is_active: boolean;
    company?: { id: number; name: string };
    products_count?: number;
    purchases_count?: number;
    created_at: string;
    updated_at: string;
};

export type SupplierProductLink = {
    id: number;
    supplier_id: number;
    product_id: number;
    product?: {
        id: number;
        name: string;
        code: string;
        sku: string | null;
    } | null;
    supplier_product_code: string | null;
    supplier_product_name: string | null;
    pack_size: string | number | null;
    pack_unit_id: number | null;
    pack_unit?: { id: number; name: string; short_code: string | null } | null;
    unit_cost: string | number | null;
    lead_time_days: number | null;
    min_order_qty: string | number | null;
    is_preferred: boolean;
};

export type SupplierLedgerEntry = {
    id: number;
    type: string;
    reference_type: string | null;
    reference_id: number | null;
    amount: string | number;
    balance_before: string | number | null;
    balance_after: string | number | null;
    note: string | null;
    created_by: number | null;
    creator?: { id: number; name: string } | null;
    created_at: string;
};

export type SupplierOption = { id: number; name: string };

export type BranchOption = { id: number; name: string };

export type LinkableProduct = {
    id: number;
    name: string;
    code: string;
    sku: string | null;
};

export type PackUnitOption = {
    id: number;
    name: string;
    short_code: string | null;
};

export type CompanyOption = { id: number; name: string };

export type SupplierPage = Paginated<Supplier>;

export type SupplierSummary = {
    total: number;
    active: number;
    inactive: number;
    payable: string | number;
};

export type SupplierFilters = {
    search: string | null;
    status: string | null;
    branch: string | null;
};
