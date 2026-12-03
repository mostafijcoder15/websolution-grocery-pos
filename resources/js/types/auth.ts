export type User = {
    id: number;
    name: string;
    email: string;
    avatar?: string;
    email_verified_at: string | null;
    two_factor_enabled?: boolean;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type UserRole = {
    name: string;
    slug: string;
};

export type Company = {
    id: number;
    name: string;
    /** ISO 4217 code driving every money formatter in the app. */
    currency: string;
    timezone: string;
    date_format: string;
    /** Path relative to the public storage disk (logos/...). */
    logo?: string | null;
};

export type Auth = {
    user: User;
    /** Role slugs (or role objects) shared for permission-based navigation. */
    roles?: Array<string | UserRole>;
    /** Permission slugs the current user holds inside their own company. */
    permissions?: string[];
    /** Owning tenant. Null for platform users who span every company. */
    company?: Company | null;
};

export type Passkey = {
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
};

export type TwoFactorSetupData = {
    svg: string;
    url: string;
};

export type TwoFactorSecretKey = {
    secretKey: string;
};
