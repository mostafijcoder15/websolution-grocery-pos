import { CouponForm } from '@/components/coupon-form';
import type {
    Coupon,
    CouponCompany,
    CouponDiscountOption,
} from '@/types/coupon';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    coupon,
    companies,
    companyName,
    discounts,
}: {
    coupon: Coupon;
    companies: CouponCompany[];
    companyName: string | null;
    discounts: CouponDiscountOption[];
}) {
    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4 sm:p-6">
            <CouponForm
                coupon={coupon}
                coupons={companies}
                discounts={discounts}
                companyId={coupon.company_id}
                companyName={companyName}
                isEdit={true}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/coupons' },
        { title: 'Coupons', href: '/coupons' },
        { title: 'Edit Coupon', href: '#' },
    ] satisfies BreadcrumbItem[],
};
