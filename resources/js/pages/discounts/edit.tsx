import { DiscountForm } from '@/components/discount-form';
import type {
    Discount,
    DiscountApplicableOnOption,
    DiscountBranch,
    DiscountCompany,
    DiscountTypeOption,
} from '@/types/discount';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    discount,
    companies,
    companyId,
    companyName,
    typeOptions,
    applicableOnOptions,
}: {
    discount: Discount;
    companies: DiscountCompany[];
    companyId: number | null;
    companyName: string | null;
    typeOptions: DiscountTypeOption[];
    applicableOnOptions: DiscountApplicableOnOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
            <DiscountForm
                discount={discount}
                companies={companies}
                companyId={companyId}
                companyName={companyName}
                typeOptions={typeOptions}
                applicableOnOptions={applicableOnOptions}
                isEdit={true}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/discounts' },
        { title: 'Discounts', href: '/discounts' },
        { title: 'Edit Discount', href: '#' },
    ] satisfies BreadcrumbItem[],
};
