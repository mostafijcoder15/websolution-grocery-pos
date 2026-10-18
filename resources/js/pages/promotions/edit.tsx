import { PromotionForm } from '@/components/promotion-form';
import type { Promotion, PromotionCompany } from '@/types/promotion';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    promotion,
    companies,
    companyId,
    companyName,
    branches,
}: {
    promotion: Promotion;
    companies: PromotionCompany[];
    companyId: number | null;
    companyName: string | null;
    branches: { id: number; name: string; company_id: number }[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <PromotionForm
                promotion={promotion}
                companies={companies}
                companyId={companyId}
                companyName={companyName}
                branches={branches}
                isEdit={true}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/promotions' },
        { title: 'Promotions', href: '/promotions' },
        { title: 'Edit Promotion', href: '#' },
    ] satisfies BreadcrumbItem[],
};
