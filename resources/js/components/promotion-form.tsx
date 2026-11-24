import { Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Calendar,
    LoaderCircle,
    Megaphone,
    Percent,
    Tag,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DatePicker } from '@/components/date-picker';
import { FormField, FormSection } from '@/components/form-field';
import {
    FormSubmitWatcher,
    ToggleSwitch,
    focusFirstError,
} from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type {
    Promotion,
    PromotionBranch,
    PromotionCompany,
} from '@/types/promotion';

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Promotion name is required.';
    }
    if (name.length < 2) {
        return 'Promotion name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Promotion name must not exceed 255 characters.';
    }
    return undefined;
}

export function PromotionForm({
    promotion,
    companies,
    companyId = null,
    companyName,
    branches,
    isEdit = false,
}: {
    promotion: Promotion | null;
    companies: PromotionCompany[];
    companyId?: number | null;
    companyName: string | null;
    branches: PromotionBranch[];
    isEdit?: boolean;
}) {
    const [form, setForm] = useState({
        name: promotion?.name ?? '',
        description: promotion?.description ?? '',
        type: promotion?.type ?? 'percentage',
        value: promotion?.value ?? '',
        buy_quantity: promotion?.buy_quantity ?? '',
        get_quantity: promotion?.get_quantity ?? '',
        get_discount_percent: promotion?.get_discount_percent ?? '',
        min_quantity: promotion?.min_quantity ?? '',
        min_amount: promotion?.min_amount ?? '',
        start_date: promotion?.start_date ?? '',
        end_date: promotion?.end_date ?? '',
        stackable: promotion?.stackable ?? false,
        priority: promotion?.priority ?? 0,
        max_uses_total: promotion?.max_uses_total ?? '',
        max_uses_per_customer: promotion?.max_uses_per_customer ?? '',
        current_uses: promotion?.current_uses ?? 0,
        is_active: promotion?.is_active ?? true,
        company_id: promotion?.company_id ?? companyId ?? '',
        branch_id: promotion?.branch_id ?? '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [touched, setTouched] = useState<Record<string, boolean>>({});

    const companyIdRef = useRef<string | null>(null);
    const initialTypeRef = useRef<string | null>(null);

    useEffect(() => {
        companyIdRef.current = String(form.company_id ?? '');
        initialTypeRef.current = form.type;
    }, [form.company_id, form.type]);

    const companyOptions = useMemo(() => {
        if (!companies.length && companyName) {
            return [
                { id: Number(String(form.company_id)) || 0, name: companyName },
            ];
        }
        return companies;
    }, [companies, companyName, form.company_id]);

    const branchOptions = useMemo(() => {
        const companyId = String(form.company_id || companyIdRef.current || '');
        if (!companyId) {
            return [];
        }
        return branches.filter((b) => b.company_id === Number(companyId));
    }, [branches, form.company_id]);

    const isBxgy = form.type === 'bxgy';
    const isPromoPrice = form.type === 'promotional_price';
    const isPercentage = form.type === 'percentage';

    const markTouched = (key: string): void => {
        setTouched((previous) =>
            previous[key] ? previous : { ...previous, [key]: true },
        );
    };

    const visibleError = (key: string): string | undefined => {
        if (errors[key]) {
            return errors[key];
        }
        return undefined;
    };

    const validate = (): boolean => {
        const nextErrors: Record<string, string> = {};

        const name = form.name.trim().replace(/\s+/g, ' ');
        if (!name) {
            nextErrors.name = 'Promotion name is required.';
        } else if (name.length < 2) {
            nextErrors.name = 'Promotion name must be at least 2 characters.';
        } else if (name.length > 255) {
            nextErrors.name = 'Promotion name must not exceed 255 characters.';
        }

        if (!form.company_id) {
            nextErrors.company_id = 'Please select a company.';
        }

        if (!form.start_date) {
            nextErrors.start_date = 'Start date is required.';
        }
        if (!form.end_date) {
            nextErrors.end_date = 'End date is required.';
        }
        if (
            form.start_date &&
            form.end_date &&
            form.end_date < form.start_date
        ) {
            nextErrors.end_date =
                'End date must be on or after the start date.';
        }

        if (!form.value && !isBxgy) {
            nextErrors.value = 'Promotion value is required.';
        } else if (form.value && parseFloat(form.value) < 0) {
            nextErrors.value = 'Value must be zero or greater.';
        }

        if (isBxgy) {
            if (
                !form.buy_quantity ||
                parseInt(String(form.buy_quantity), 10) < 1
            ) {
                nextErrors.buy_quantity = 'Buy quantity must be at least 1.';
            }
            if (
                !form.get_quantity ||
                parseInt(String(form.get_quantity), 10) < 1
            ) {
                nextErrors.get_quantity = 'Get quantity must be at least 1.';
            }
        }

        if (
            form.get_discount_percent &&
            (parseFloat(String(form.get_discount_percent)) < 0 ||
                parseFloat(String(form.get_discount_percent)) > 100)
        ) {
            nextErrors.get_discount_percent =
                'Discount percent must be between 0 and 100.';
        }

        if (
            form.max_uses_total &&
            parseInt(String(form.max_uses_total), 10) < 1
        ) {
            nextErrors.max_uses_total = 'Max uses total must be at least 1.';
        }

        if (
            form.max_uses_per_customer &&
            parseInt(String(form.max_uses_per_customer), 10) < 1
        ) {
            nextErrors.max_uses_per_customer =
                'Max uses per customer must be at least 1.';
        }

        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
        event.preventDefault();

        if (!validate()) {
            focusFirstError(errors, [
                'name',
                'company_id',
                'start_date',
                'end_date',
                'value',
                'buy_quantity',
                'get_quantity',
                'get_discount_percent',
                'max_uses_total',
                'max_uses_per_customer',
            ]);
            toast.error('Please fix the errors above.');
            return;
        }

        setSubmitting(true);

        const method = isEdit ? 'patch' : 'post';
        const url = isEdit ? `/promotions/${promotion!.id}` : '/promotions';

        const payload = {
            name: form.name.trim().replace(/\s+/g, ' '),
            description: form.description,
            type: form.type,
            value: form.value,
            buy_quantity: isBxgy ? form.buy_quantity : null,
            get_quantity: isBxgy ? form.get_quantity : null,
            get_discount_percent: isBxgy ? form.get_discount_percent : null,
            min_quantity: form.min_quantity || null,
            min_amount: form.min_amount || null,
            start_date: form.start_date,
            end_date: form.end_date,
            stackable: form.stackable,
            priority: form.priority,
            max_uses_total: form.max_uses_total || null,
            max_uses_per_customer: form.max_uses_per_customer || null,
            current_uses: form.current_uses,
            is_active: form.is_active,
            company_id: form.company_id || undefined,
            branch_id: form.branch_id || null,
        };

        router[method as 'post' | 'patch'](url, payload, {
            onSuccess: () => {
                setSubmitting(false);
            },
            onError: (serverErrors) => {
                setSubmitting(false);
                setErrors(serverErrors as Record<string, string>);
                toast.error('Failed to save promotion. Please try again.');
            },
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <FormSubmitWatcher
                wasSuccessful={false}
                errors={errors}
                onSubmitted={() => {}}
                onServerErrors={() => {}}
            />

            <FormSection
                title="Promotion Details"
                description="Set up the core promotion campaign."
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="company_id"
                        label="Company"
                        hint="The company this promotion belongs to."
                        error={visibleError('company_id')}
                    >
                        {companies.length === 0 &&
                        companyIdRef.current === null ? (
                            <Input
                                id="company_id"
                                readOnly
                                placeholder="Select a company first"
                                className="cursor-not-allowed bg-slate-100"
                                onChange={() => {}}
                            />
                        ) : (
                            <select
                                id="company_id"
                                value={form.company_id}
                                onChange={(event) => {
                                    setForm({
                                        ...form,
                                        company_id: event.target.value,
                                        branch_id: '',
                                    });
                                }}
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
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
                        id="branch_id"
                        label="Branch"
                        hint="Optional. Leave empty for all branches in the company."
                        error={visibleError('branch_id')}
                    >
                        <select
                            id="branch_id"
                            value={form.branch_id}
                            onChange={(event) => {
                                setForm({
                                    ...form,
                                    branch_id: event.target.value,
                                });
                            }}
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                        >
                            <option value="">All branches</option>
                            {branchOptions.map((branch) => (
                                <option
                                    key={branch.id}
                                    value={String(branch.id)}
                                >
                                    {branch.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField
                        id="name"
                        label="Promotion Name"
                        hint="Customer-facing name for this promotion."
                        error={visibleError('name')}
                    >
                        <Input
                            id="name"
                            value={form.name}
                            onChange={(event) => {
                                markTouched('name');
                                setForm({ ...form, name: event.target.value });
                            }}
                            placeholder="e.g. Summer Sale 20%"
                        />
                    </FormField>

                    <FormField
                        id="description"
                        label="Description"
                        hint="Optional details about the promotion rules."
                        error={visibleError('description')}
                    >
                        <Input
                            id="description"
                            value={form.description}
                            onChange={(event) => {
                                setForm({
                                    ...form,
                                    description: event.target.value,
                                });
                            }}
                            placeholder="e.g. Applies to all grocery items"
                        />
                    </FormField>

                    <FormField
                        id="type"
                        label="Promotion Type"
                        hint="How the discount is calculated."
                        error={visibleError('type')}
                    >
                        <select
                            id="type"
                            value={form.type}
                            onChange={(event) => {
                                const nextType = event.target.value as
                                    | 'percentage'
                                    | 'fixed'
                                    | 'bxgy'
                                    | 'promotional_price';
                                let next = { ...form, type: nextType };
                                if (nextType !== 'bxgy') {
                                    next = {
                                        ...next,
                                        buy_quantity: '',
                                        get_quantity: '',
                                    };
                                }
                                if (nextType !== 'promotional_price') {
                                    next = { ...next, min_quantity: '' };
                                }
                                setForm(next);
                            }}
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
                        >
                            <option value="percentage">
                                Percentage Discount
                            </option>
                            <option value="fixed">Fixed Amount Discount</option>
                            <option value="bxgy">Buy X Get Y</option>
                            <option value="promotional_price">
                                Promotional Price
                            </option>
                        </select>
                    </FormField>
                </div>
            </FormSection>

            <FormSection
                title="Discount Value"
                description="Configure how much the promotion discounts."
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    {isBxgy ? (
                        <>
                            <FormField
                                id="buy_quantity"
                                label="Buy Quantity"
                                hint="Number of items the customer must buy."
                                error={visibleError('buy_quantity')}
                            >
                                <Input
                                    id="buy_quantity"
                                    type="number"
                                    min="1"
                                    value={form.buy_quantity}
                                    onChange={(event) => {
                                        markTouched('buy_quantity');
                                        setForm({
                                            ...form,
                                            buy_quantity: event.target.value,
                                        });
                                    }}
                                    placeholder="e.g. 2"
                                />
                            </FormField>
                            <FormField
                                id="get_quantity"
                                label="Get Quantity"
                                hint="Number of items the customer gets free/discounted."
                                error={visibleError('get_quantity')}
                            >
                                <Input
                                    id="get_quantity"
                                    type="number"
                                    min="1"
                                    value={form.get_quantity}
                                    onChange={(event) => {
                                        markTouched('get_quantity');
                                        setForm({
                                            ...form,
                                            get_quantity: event.target.value,
                                        });
                                    }}
                                    placeholder="e.g. 1"
                                />
                            </FormField>
                        </>
                    ) : isPromoPrice ? (
                        <>
                            <FormField
                                id="value"
                                label="Promotional Price"
                                hint="Special selling price during the promotion."
                                error={visibleError('value')}
                            >
                                <Input
                                    id="value"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={form.value}
                                    onChange={(event) => {
                                        markTouched('value');
                                        setForm({
                                            ...form,
                                            value: event.target.value,
                                        });
                                    }}
                                    placeholder="e.g. 99.00"
                                />
                            </FormField>
                            <FormField
                                id="min_quantity"
                                label="Min Quantity"
                                hint="Minimum quantity to qualify for the promotional price."
                                error={visibleError('min_quantity')}
                            >
                                <Input
                                    id="min_quantity"
                                    type="number"
                                    min="1"
                                    value={form.min_quantity}
                                    onChange={(event) => {
                                        markTouched('min_quantity');
                                        setForm({
                                            ...form,
                                            min_quantity: event.target.value,
                                        });
                                    }}
                                    placeholder="e.g. 1"
                                />
                            </FormField>
                        </>
                    ) : (
                        <>
                            <FormField
                                id="value"
                                label={
                                    isPercentage
                                        ? 'Discount Percentage'
                                        : 'Discount Amount'
                                }
                                hint={
                                    isPercentage
                                        ? 'Enter the percentage off (e.g. 20 for 20%).'
                                        : 'Enter the fixed amount off per item/order.'
                                }
                                error={visibleError('value')}
                            >
                                <Input
                                    id="value"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={form.value}
                                    onChange={(event) => {
                                        markTouched('value');
                                        setForm({
                                            ...form,
                                            value: event.target.value,
                                        });
                                    }}
                                    placeholder={
                                        isPercentage ? 'e.g. 20' : 'e.g. 50.00'
                                    }
                                />
                                {isPercentage && (
                                    <p className="mt-1 text-xs text-slate-500">
                                        Max discount is 100%.
                                    </p>
                                )}
                            </FormField>
                            {!isPercentage && (
                                <FormField
                                    id="get_discount_percent"
                                    label="Get Discount %"
                                    hint="Optional additional percentage off after the fixed amount."
                                    error={visibleError('get_discount_percent')}
                                >
                                    <Input
                                        id="get_discount_percent"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        max="100"
                                        value={form.get_discount_percent}
                                        onChange={(event) => {
                                            markTouched('get_discount_percent');
                                            setForm({
                                                ...form,
                                                get_discount_percent:
                                                    event.target.value,
                                            });
                                        }}
                                        placeholder="e.g. 10"
                                    />
                                </FormField>
                            )}
                        </>
                    )}

                    <FormField
                        id="min_quantity_common"
                        label="Min Quantity"
                        hint="Minimum items required to trigger this promotion."
                        error={visibleError('min_quantity')}
                    >
                        <Input
                            id="min_quantity_common"
                            type="number"
                            min="1"
                            value={form.min_quantity}
                            onChange={(event) => {
                                markTouched('min_quantity');
                                setForm({
                                    ...form,
                                    min_quantity: event.target.value,
                                });
                            }}
                            placeholder="e.g. 1"
                        />
                    </FormField>

                    <FormField
                        id="min_amount"
                        label="Min Amount"
                        hint="Minimum cart total required to qualify."
                        error={visibleError('min_amount')}
                    >
                        <Input
                            id="min_amount"
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.min_amount}
                            onChange={(event) => {
                                markTouched('min_amount');
                                setForm({
                                    ...form,
                                    min_amount: event.target.value,
                                });
                            }}
                            placeholder="e.g. 500.00"
                        />
                    </FormField>
                </div>
            </FormSection>

            <FormSection
                title="Validity & Usage"
                description="Set when the promotion runs and how often it can be used."
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="start_date"
                        label="Start Date"
                        hint="When the promotion becomes active."
                        error={visibleError('start_date')}
                    >
                        <DatePicker
                            id="start_date"
                            name="start_date"
                            value={form.start_date}
                            onChange={(value) => {
                                markTouched('start_date');
                                setForm({ ...form, start_date: value });
                            }}
                            ariaInvalid={!!visibleError('start_date')}
                        />
                    </FormField>
                    <FormField
                        id="end_date"
                        label="End Date"
                        hint="When the promotion expires."
                        error={visibleError('end_date')}
                    >
                        <DatePicker
                            id="end_date"
                            name="end_date"
                            value={form.end_date}
                            min={form.start_date || undefined}
                            onChange={(value) => {
                                markTouched('end_date');
                                setForm({ ...form, end_date: value });
                            }}
                            ariaInvalid={!!visibleError('end_date')}
                        />
                    </FormField>

                    <FormField
                        id="max_uses_total"
                        label="Max Uses (Total)"
                        hint="Total number of redemptions allowed. Leave empty for unlimited."
                        error={visibleError('max_uses_total')}
                    >
                        <Input
                            id="max_uses_total"
                            type="number"
                            min="1"
                            value={form.max_uses_total}
                            onChange={(event) => {
                                markTouched('max_uses_total');
                                setForm({
                                    ...form,
                                    max_uses_total: event.target.value,
                                });
                            }}
                            placeholder="e.g. 1000"
                        />
                    </FormField>
                    <FormField
                        id="max_uses_per_customer"
                        label="Max Uses (Per Customer)"
                        hint="Redemptions allowed per customer. Leave empty for unlimited."
                        error={visibleError('max_uses_per_customer')}
                    >
                        <Input
                            id="max_uses_per_customer"
                            type="number"
                            min="1"
                            value={form.max_uses_per_customer}
                            onChange={(event) => {
                                markTouched('max_uses_per_customer');
                                setForm({
                                    ...form,
                                    max_uses_per_customer: event.target.value,
                                });
                            }}
                            placeholder="e.g. 5"
                        />
                    </FormField>

                    <FormField
                        id="priority"
                        label="Priority"
                        hint="Higher numbers take precedence when multiple promotions apply."
                        error={visibleError('priority')}
                    >
                        <Input
                            id="priority"
                            type="number"
                            min="0"
                            value={String(form.priority)}
                            onChange={(event) => {
                                markTouched('priority');
                                setForm({
                                    ...form,
                                    priority:
                                        parseInt(event.target.value, 10) || 0,
                                });
                            }}
                            placeholder="0"
                        />
                    </FormField>
                </div>
            </FormSection>

            <FormSection
                title="Options"
                description="Additional promotion behavior."
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="stackable"
                        label="Stackable"
                        hint="Allow this promotion to combine with other discounts."
                    >
                        <ToggleSwitch
                            id="stackable"
                            label="Stackable"
                            checked={form.stackable}
                            onChange={(checked) => {
                                markTouched('stackable');
                                setForm({ ...form, stackable: checked });
                            }}
                        />
                    </FormField>
                    <FormField
                        id="is_active"
                        label="Active"
                        hint="Inactive promotions are hidden from customers."
                    >
                        <ToggleSwitch
                            id="is_active"
                            label="Active"
                            checked={form.is_active}
                            onChange={(checked) => {
                                markTouched('is_active');
                                setForm({ ...form, is_active: checked });
                            }}
                        />
                    </FormField>
                </div>
            </FormSection>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-6">
                <Link href="/promotions">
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
                            <Tag className="mr-2 size-4" />
                            Update Promotion
                        </>
                    ) : (
                        <>
                            <Megaphone className="mr-2 size-4" />
                            Create Promotion
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
}
