import type { Paginated } from '@/types/company';

export type ProductOption = { id: number; name: string };

/** Compact product payload used by the label printer lookup. */
export type ProductLabelItem = {
    id: number;
    name: string;
    code: string;
    sku: string | null;
    price: string | number | null;
    barcode: string | null;
    barcode_format: string | null;
    unit: string | null;
    stock_quantity: string | number | null;
};

export type ProductCategoryOption = {
    id: number;
    name: string;
    require_expiry_entry: boolean;
    require_batch_entry: boolean;
};

export type ProductUnitOption = {
    id: number;
    name: string;
    short_code: string | null;
};

export type ProductWarehouseOption = {
    id: number;
    company_id: number;
    name: string;
    is_default: boolean;
};

export type ProductTaxOption = {
    id: number;
    name: string;
    code: string | null;
    rate: string | number;
    type: 'percentage' | 'fixed';
};

export type ProductCompany = { id: number; name: string };

export type ProductVariant = {
    id: number;
    product_id: number;
    name: string | null;
    sku_suffix: string | null;
    cost_price: string | number | null;
    selling_price: string | number | null;
    is_active: boolean;
};

export type ProductBarcode = {
    id: number;
    product_id: number;
    code: string;
    type: string | null;
    unit_id: number | null;
    unit?: { id: number; name: string; short_code: string | null } | null;
    is_primary: boolean;
    is_active: boolean;
};

export type ProductPriceRow = {
    id: number;
    product_id: number;
    price_type: string | null;
    branch_id: number | null;
    branch?: { id: number; name: string } | null;
    effective_from: string | null;
    effective_to: string | null;
    price: string | number | null;
    status: string | null;
};

export type Product = {
    id: number;
    company_id: number;
    category_id: number;
    brand_id: number | null;
    manufacturer_id: number | null;
    parent_product_id: number | null;
    code: string;
    sku: string | null;
    name: string;
    slug: string | null;
    unit_id: number;
    purchase_unit_id: number | null;
    tax_id: number | null;
    cost_price: string | number | null;
    price: string | number | null;
    wholesale_price: string | number | null;
    discount_price: string | number | null;
    discount_type?: 'fixed' | 'percentage' | null;
    mrp?: string | number | null;
    min_stock: string | number | null;
    reorder_level: string | number | null;
    track_batch: boolean;
    has_expiry: boolean;
    is_weighable: boolean;
    tare_weight: string | number | null;
    shelf_life_days: number | null;
    min_selling_quantity: string | number | null;
    max_discount_percent: string | number | null;
    weight: string | number | null;
    image: string | null;
    image_url: string | null;
    gallery: string[] | null;
    gallery_urls: string[];
    description: string | null;
    barcode_format: string | null;
    is_serialized: boolean;
    tax_inclusive: boolean;
    print_barcode_on_label: boolean;
    min_age_required: number | null;
    restricted_sale_hours: string | null;
    storage_temp_min: string | number | null;
    storage_temp_max: string | number | null;
    origin_country: string | null;
    organic_certified: boolean;
    halal_certified: boolean;
    contains_allergens: string[] | null;
    nutrition_info: Record<string, string> | null;
    seasonal: boolean;
    season_start: string | null;
    season_end: string | null;
    is_active: boolean;
    featured: boolean;
    company?: { id: number; name: string };
    category?: { id: number; name: string; slug?: string | null };
    brand?: { id: number; name: string } | null;
    manufacturer?: { id: number; name: string } | null;
    unit?: { id: number; name: string; short_code: string | null } | null;
    purchase_unit?: {
        id: number;
        name: string;
        short_code: string | null;
    } | null;
    tax?: {
        id: number;
        name: string;
        code: string | null;
        rate: string | number;
        type: string;
    } | null;
    taxes?: ProductTaxOption[];
    variants?: ProductVariant[];
    barcodes?: ProductBarcode[];
    prices?: ProductPriceRow[];
    variants_count?: number;
    barcodes_count?: number;
    taxes_count?: number;
    sale_items_count?: number;
    stock_levels_count?: number;
    stock_quantity?: string | number | null;
    primary_barcode?: { id: number; product_id: number; code: string } | null;
    deleted_at?: string | null;
    created_at: string;
    updated_at: string;
};

export type ProductFilters = {
    search: string | null;
    status: string | null;
    category: string | null;
    brand: string | null;
    trashed: string | null;
};

export type ProductPage = Paginated<Product>;

export type ProductSummary = {
    total: number;
    active: number;
    inactive: number;
    archived: number;
};
