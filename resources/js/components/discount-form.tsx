import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Calendar,
    LoaderCircle,
    Percent,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { FormField, FormSection } from '@/components/form-field';
import { ToggleSwitch, focusFirstError } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
    Discount,
    DiscountApplicableOnOption,
    DiscountBranch,
    DiscountCompany,
    DiscountType,
    DiscountTypeOption,
} from '@/types/discount';

const ERROR_ORDER = [
    'name',
    'company_id',
    'discount_type',
    'discount_value',
    'applicable_on',
    'valid_from',
    'valid_until',
    'min_purchase_amount',
    'max_discount_amount',
    'max_usage_count',
];

const FIELD_CLASS =
    'h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]';

export function DiscountForm({
    discount,
    companies,
    companyId = null,
    companyName,
    typeOptions,
    applicableOnOptions,
    isEdit = false,
}: {
    discount: Discount | null;
    companies: DiscountCompany[];
    companyId?: number | null;
    companyName: string | null;
    typeOptions: DiscountTypeOption[];
    applicableOnOptions: DiscountApplicableOnOption[];
    isEdit?: boolean;
}) {
    const [form, setForm] = useState({
        name: discount?.name ?? '',
        description: discount?.description ?? '',
        discount_type: discount?.discount_type ?? 'percentage',
        discount_value: discount?.discount_value ?? '',
        applicable_on: discount?.applicable_on ?? 'all',
        min_purchase_amount: discount?.min_purchase_amount ?? '',
        max_discount_amount: discount?.max_discount_amount ?? '',
        valid_from: discount?.valid_from ?? '',
        valid_until: discount?.valid_until ?? '',
        max_usage_count:
            discount?.max_usage_count === null ||
            discount?.max_usage_count === undefined
                ? ''
                : String(discount.max_usage_count),
        is_active: discount?.is_active ?? true,
        company_id: discount?.company_id ?? companyId ?? '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);

    const companyOptions =
        !companies.length && companyName
            ? [{ id: Number(String(form.company_id)) || 0, name: companyName }]
            : companies;

    const visibleError = (key: string): string | undefined => errors[key];

    const validate = (): boolean => {
        const nextErrors: Record<string, string> = {};

        const name = form.name.trim().replace(/\s+/g, ' ');
        if (!name) {
            nextErrors.name = 'Discount name is required.';
        } else if (name.length < 2) {
            nextErrors.name = 'Discount name must be at least 2 characters.';
        } else if (name.length > 255) {
            nextErrors.name = 'Discount name must not exceed 255 characters.';
        }

        if (!form.company_id) {
            nextErrors.company_id = 'Please select a company.';
        }

        if (
            !form.discount_value ||
            Number.isNaN(parseFloat(form.discount_value))
        ) {
            nextErrors.discount_value = 'Discount value is required.';
        } else {
            const value = parseFloat(form.discount_value);
            if (value < 0) {
                nextErrors.discount_value = 'Value must be zero or greater.';
            }
            if (form.discount_type === 'percentage' && value > 100) {
                nextErrors.discount_value =
                    'A percentage discount cannot be greater than 100.';
            }
        }

        if (!form.valid_from) {
            nextErrors.valid_from = 'Valid from is required.';
        }
        if (!form.valid_until) {
            nextErrors.valid_until = 'Valid until is required.';
        }
        if (
            form.valid_from &&
            form.valid_until &&
            form.valid_until < form.valid_from
        ) {
            nextErrors.valid_until =
                'Valid until must be on or after the valid from date.';
        }

        if (form.max_usage_count && parseInt(form.max_usage_count, 10) < 1) {
            nextErrors.max_usage_count = 'Usage limit must be at least 1.';
        }

        setErrors(nextErrors);

        return Object.keys(nextErrors).length === 0;
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
        event.preventDefault();

        if (!validate()) {
            focusFirstError(errors, ERROR_ORDER);
            toast.error('Please fix the errors above.');
            return;
        }

        setSubmitting(true);

        const url = isEdit ? `/discounts/${discount!.id}` : '/discounts';
        const payload = {
            name: form.name.trim().replace(/\s+/g, ' '),
            description: form.description || null,
            discount_type: form.discount_type,
            discount_value: form.discount_value,
            applicable_on: form.applicable_on,
            min_purchase_amount: form.min_purchase_amount || null,
            max_discount_amount: form.max_discount_amount || null,
            valid_from: form.valid_from,
            valid_until: form.valid_until,
            max_usage_count: form.max_usage_count || null,
            is_active: form.is_active,
            company_id: form.company_id || undefined,
        };

        router[isEdit ? 'patch' : 'post'](url, payload, {
            preserveScroll: true,
            onSuccess: () => setSubmitting(false),
            onError: (serverErrors) => {
                setSubmitting(false);
                setErrors(serverErrors as Record<string, string>);
                toast.error('Failed to save discount. Please try again.');
            },
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <FormSection
                title="Discount Details"
                description="Set up the core discount rule."
                icon={<Percent className="size-4" />}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="company_id"
                        label="Company"
                        hint="The company this discount belongs to."
                        error={visibleError('company_id')}
                    >
                        {companies.length === 0 ? (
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
                                {companyOptions.map((company) => (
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
                        id="name"
                        label="Discount Name"
                        hint="Customer-facing name for this discount."
                        error={visibleError('name')}
                    >
                        <Input
                            id="name"
                            value={form.name}
                            onChange={(event) =>
                                setForm({ ...form, name: event.target.value })
                            }
                            placeholder="e.g. Weekend Flash Sale"
                        />
                    </FormField>

                    <FormField
                        id="description"
                        label="Description"
                        hint="Optional details about this discount."
                        error={visibleError('description')}
                    >
                        <Input
                            id="description"
                            value={form.description ?? ''}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    description: event.target.value,
                                })
                            }
                            placeholder="e.g. Applies to all grocery items"
                        />
                    </FormField>

                    <FormField
                        id="discount_type"
                        label="Discount Type"
                        hint="How the discount is calculated."
                        error={visibleError('discount_type')}
                    >
                        <select
                            id="discount_type"
                            value={form.discount_type}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    discount_type: event.target
                                        .value as DiscountType,
                                })
                            }
                            className={FIELD_CLASS}
                        >
                            {typeOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField
                        id="discount_value"
                        label={
                            form.discount_type === 'percentage'
                                ? 'Discount Percent'
                                : 'Discount Value'
                        }
                        hint={
                            form.discount_type === 'percentage'
                                ? 'Percentage removed from the price, up to 100.'
                                : 'Amount or bundle value applied at checkout.'
                        }
                        error={visibleError('discount_value')}
                    >
                        <Input
                            id="discount_value"
                            value={form.discount_value}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    discount_value: event.target.value,
                                })
                            }
                            placeholder="e.g. 15"
                        />
                    </FormField>

                    <FormField
                        id="applicable_on"
                        label="Applies To"
                        hint="Scope of the discount. Targets are assigned on the detail page."
                        error={visibleError('applicable_on')}
                    >
                        <select
                            id="applicable_on"
                            value={form.applicable_on}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    applicable_on: event.target
                                        .value as DiscountApplicableOnOption['value'],
                                })
                            }
                            className={FIELD_CLASS}
                        >
                            {applicableOnOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </FormField>
                </div>
            </FormSection>

            <FormSection
                title="Limits & Validity"
                description="Control when and how often the discount can be used."
                icon={<Calendar className="size-4" />}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="valid_from"
                        label="Valid From"
                        hint="First day the discount can be redeemed."
                        error={visibleError('valid_from')}
                    >
                        <DatePicker
                            id="valid_from"
                            value={form.valid_from}
                            onChange={(value) =>
                                setForm({ ...form, valid_from: value })
                            }
                            ariaInvalid={Boolean(errors.valid_from)}
                        />
                    </FormField>

                    <FormField
                        id="valid_until"
                        label="Valid Until"
                        hint="Last day the discount can be redeemed."
                        error={visibleError('valid_until')}
                    >
                        <DatePicker
                            id="valid_until"
                            value={form.valid_until}
                            min={form.valid_from || undefined}
                            onChange={(value) =>
                                setForm({ ...form, valid_until: value })
                            }
                            ariaInvalid={Boolean(errors.valid_until)}
                        />
                    </FormField>

                    <FormField
                        id="min_purchase_amount"
                        label="Minimum Purchase"
                        hint="Optional minimum cart value."
                        error={visibleError('min_purchase_amount')}
                    >
                        <Input
                            id="min_purchase_amount"
                            value={form.min_purchase_amount ?? ''}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    min_purchase_amount: event.target.value,
                                })
                            }
                            placeholder="e.g. 500"
                        />
                    </FormField>

                    <FormField
                        id="max_discount_amount"
                        label="Maximum Discount"
                        hint="Optional cap on the discounted amount."
                        error={visibleError('max_discount_amount')}
                    >
                        <Input
                            id="max_discount_amount"
                            value={form.max_discount_amount ?? ''}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    max_discount_amount: event.target.value,
                                })
                            }
                            placeholder="e.g. 250"
                        />
                    </FormField>

                    <FormField
                        id="max_usage_count"
                        label="Usage Limit"
                        hint="Optional total redemption cap."
                        error={visibleError('max_usage_count')}
                    >
                        <Input
                            id="max_usage_count"
                            value={form.max_usage_count ?? ''}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    max_usage_count: event.target.value,
                                })
                            }
                            placeholder="e.g. 100"
                        />
                    </FormField>

                    <FormField
                        id="is_active"
                        label="Active"
                        hint="Inactive discounts are hidden from checkout."
                    >
                        <ToggleSwitch
                            id="is_active"
                            label="Active"
                            checked={form.is_active}
                            onChange={(checked) =>
                                setForm({ ...form, is_active: checked })
                            }
                        />
                    </FormField>
                </div>
            </FormSection>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-6">
                <Link href="/discounts">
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
                            <Percent className="mr-2 size-4" />
                            Update Discount
                        </>
                    ) : (
                        <>
                            <Building2 className="mr-2 size-4" />
                            Create Discount
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
}
