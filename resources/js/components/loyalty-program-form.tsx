import { Link, router } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Star } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField, FormSection } from '@/components/form-field';
import { ToggleSwitch, focusFirstError } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { LoyaltyCompany, LoyaltyProgram } from '@/types/loyalty';

const FIELD_CLASS =
    'h-9 rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]';

export function LoyaltyProgramForm({
    program,
    companies,
    companyId = null,
    companyName,
    isEdit = false,
}: {
    program: LoyaltyProgram | null;
    companies: LoyaltyCompany[];
    companyId?: number | null;
    companyName: string | null;
    isEdit?: boolean;
}) {
    const [form, setForm] = useState({
        name: program?.name ?? '',
        points_per_currency: program?.points_per_currency ?? '1.0000',
        redemption_rate: program?.redemption_rate ?? '100.0000',
        is_active: program?.is_active ?? true,
        company_id: program?.company_id ?? companyId ?? '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);

    const validate = (): boolean => {
        const nextErrors: Record<string, string> = {};

        if (form.name.trim().length < 2) {
            nextErrors.name = 'Program name must be at least 2 characters.';
        }
        if (Number.isNaN(parseFloat(form.points_per_currency))) {
            nextErrors.points_per_currency = 'Enter the earn rate.';
        } else if (parseFloat(form.points_per_currency) < 0) {
            nextErrors.points_per_currency =
                'The earn rate must be zero or greater.';
        }
        if (Number.isNaN(parseFloat(form.redemption_rate))) {
            nextErrors.redemption_rate = 'Enter the redemption rate.';
        } else if (parseFloat(form.redemption_rate) <= 0) {
            nextErrors.redemption_rate =
                'The redemption rate must be greater than zero, otherwise points can never be spent.';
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
            focusFirstError(errors, [
                'name',
                'points_per_currency',
                'redemption_rate',
                'company_id',
            ]);
            toast.error('Please fix the errors above.');
            return;
        }

        setSubmitting(true);

        const url = isEdit ? `/loyalty/${program!.id}` : '/loyalty';

        router[isEdit ? 'patch' : 'post'](
            url,
            {
                name: form.name.trim(),
                points_per_currency: form.points_per_currency,
                redemption_rate: form.redemption_rate,
                is_active: form.is_active,
                company_id: form.company_id || undefined,
            },
            {
                preserveScroll: true,
                onSuccess: () => setSubmitting(false),
                onError: (serverErrors) => {
                    setSubmitting(false);
                    setErrors(serverErrors as Record<string, string>);
                    toast.error(
                        'Failed to save the program. Please try again.',
                    );
                },
            },
        );
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <FormSection
                title="Program rules"
                description="Set how many points members earn and what they are worth."
                icon={<Star className="size-4" />}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        id="company_id"
                        label="Company"
                        hint="The company this program belongs to."
                        error={errors.company_id}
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
                                {companies.map((company) => (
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
                        label="Program Name"
                        hint="For example: Standard Points."
                        error={errors.name}
                    >
                        <Input
                            id="name"
                            value={form.name}
                            onChange={(event) =>
                                setForm({ ...form, name: event.target.value })
                            }
                            placeholder="e.g. Standard Points"
                        />
                    </FormField>

                    <FormField
                        id="points_per_currency"
                        label="Earn Rate"
                        hint="Points earned per ৳1 spent. 0.1 means 1 point per ৳10."
                        error={errors.points_per_currency}
                    >
                        <Input
                            id="points_per_currency"
                            value={form.points_per_currency}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    points_per_currency: event.target.value,
                                })
                            }
                            placeholder="e.g. 0.1000"
                        />
                    </FormField>

                    <FormField
                        id="redemption_rate"
                        label="Redemption Rate"
                        hint="Points needed to redeem ৳1. 100 means 100 points = ৳1."
                        error={errors.redemption_rate}
                    >
                        <Input
                            id="redemption_rate"
                            value={form.redemption_rate}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    redemption_rate: event.target.value,
                                })
                            }
                            placeholder="e.g. 100.0000"
                        />
                    </FormField>

                    <FormField
                        id="is_active"
                        label="Active"
                        hint="An inactive program earns and redeems nothing."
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
                <Link href="/loyalty">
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
                            <Star className="mr-2 size-4" />
                            Update Program
                        </>
                    ) : (
                        <>
                            <Star className="mr-2 size-4" />
                            Create Program
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
}
