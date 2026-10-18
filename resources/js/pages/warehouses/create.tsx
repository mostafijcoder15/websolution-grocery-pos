import { WarehouseForm } from '@/components/warehouse-form';
import type {
    WarehouseBranch,
    WarehouseCompany,
    WarehouseManager,
} from '@/types/warehouse';
import type { BreadcrumbItem } from '@/types/navigation';
export default function Create({
    branches,
    managers,
    companies,
    companyName,
    hasDefaultWarehouse,
}: {
    branches: WarehouseBranch[];
    managers: WarehouseManager[];
    companies: WarehouseCompany[];
    companyName: string | null;
    hasDefaultWarehouse: boolean;
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <WarehouseForm
                branches={branches}
                managers={managers}
                companies={companies}
                companyName={companyName}
                hasDefaultWarehouse={hasDefaultWarehouse}
            />
        </main>
    );
}
Create.layout = {
    breadcrumbs: [
        { title: 'Warehouses', href: '/warehouses' },
        { title: 'Create Warehouse', href: '/warehouses/create' },
    ] satisfies BreadcrumbItem[],
};
