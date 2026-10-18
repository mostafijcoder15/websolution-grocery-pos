import { WarehouseForm } from '@/components/warehouse-form';
import type {
    Warehouse,
    WarehouseBranch,
    WarehouseCompany,
    WarehouseManager,
} from '@/types/warehouse';
import type { BreadcrumbItem } from '@/types/navigation';
export default function Edit({
    warehouse,
    branches,
    managers,
    companies,
    companyName,
    hasDefaultWarehouse,
}: {
    warehouse: Warehouse;
    branches: WarehouseBranch[];
    managers: WarehouseManager[];
    companies: WarehouseCompany[];
    companyName: string | null;
    hasDefaultWarehouse: boolean;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <WarehouseForm
                warehouse={warehouse}
                branches={branches}
                managers={managers}
                companies={companies}
                companyName={companyName}
                hasDefaultWarehouse={hasDefaultWarehouse}
            />
        </main>
    );
}
Edit.layout = {
    breadcrumbs: [
        { title: 'Warehouses', href: '/warehouses' },
        { title: 'Edit Warehouse', href: '#' },
    ] satisfies BreadcrumbItem[],
};
