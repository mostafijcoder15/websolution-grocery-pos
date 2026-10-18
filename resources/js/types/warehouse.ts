import type { Paginated } from '@/types/company';
export type WarehouseCompany = { id: number; name: string };
export type WarehouseBranch = {
    id: number;
    company_id?: number;
    name: string;
    code?: string;
};
export type WarehouseInventorySummary = {
    products: number;
    stock_units: string;
    low_stock: number;
    out_of_stock: number;
    last_activity_at: string | null;
};
export type WarehouseManager = {
    id: number;
    company_id?: number;
    name: string;
    email?: string | null;
    phone?: string | null;
};
export type WarehouseLocation = {
    id: number;
    warehouse_id: number;
    zone: string | null;
    aisle: string | null;
    rack: string | null;
    shelf: string | null;
    bin: string | null;
    location_code: string;
    capacity: string | null;
    is_active: boolean;
};
export type Warehouse = {
    id: number;
    company_id: number;
    branch_id: number | null;
    name: string;
    code: string;
    type: 'store' | 'cold' | 'central';
    address: string | null;
    phone: string | null;
    manager_id: number | null;
    capacity: string | null;
    temperature_zone: 'ambient' | 'refrigerated' | 'frozen';
    is_default: boolean;
    is_active: boolean;
    branch?: WarehouseBranch | null;
    manager?: WarehouseManager | null;
    company?: { id: number; name: string; slug?: string };
    locations?: WarehouseLocation[];
    locations_count?: number;
    active_locations_count?: number;
    created_at: string;
    updated_at: string;
};
export type WarehousePage = Paginated<Warehouse>;
export type LocationListRow = WarehouseLocation & {
    warehouse?: {
        id: number;
        name: string;
        branch?: { id: number; name: string } | null;
    } | null;
};
export type WarehouseLocationPage = Paginated<LocationListRow>;
export type LocationFilters = {
    search: string | null;
    status: string | null;
    warehouse: string | null;
};
export type LocationSummary = {
    total: number;
    active: number;
    inactive: number;
};
