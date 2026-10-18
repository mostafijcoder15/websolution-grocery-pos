import type { Paginated } from '@/types/company';

export type ExpenseStatus =
    | 'draft'
    | 'pending_approval'
    | 'approved'
    | 'rejected';

export type ExpensePaymentMethod = 'cash' | 'bank' | 'card' | 'mobile';

export type ExpenseCategoryType = 'fixed' | 'operational';

export type Expense = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    register_session_id: number | null;
    registerSession?: { id: number; status: string; opened_at: string } | null;
    category_id: number;
    category?: { id: number; name: string; type: string | null } | null;
    payment_method: string | null;
    amount: string | number;
    expense_date: string;
    reference: string | null;
    receipt_image: string | null;
    receipt_url?: string | null;
    recurring: boolean;
    approved_by: number | null;
    approver?: { id: number; name: string } | null;
    status: ExpenseStatus | null;
    note: string | null;
    created_by: number | null;
    creator?: { id: number; name: string } | null;
    company?: { id: number; name: string; currency?: string | null } | null;
    created_at: string;
    updated_at: string;
};

export type ExpenseCategory = {
    id: number;
    company_id: number;
    branch_id: number | null;
    branch?: { id: number; name: string } | null;
    company?: { id: number; name: string } | null;
    name: string;
    type: ExpenseCategoryType | null;
    is_active: boolean;
    expenses_count?: number;
    created_at: string;
    updated_at: string;
};

export type ExpensePage = Paginated<Expense>;

export type ExpenseCategoryPage = Paginated<ExpenseCategory>;

export type ExpenseSummaryCards = {
    today: string | number;
    month: string | number;
    pending: string | number;
    approved_month: string | number;
    rejected_month: string | number;
    count: number;
    pending_count: number;
};

export type ExpenseGroupRow = {
    key: string | null;
    label: string | null;
    total: string | number;
    count: number;
};

export type ExpenseSummary = {
    cards: ExpenseSummaryCards;
    by_category: ExpenseGroupRow[];
    by_branch: ExpenseGroupRow[];
    by_payment_method: ExpenseGroupRow[];
    by_creator: ExpenseGroupRow[];
    by_type: ExpenseGroupRow[];
    by_status: ExpenseGroupRow[];
};

export type ExpenseFilters = {
    search: string | null;
    from: string | null;
    to: string | null;
    branch: string | null;
    category: string | null;
    payment_method: string | null;
    status: string | null;
    created_by: string | null;
    min_amount: string | null;
    max_amount: string | null;
    recurring: string | null;
};

export type ExpenseCategoryFilters = {
    search: string | null;
    type: string | null;
    status: string | null;
    branch: string | null;
};

export type ExpenseCategorySummary = {
    total: number;
    active: number;
    inactive: number;
    fixed: number;
    operational: number;
};

export type ExpenseBranchOption = { id: number; name: string };

export type ExpenseCategoryOption = {
    id: number;
    name: string;
    type: string | null;
    branch_id: number | null;
};

export type ExpenseUserOption = { id: number; name: string };

export type ExpenseSessionOption = { id: number; label: string };

export type ExpenseCompanyOption = { id: number; name: string };
