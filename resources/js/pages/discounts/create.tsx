import { DiscountForm } from '@/components/discount-form';
import type {
    DiscountApplicableOnOption,
    DiscountBranch,
    DiscountCompany,
    DiscountTypeOption,
} from '@/types/discount';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyId,
    companyName,
    typeOptions,
    applicableOnOptions,
}: {
    companies: DiscountCompany[];
    companyId: number | null;
    companyName: string | null;
    typeOptions: DiscountTypeOption[];
    applicableOnOptions: DiscountApplicableOnOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <DiscountForm
                discount={null}
                companies={companies}
                companyId={companyId}
                companyName={companyName}
                typeOptions={typeOptions}
                applicableOnOptions={applicableOnOptions}
                isEdit={false}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/discounts' },
        { title: 'Discounts', href: '/discounts' },
        { title: 'Add Discount', href: '#' },
    ] satisfies BreadcrumbItem[],
};
