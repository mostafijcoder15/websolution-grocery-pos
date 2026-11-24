import type { Paginated } from '@/types/company';

export type CustomerAddress = {
    id: number;
    label: string;
    address_line1: string;
    address_line2: string | null;
    city: string | null;
    state: string | null;
    postal_code: string | null;
    country: string | null;
    phone: string | null;
    contact_name: string | null;
    is_default: boolean;
};

export type CustomerLedgerEntry = {
    id: number;
    type: string;
    amount: string | number;
    balance_before: string | number | null;
    balance_after: string | number | null;
    note: string | null;
    created_at: string;
    creator?: { id: number; name: string } | null;
};

export type CustomerSale = {
    id: number;
    sale_no: string;
    total: string | number | null;
    paid_amount: string | number | null;
    due_amount: string | number | null;
    created_at: string;
};

export type Customer = {
    id: number;
    company_id: number;
    company?: { id: number; name: string };
    branch_id: number | null;
    branch?: { id: number; name: string } | null;
    group_id: number | null;
    group?: {
        id: number;
        name: string;
        discount_percent?: string | number | null;
    } | null;
    name: string;
    phone: string | null;
    email: string | null;
    credit_limit: string | number | null;
    current_balance: string | number | null;
    total_spent: string | number | null;
    total_visits: number | null;
    opening_balance: string | number | null;
    opening_balance_date: string | null;
    date_of_birth: string | null;
    gender: string | null;
    tax_number: string | null;
    preferred_branch_id: number | null;
    preferred_branch?: { id: number; name: string } | null;
    preferred_payment_method: string | null;
    credit_terms_days: number | null;
    notes: string | null;
    is_active: boolean;
    addresses?: CustomerAddress[];
    created_at: string;
    updated_at: string;
};

export type CustomerPage = Paginated<Customer>;

export type CustomerFilters = {
    search: string | null;
    status: string | null;
    group: string | null;
    branch: string | null;
};

export type CustomerSummary = {
    total: number;
    active: number;
    withDue: number;
    totalDue: string | number;
};

export type CustomerGroupOption = { id: number; name: string };

export type CustomerBranchOption = { id: number; name: string };

export type CustomerCompany = { id: number; name: string };

export type CustomerDueSale = {
    id: number;
    sale_no: string;
    sale_date: string | null;
    total: string | number | null;
    paid_amount: string | number | null;
    due_amount: string | number | null;
};

export type CustomerPaymentAllocation = {
    id: number;
    allocatable_type: string;
    allocatable_id: number;
    amount: string | number;
};

export type CustomerPayment = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    party_id: number;
    customer_name?: string | null;
    customer_phone?: string | null;
    payment_method: string | null;
    amount: string | number;
    direction: string | null;
    status: string | null;
    reference_no: string | null;
    note: string | null;
    paid_at: string | null;
    created_at: string;
    allocations?: CustomerPaymentAllocation[];
    paid_by?: { id: number; name: string } | null;
};

export type CustomerPaymentPage = Paginated<CustomerPayment>;

export type CustomerDueFilters = {
    search: string | null;
    group: string | null;
    branch: string | null;
};

export type CustomerDueSummary = {
    withDue: number;
    totalDue: string | number;
};

export type CustomerPaymentFilters = {
    search: string | null;
    method: string | null;
    branch: string | null;
};

export type CustomerPaymentSummary = {
    total: number;
    totalAmount: string | number;
};

export type CustomerLedgerFilters = {
    search: string | null;
    type: string | null;
    customer: string | null;
};

export type CustomerLedgerPage = Paginated<
    CustomerLedgerEntry & {
        customer?: { id: number; name: string; phone: string | null } | null;
    }
>;

export type CustomerAgingRow = Customer & {
    bucket_30: string | number;
    bucket_60: string | number;
    bucket_90: string | number;
    bucket_over_90: string | number;
    sales_due: string | number;
    unallocated_due: string | number;
};

export type CustomerAgingSummary = {
    bucket30: string | number;
    bucket60: string | number;
    bucket90: string | number;
    bucketOver90: string | number;
    totalReceivable: string | number;
    totalAdvance: string | number;
};

export type CustomerStatementSummary = {
    opening: string | number;
    billed: string | number;
    collected: string | number;
    closing: string | number;
    currentBalance: string | number;
};
