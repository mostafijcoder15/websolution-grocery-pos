import { CouponForm } from '@/components/coupon-form';
import type {
    CouponCompany,
    CouponDiscountOption,
} from '@/types/coupon';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyId,
    companyName,
    discounts,
}: {
    companies: CouponCompany[];
    companyId: number | null;
    companyName: string | null;
    discounts: CouponDiscountOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4 sm:p-6">
            <CouponForm
                coupon={null}
                coupons={companies}
                discounts={discounts}
                companyId={companyId}
                companyName={companyName}
                isEdit={false}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/coupons' },
        { title: 'Coupons', href: '/coupons' },
        { title: 'Add Coupon', href: '#' },
    ] satisfies BreadcrumbItem[],
};
