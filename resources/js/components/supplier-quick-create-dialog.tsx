import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/form-field';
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
import type { PurchaseOrderOption } from '@/types/purchase-order';

type FieldKey =
    | 'name'
    | 'contact_name'
    | 'phone'
    | 'email'
    | 'tax_id'
    | 'branch_id'
    | 'address_line'
    | 'address_city'
    | 'address_state'
    | 'address_postal_code'
    | 'address_country';

type FormState = Record<FieldKey, string>;

const placeholders: Record<FieldKey, string> = {
    name: 'e.g. Fresh Farm Supplies',
    contact_name: 'e.g. Rahim Uddin',
    phone: 'e.g. 01700000000',
    email: 'e.g. sales@supplier.com',
    tax_id: 'e.g. 123456789012',
    branch_id: '',
    address_line: 'e.g. House 12, Road 5',
    address_city: 'e.g. Dhaka',
    address_state: 'e.g. Dhaka Division',
    address_postal_code: 'e.g. 1212',
    address_country: 'e.g. Bangladesh',
};

const emptyForm: FormState = {
    name: '',
    contact_name: '',
    phone: '',
    email: '',
    tax_id: '',
    branch_id: '',
    address_line: '',
    address_city: '',
    address_state: '',
    address_postal_code: '',
    address_country: '',
};

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

function readCookie(name: string): string {
    const match = document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${name}=`));

    return match ? decodeURIComponent(match.split('=')[1]) : '';
}

function SectionTitle({ children }: { children: ReactNode }) {
    return (
        <div className="border-border text-muted-foreground border-b pb-1 text-xs font-semibold tracking-wide uppercase">
            {children}
        </div>
    );
}

export function SupplierQuickCreateDialog({
    open,
    onOpenChange,
    companyId,
    branchOptions,
    onCreated,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companyId: string;
    branchOptions: { id: number; name: string; is_main?: boolean }[];
    onCreated: (supplier: PurchaseOrderOption) => void;
}) {
    // A single branch is fixed and shown read-only; with several branches the
    // main branch is preselected and the user can pick another one.
    const onlyBranch = branchOptions.length === 1 ? branchOptions[0] : null;
    const defaultBranchId = onlyBranch
        ? String(onlyBranch.id)
        : String(branchOptions.find((option) => option.is_main)?.id ?? '');
    const initialForm = (): FormState => ({
        ...emptyForm,
        branch_id: defaultBranchId,
    });

    const [form, setForm] = useState<FormState>(initialForm);
    const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
    const [processing, setProcessing] = useState(false);

    const set = (key: FieldKey) => (value: string) =>
        setForm((current) => ({ ...current, [key]: value }));

    const field = (
        key: FieldKey,
        label: string,
        input: 'text' | 'number' | 'email' = 'text',
        hint?: string,
    ) => (
        <FormField
            id={`quick_${key}`}
            label={label}
            error={errors[key]}
            hint={hint}
        >
            <Input
                id={`quick_${key}`}
                type={input}
                min={input === 'number' ? '0' : undefined}
                step={input === 'number' ? '0.01' : undefined}
                value={form[key]}
                placeholder={placeholders[key]}
                aria-invalid={!!errors[key]}
                onChange={(event) => set(key)(event.target.value)}
                className="h-9"
            />
        </FormField>
    );

    const reset = (): void => {
        setForm(initialForm());
        setErrors({});
    };

    const handleOpenChange = (nextOpen: boolean): void => {
        if (!nextOpen) {
            reset();
        }
        onOpenChange(nextOpen);
    };

    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>,
    ): Promise<void> => {
        // Rendered in a portal inside the parent PO form; keep its submit isolated.
        event.preventDefault();
        event.stopPropagation();
        setErrors({});
        setProcessing(true);

        const payload: Record<string, string | number | null> = {
            company_id: companyId === '' ? null : Number(companyId),
        };
        (Object.keys(form) as FieldKey[]).forEach((key) => {
            payload[key] = form[key] === '' ? null : form[key];
        });
        payload.branch_id =
            form.branch_id === '' ? null : Number(form.branch_id);

        try {
            const response = await fetch('/suppliers', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-XSRF-TOKEN': readCookie('XSRF-TOKEN'),
                },
                body: JSON.stringify(payload),
            });
            const data = await response.json();

            if (response.status === 422) {
                const fieldErrors: Record<string, string> = {};
                Object.entries(
                    (data.errors ?? {}) as Record<string, string[]>,
                ).forEach(([key, messages]) => {
                    fieldErrors[key] = messages[0];
                });
                setErrors(fieldErrors);
                toast.error('Please fix the highlighted fields.');

                return;
            }

            if (!response.ok) {
                toast.error(data.message ?? 'Could not add supplier.');

                return;
            }

            toast.success('Supplier added.');
            onCreated(data.supplier as PurchaseOrderOption);
            handleOpenChange(false);
        } catch {
            toast.error('Could not add supplier. Please try again.');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-2xl [&>button]:text-white">
                <DialogHeader className="bg-[#1b5bb5] px-6 py-5 text-white">
                    <DialogTitle className="text-white">
                        Add Supplier
                    </DialogTitle>
                    <DialogDescription className="text-white/80">
                        Quick add with the main details. More can be edited
                        later in Suppliers.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="grid gap-5 p-6">
                    <div className="grid gap-4">
                        <SectionTitle>Supplier Information</SectionTitle>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                                {field('name', 'Supplier Name *')}
                            </div>
                            {field('contact_name', 'Contact Person')}
                            {field('phone', 'Phone')}
                            {field('email', 'Email', 'email')}
                            {field('tax_id', 'Tax ID')}
                            {onlyBranch ? (
                                <FormField id="quick_branch_id" label="Branch">
                                    <Input
                                        id="quick_branch_id"
                                        value={onlyBranch.name}
                                        readOnly
                                        className="bg-muted h-9"
                                    />
                                </FormField>
                            ) : (
                                branchOptions.length > 1 && (
                                    <FormField
                                        id="quick_branch_id"
                                        label="Branch"
                                        error={errors.branch_id}
                                        hint="Optional home branch for this supplier."
                                    >
                                        <select
                                            id="quick_branch_id"
                                            value={form.branch_id}
                                            onChange={(event) =>
                                                set('branch_id')(
                                                    event.target.value,
                                                )
                                            }
                                            className={selectClassName}
                                        >
                                            <option value="">No branch</option>
                                            {branchOptions.map((option) => (
                                                <option
                                                    key={option.id}
                                                    value={String(option.id)}
                                                >
                                                    {option.name}
                                                </option>
                                            ))}
                                        </select>
                                    </FormField>
                                )
                            )}
                        </div>
                    </div>

                    <div className="grid gap-4">
                        <SectionTitle>Address</SectionTitle>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                                {field('address_line', 'Street Address')}
                            </div>
                            {field('address_city', 'City')}
                            {field('address_state', 'State / Division')}
                            {field('address_postal_code', 'Postal Code')}
                            {field('address_country', 'Country')}
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={processing}
                            className="min-w-32 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            {processing && (
                                <LoaderCircle className="size-4 animate-spin" />
                            )}
                            Save Supplier
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
