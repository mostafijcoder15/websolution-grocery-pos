import type { Paginated } from '@/types/company';

export type CommissionStatus = 'pending' | 'approved' | 'paid';

export type CommissionType = 'percentage' | 'fixed';

export type Employee = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    company?: { id: number; name: string } | null;
    user_id: number | null;
    user?: { id: number; name: string } | null;
    employee_code: string;
    designation: string | null;
    department: string | null;
    hire_date: string | null;
    commission_rate: string | number | null;
    is_active: boolean;
    paid_total?: string | number | null;
    created_at: string;
    updated_at: string;
};

export type EmployeeCommission = {
    id: number;
    company_id: number;
    branch_id: number;
    branch?: { id: number; name: string } | null;
    employee_id: number;
    employee?: {
        id: number;
        employee_code: string;
        designation: string | null;
        branch_id?: number | null;
    } | null;
    sale_id: number | null;
    sale?: {
        id: number;
        sale_no: string;
        total?: string | number | null;
    } | null;
    commission_type: CommissionType | null;
    sale_amount: string | number | null;
    commission_rate: string | number | null;
    commission_amount: string | number;
    status: CommissionStatus | null;
    period_start: string | null;
    period_end: string | null;
    approved_by: number | null;
    approver?: { id: number; name: string } | null;
    paid_at: string | null;
    company?: { id: number; name: string; currency?: string | null } | null;
    created_at: string;
    updated_at: string;
};

export type EmployeePage = Paginated<Employee>;

export type EmployeeCommissionPage = Paginated<EmployeeCommission>;

export type CommissionSummaryCards = {
    pending: string | number;
    approved: string | number;
    paid: string | number;
    pending_count: number;
    approved_count: number;
    paid_count: number;
};

export type CommissionGroupRow = {
    key: string | null;
    label: string | null;
    total: string | number;
    count: number;
};

export type CommissionSummary = {
    cards: CommissionSummaryCards;
    by_employee: CommissionGroupRow[];
    by_branch: CommissionGroupRow[];
    by_status: CommissionGroupRow[];
    by_type: CommissionGroupRow[];
};

export type CommissionFilters = {
    search: string | null;
    from: string | null;
    to: string | null;
    branch: string | null;
    employee: string | null;
    status: string | null;
    commission_type: string | null;
    min_amount: string | null;
    max_amount: string | null;
};

export type EmployeeFilters = {
    search: string | null;
    status: string | null;
    branch: string | null;
};

export type EmployeeSummary = {
    total: number;
    active: number;
    inactive: number;
};

export type CommissionBranchOption = { id: number; name: string };

export type CommissionEmployeeOption = {
    id: number;
    employee_code: string;
    designation: string | null;
    commission_rate: string | null;
};

export type CommissionUserOption = { id: number; name: string };

export type CommissionCompanyOption = { id: number; name: string };
