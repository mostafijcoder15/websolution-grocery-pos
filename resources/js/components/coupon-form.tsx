import { Link, router } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Ticket } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField, FormSection } from '@/components/form-field';
import { focusFirstError } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
    Coupon,
    CouponCompany,
    CouponDiscountOption,
} from '@/types/coupon';

const FIELD_CLASS =
    'h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]';

function discountSummary(option: CouponDiscountOption): string {
    const value =
        option.discount_type === 'percentage'
            ? `${option.discount_value}%`
            : `৳${option.discount_value}`;
    const scope =
        option.applicable_on === 'all'
            ? 'all items'
            : option.applicable_on.replace(/s$/, '');
    const until = option.valid_until ? ` · until ${option.valid_until}` : '';

    return `${value} off · ${scope}${until}`;
}

export function CouponForm({
    coupon,
    coupons,
    discounts,
    companyId = null,
    companyName,
    isEdit = false,
}: {
    coupon: Coupon | null;
    coupons: CouponCompany[];
    discounts: CouponDiscountOption[];
    companyId?: number | null;
    companyName: string | null;
    isEdit?: boolean;
}) {
    const [form, setForm] = useState({
        code: coupon?.code ?? '',
        discount_id: coupon ? String(coupon.discount_id) : '',
        company_id: coupon?.company_id ?? companyId ?? '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);

    const validate = (): boolean => {
        const nextErrors: Record<string, string> = {};
        const code = form.code.trim().toUpperCase();

        if (!code) {
            nextErrors.code = 'Coupon code is required.';
        } else if (code.length < 3) {
            nextErrors.code = 'Coupon code must be at least 3 characters.';
        } else if (!/^[A-Z0-9_-]+$/.test(code)) {
            nextErrors.code =
                'Use letters, numbers, dashes and underscores only.';
        }

        if (!form.discount_id) {
            nextErrors.discount_id = 'Please select a discount.';
        }
        if (!form.company_id) {
            nextErrors.company_id = 'Please select a company.';
        }

        setErrors(nextErrors);

        return Object.keys(nextErrors).length === 0;
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
        event.preventDefault();

        if (!validate()) {
            focusFirstError(errors, ['code', 'discount_id', 'company_id']);
            toast.error('Please fix the errors above.');
            return;
        }

        setSubmitting(true);

        const url = isEdit ? `/coupons/${coupon!.id}` : '/coupons';

        router[isEdit ? 'patch' : 'post'](
            url,
            {
                code: form.code.trim().toUpperCase(),
                discount_id: form.discount_id,
                company_id: form.company_id || undefined,
            },
            {
                preserveScroll: true,
                onSuccess: () => setSubmitting(false),
                onError: (serverErrors) => {
                    setSubmitting(false);
                    setErrors(serverErrors as Record<string, string>);
                    toast.error('Failed to save coupon. Please try again.');
                },
            },
        );
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <FormSection
                title="Coupon Details"
                description="Issue a single-use code that redeems a discount."
                icon={<Ticket className="size-4" />}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="company_id"
                        label="Company"
                        hint="The company this coupon belongs to."
                        error={errors.company_id}
                    >
                        {coupons.length === 0 ? (
                            <Input
                                id="company_id"
                                value={companyName ?? ''}
                                readOnly
                                className="cursor-not-allowed bg-slate-100"
                                onChange={() => {}}
                            />
                        ) : (
                            <select
                                id="company_id"
                                value={form.company_id}
                                onChange={(event) =>
                                    setForm({
                                        ...form,
                                        company_id: event.target.value,
                                    })
                                }
                                className={FIELD_CLASS}
                            >
                                <option value="">Select company</option>
                                {coupons.map((company) => (
                                    <option
                                        key={company.id}
                                        value={String(company.id)}
                                    >
                                        {company.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </FormField>

                    <FormField
                        id="code"
                        label="Coupon Code"
                        hint="Letters, numbers, dashes and underscores."
                        error={errors.code}
                    >
                        <Input
                            id="code"
                            value={form.code}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    code: event.target.value.toUpperCase(),
                                })
                            }
                            placeholder="e.g. WELCOME10"
                            className="font-mono uppercase"
                        />
                    </FormField>

                    <div className="sm:col-span-2">
                        <FormField
                            id="discount_id"
                            label="Discount"
                            hint="The discount this coupon redeems at the till."
                            error={errors.discount_id}
                        >
                            {discounts.length === 0 ? (
                                <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
                                    No discount is available to issue right now.
                                </p>
                            ) : (
                                <select
                                    id="discount_id"
                                    value={form.discount_id}
                                    onChange={(event) =>
                                        setForm({
                                            ...form,
                                            discount_id: event.target.value,
                                        })
                                    }
                                    className={FIELD_CLASS}
                                >
                                    <option value="">Select a discount</option>
                                    {discounts.map((option) => (
                                        <option
                                            key={option.id}
                                            value={String(option.id)}
                                        >
                                            {option.name} —{' '}
                                            {discountSummary(option)}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </FormField>
                    </div>
                </div>
            </FormSection>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-6">
                <Link href="/coupons">
                    <Button variant="outline">
                        <ArrowLeft className="mr-2 size-4" />
                        Back
                    </Button>
                </Link>
                <Button
                    type="submit"
                    className="bg-[#1b5bb5] text-white hover:bg-[#164e96] disabled:opacity-70"
                    disabled={submitting}
                >
                    {submitting ? (
                        <>
                            <LoaderCircle className="mr-2 size-4 animate-spin" />
                            Saving...
                        </>
                    ) : isEdit ? (
                        <>
                            <Ticket className="mr-2 size-4" />
                            Update Coupon
                        </>
                    ) : (
                        <>
                            <Ticket className="mr-2 size-4" />
                            Create Coupon
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
}
