import { Form, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    LoaderCircle,
    TriangleAlert,
    Users,
} from 'lucide-react';
import { useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { toast } from 'sonner';
import { FormField, FormSection } from '@/components/form-field';
import {
    FormSubmitWatcher,
    ToggleSwitch,
    focusFirstError,
} from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CustomerGroup, GroupCompany } from '@/types/customer-group';

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Group name is required.';
    }
    if (name.length < 2) {
        return 'Group name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Group name must not exceed 255 characters.';
    }
    return undefined;
}

function validateDiscount(value: string): string | undefined {
    if (value.trim() === '') {
        return undefined;
    }
    const amount = Number(value);
    if (Number.isNaN(amount)) {
        return 'Discount must be a number.';
    }
    if (amount < 0 || amount > 100) {
        return 'Discount must be between 0 and 100%.';
    }
    return undefined;
}

const ERROR_ORDER = ['name', 'discount_percent', 'company_id'];

export function CustomerGroupForm({
    group,
    companies,
    companyName,
}: {
    group?: CustomerGroup;
    companies: GroupCompany[];
    companyName: string | null;
}) {
    const isEdit = group !== undefined;
    const action = isEdit
        ? `/customers/groups/${group.id}`
        : '/customers/groups';

    const [name, setName] = useState(group?.name ?? '');
    const [discount, setDiscount] = useState(
        group?.discount_percent !== null &&
            group?.discount_percent !== undefined
            ? String(group.discount_percent)
            : '',
    );
    const [isDefault, setIsDefault] = useState(group?.is_default ?? false);
    const [isActive, setIsActive] = useState(group?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);

    const markTouched = (field: string): void =>
        setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const nameError = validateName(name);
        if (nameError) {
            result.name = nameError;
        }
        const discountError = validateDiscount(discount);
        if (discountError) {
            result.discount_percent = discountError;
        }
        return result;
    }, [name, discount]);

    const visibleError = (
        field: string,
        serverError: string | undefined,
    ): string | undefined => {
        if (touched[field] || showAllErrors) {
            return clientErrors[field] ?? serverError;
        }
        return serverError;
    };

    const handleSubmitClick = (
        event: ReactMouseEvent<HTMLButtonElement>,
    ): void => {
        if (Object.keys(clientErrors).length > 0) {
            event.preventDefault();
            event.stopPropagation();
            setShowAllErrors(true);
            toast.error('Please fix the highlighted fields.');
            focusFirstError(clientErrors, ERROR_ORDER);
        }
    };

    return (
        <Form
            action={action}
            method={isEdit ? 'patch' : 'post'}
            options={{ preserveScroll: true }}
        >
            {({ processing, errors, wasSuccessful }) => (
                <>
                    <FormSubmitWatcher
                        wasSuccessful={wasSuccessful}
                        errors={errors as Record<string, string>}
                        onSubmitted={() => undefined}
                        onServerErrors={(serverErrors) => {
                            toast.error('Please fix the highlighted fields.');
                            focusFirstError(serverErrors, ERROR_ORDER);
                        }}
                    />

                    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                                Customers · Customer Groups
                            </p>
                            <h1 className="mt-1 text-2xl font-bold text-slate-900">
                                {isEdit
                                    ? `Edit ${group.name}`
                                    : 'New Customer Group'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update group details, discount and default assignment.'
                                    : 'Create a discount group for customer classification.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/customers/groups">
                                <ArrowLeft className="size-4" />
                                Back to Groups
                            </Link>
                        </Button>
                    </header>

                    {Object.keys(errors).length > 0 && (
                        <div
                            role="alert"
                            className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                        >
                            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                            Please correct the highlighted fields before saving.
                        </div>
                    )}

                    <div className="grid gap-4">
                        <FormSection
                            title="Group Information"
                            description="Name, line discount and availability of this group."
                            icon={<Users className="size-4" />}
                        >
                            <FormField
                                id="name"
                                label="Group Name"
                                required
                                error={visibleError(
                                    'name',
                                    errors.name as string | undefined,
                                )}
                                hint="Unique within your company."
                            >
                                <Input
                                    id="name"
                                    name="name"
                                    value={name}
                                    maxLength={255}
                                    placeholder="e.g. Wholesale"
                                    autoComplete="off"
                                    aria-invalid={
                                        !!visibleError(
                                            'name',
                                            errors.name as string | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        setName(event.target.value)
                                    }
                                    onBlur={() => markTouched('name')}
                                    className="h-9"
                                />
                            </FormField>

                            <FormField
                                id="discount_percent"
                                label="Discount %"
                                error={visibleError(
                                    'discount_percent',
                                    errors.discount_percent as
                                        | string
                                        | undefined,
                                )}
                                hint="Line discount applied to this group's sales (0–100)."
                            >
                                <Input
                                    id="discount_percent"
                                    name="discount_percent"
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.01"
                                    value={discount}
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    aria-invalid={
                                        !!visibleError(
                                            'discount_percent',
                                            errors.discount_percent as
                                                | string
                                                | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        setDiscount(event.target.value)
                                    }
                                    onBlur={() =>
                                        markTouched('discount_percent')
                                    }
                                    className="h-9 font-mono"
                                />
                            </FormField>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <ToggleSwitch
                                        id="is_default"
                                        label="Default Group"
                                        description="New customers join this group automatically."
                                        checked={isDefault}
                                        onChange={setIsDefault}
                                    />
                                    <input
                                        type="hidden"
                                        name="is_default"
                                        value={isDefault ? '1' : '0'}
                                    />
                                </div>
                                <div>
                                    <ToggleSwitch
                                        id="is_active"
                                        label="Active Group"
                                        description="Inactive groups stay in history but accept no new customers."
                                        checked={isActive}
                                        onChange={(next) => {
                                            setIsActive(next);
                                            markTouched('is_active');
                                        }}
                                    />
                                    <input
                                        type="hidden"
                                        name="is_active"
                                        value={isActive ? '1' : '0'}
                                    />
                                </div>
                            </div>

                            {!isEdit && companies.length > 0 && (
                                <FormField
                                    id="company_id"
                                    label="Company"
                                    required
                                    error={
                                        errors.company_id as string | undefined
                                    }
                                >
                                    <select
                                        id="company_id"
                                        name="company_id"
                                        aria-invalid={!!errors.company_id}
                                        className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2"
                                        defaultValue=""
                                    >
                                        <option value="" disabled>
                                            Select a company
                                        </option>
                                        {companies.map((company) => (
                                            <option
                                                key={company.id}
                                                value={company.id}
                                            >
                                                {company.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            )}
                            {companyName && (
                                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                                    <Building2 className="size-3.5" />
                                    This group will belong to{' '}
                                    <span className="font-semibold text-slate-700">
                                        {companyName}
                                    </span>
                                </p>
                            )}
                        </FormSection>

                        <div className="flex justify-end gap-2">
                            <Button variant="outline" asChild>
                                <Link
                                    href={
                                        isEdit
                                            ? `/customers/groups/${group.id}`
                                            : '/customers/groups'
                                    }
                                >
                                    Cancel
                                </Link>
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing}
                                onClick={handleSubmitClick}
                                className="min-w-28"
                            >
                                {processing && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {isEdit ? 'Save Changes' : 'Create Group'}
                            </Button>
                        </div>
                    </div>
                </>
            )}
        </Form>
    );
}
