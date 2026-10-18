import type { Paginated } from '@/types/company';

export type CashRegister = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    company?: { id: number; name: string } | null;
    name: string;
    code: string;
    location: string | null;
    is_active: boolean;
    assigned_user_id: number | null;
    assignedUser?: { id: number; name: string } | null;
    sessions?: CashRegisterSession[];
    created_at: string;
    updated_at: string;
};

export type CashRegisterSession = {
    id: number;
    company_id: number;
    company?: { id: number; name: string; currency?: string | null } | null;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    register_id: number;
    register?: { id: number; name: string; code?: string } | null;
    opened_by: number | null;
    openedBy?: { id: number; name: string } | null;
    opened_at: string | null;
    opening_cash: string | number | null;
    expected_cash: string | number | null;
    actual_cash: string | number | null;
    closing_cash: string | number | null;
    difference: string | number | null;
    total_card_sales: string | number | null;
    total_mobile_sales: string | number | null;
    total_bank_transfer: string | number | null;
    total_sales_count: number | null;
    status: 'open' | 'closed' | null;
    closed_at: string | null;
    closed_by: number | null;
    closedBy?: { id: number; name: string } | null;
    note: string | null;
    created_at: string;
    updated_at: string;
};

export type RegisterTransaction = {
    id: number;
    session_id: number;
    type: string;
    reference_id: number | null;
    amount: string | number;
    note: string | null;
    created_by: number | null;
    creator?: { id: number; name: string } | null;
    created_at: string;
};

export type SessionBreakdown = {
    opening_cash: string | number;
    cash_sales: string | number;
    cash_refunds: string | number;
    cash_in: string | number;
    cash_out: string | number;
    cash_replenishment: string | number;
    cash_drop: string | number;
    expenses: string | number;
    expected_cash: string | number;
    card_sales: string | number;
    mobile_sales: string | number;
    bank_sales: string | number;
    sales_count: number;
};

export type SessionLinkedExpense = {
    id: number;
    expense_date: string;
    reference: string | null;
    amount: string | number;
    status: string | null;
    category?: { id: number; name: string } | null;
    creator?: { id: number; name: string } | null;
};

export type CashRegisterPage = Paginated<CashRegister>;

export type CashRegisterSessionPage = Paginated<CashRegisterSession>;

export type CashRegisterFilters = {
    search: string | null;
    status: string | null;
    branch: string | null;
};

export type CashRegisterSummary = {
    total: number;
    active: number;
    inactive: number;
    open: number;
};

export type SessionFilters = {
    status: string | null;
    branch: string | null;
    register: string | null;
};

export type CashRegisterBranchOption = { id: number; name: string };

export type CashRegisterUserOption = { id: number; name: string };

export type CashRegisterCompanyOption = { id: number; name: string };

export type SessionRegisterOption = {
    id: number;
    name: string;
    code: string;
    branch?: string | null;
};
