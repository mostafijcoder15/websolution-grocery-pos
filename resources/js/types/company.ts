export type CompanyCurrencyOption = {
    code: string;
    name: string;
    symbol: string | null;
    is_base?: boolean;
};

export type CompanyDomain = {
    id: number;
    company_id: number;
    domain: string;
    is_primary: boolean;
    is_active: boolean;
};

export type CompanyAddress = {
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
};

export type Company = {
    id: number;
    name: string;
    slug: string;
    legal_name: string | null;
    tax_id: string | null;
    email: string | null;
    phone: string | null;
    phone_2: string | null;
    website: string | null;
    address: CompanyAddress | null;
    currency: string;
    logo: string | null;
    registration_number: string | null;
    vat_number: string | null;
    timezone: string;
    date_format: string;
    fiscal_year_start_month: number;
    is_active: boolean;
    domains?: CompanyDomain[];
    primary_domain?: CompanyDomain[];
    created_at: string;
};

export type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
    total: number;
    links: { url: string | null; label: string; active: boolean }[];
};
