import { PromotionForm } from '@/components/promotion-form';
import type { PromotionCompany } from '@/types/promotion';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyId,
    companyName,
    branches,
}: {
    companies: PromotionCompany[];
    companyId: number | null;
    companyName: string | null;
    branches: { id: number; name: string; company_id: number }[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <PromotionForm
                promotion={null}
                companies={companies}
                companyId={companyId}
                companyName={companyName}
                branches={branches}
                isEdit={false}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/promotions' },
        { title: 'Promotions', href: '/promotions' },
        { title: 'Add Promotion', href: '/promotions/create' },
    ] satisfies BreadcrumbItem[],
};
