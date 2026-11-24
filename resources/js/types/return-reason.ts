export type ReturnReasonOption = {
    value: string;
    label: string;
};

export type ReturnReasonRow = {
    id: number;
    company_id: number;
    name: string;
    category: string | null;
    is_active: boolean;
    usage_count: number;
    created_at: string | null;
    updated_at: string | null;
};

export type ReturnReasonFilters = {
    search: string;
    category: string;
    status: string;
};

export type ReturnReasonSummary = {
    total: number;
    active: number;
    inactive: number;
    inUse: number;
};
