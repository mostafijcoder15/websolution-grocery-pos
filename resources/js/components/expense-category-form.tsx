import { Form, Link, router } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Tags, TriangleAlert } from 'lucide-react';
import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent as ReactMouseEvent,
} from 'react';
import { toast } from 'sonner';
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
    ExpenseBranchOption,
    ExpenseCategory,
    ExpenseCompanyOption,
} from '@/types/expense';

const ERROR_ORDER = ['company_id', 'name', 'type', 'branch_id'];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export function ExpenseCategoryForm({
    category,
    companies,
    companyName,
    branchOptions,
}: {
    category?: ExpenseCategory;
    companies: ExpenseCompanyOption[];
    companyName: string | null;
    branchOptions: ExpenseBranchOption[];
}) {
    const isEdit = category !== undefined;
    const action = isEdit
        ? `/expense-categories/${category.id}`
        : '/expense-categories';
    const isPlatform = companies.length > 0;

    const [companyId, setCompanyId] = useState(
        category ? String(category.company_id) : '',
    );
    const [name, setName] = useState(category?.name ?? '');
    const [type, setType] = useState<string>(category?.type ?? 'operational');
    const [branchId, setBranchId] = useState(
        category?.branch_id ? String(category.branch_id) : '',
    );
    const [isActive, setIsActive] = useState(category?.is_active ?? true);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            companyId: category ? String(category.company_id) : '',
            name: category?.name ?? '',
            type: category?.type ?? 'operational',
            branchId: category?.branch_id ? String(category.branch_id) : '',
            isActive: category?.is_active ?? true,
        }),
    );

    const snapshot = useMemo(
        () => JSON.stringify({ companyId, name, type, branchId, isActive }),
        [companyId, name, type, branchId, isActive],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        if (isPlatform && companyId === '') {
            result.company_id = 'Select a company.';
        }
        const trimmed = name.trim().replace(/\s+/g, ' ');
        if (trimmed === '') {
            result.name = 'Category name is required.';
        } else if (trimmed.length < 2) {
            result.name = 'Category name must be at least 2 characters.';
        }
        if (!['fixed', 'operational'].includes(type)) {
            result.type = 'Select a category type.';
        }
        return result;
    }, [isPlatform, companyId, name, type]);

    const markTouched = (key: string): void => {
        setTouched((previous) =>
            previous[key] ? previous : { ...previous, [key]: true },
        );
    };

    const visibleError = (
        key: string,
        serverError?: string,
    ): string | undefined => {
        if (serverError) {
            return serverError;
        }
        if (showAllErrors || touched[key]) {
            return clientErrors[key];
        }
        return undefined;
    };

    useEffect(() => {
        if (!isDirty || submittedRef.current) {
            return;
        }
        const handler = (event: BeforeUnloadEvent): void => {
            event.preventDefault();
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, [isDirty]);

    useEffect(() => {
        const remove = router.on('before', (event) => {
            const visit = event.detail.visit;
            if (submittedRef.current || bypassLeaveRef.current) {
                return;
            }
            if (!dirtyRef.current) {
                return;
            }
            if (visit.method !== 'get') {
                return;
            }
            pendingUrlRef.current = `${visit.url.pathname}${visit.url.search}`;
            setShowLeaveDialog(true);
            return false;
        });
        return () => {
            remove();
        };
    }, []);

    const handleSubmitClick = (
        event: ReactMouseEvent<HTMLButtonElement>,
    ): void => {
        if (Object.keys(clientErrors).length > 0) {
            event.preventDefault();
            event.stopPropagation();
            setShowAllErrors(true);
            toast.error('Please fix the highlighted fields.');
            focusFirstError(clientErrors, ERROR_ORDER);
            return;
        }
        submitAttemptedRef.current = true;
    };

    const backHref = isEdit
        ? `/expense-categories/${category?.id}`
        : '/expense-categories';

    const handleCancel = (): void => {
        if (!isDirty) {
            router.visit(backHref);
            return;
        }
        pendingUrlRef.current = backHref;
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/expense-categories');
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
                        onSubmitted={() => {
                            submittedRef.current = true;
                        }}
                        onServerErrors={(serverErrors) => {
                            if (submitAttemptedRef.current) {
                                submitAttemptedRef.current = false;
                                toast.error(
                                    'Please fix the highlighted fields.',
                                );
                                focusFirstError(serverErrors, ERROR_ORDER);
                            }
                        }}
                    />

                    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                                Expenses · Categories
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit
                                    ? 'Edit Expense Category'
                                    : 'Add Expense Category'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Rename, re-scope or activate this category. History keeps its link.'
                                    : 'Group expenses into fixed or operational categories.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href={backHref}>
                                <ArrowLeft className="size-4" />
                                Back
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
                            title="Category Details"
                            description="Name, type and branch scope."
                            icon={<Tags className="size-4" />}
                        >
                            {isPlatform && (
                                <FormField
                                    id="company_id"
                                    label="Company"
                                    required
                                    error={visibleError(
                                        'company_id',
                                        errors.company_id as string | undefined,
                                    )}
                                >
                                    <select
                                        id="company_id"
                                        name="company_id"
                                        value={companyId}
                                        onChange={(event) => {
                                            setCompanyId(event.target.value);
                                            markTouched('company_id');
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="">Select company</option>
                                        {companies.map((option) => (
                                            <option
                                                key={option.id}
                                                value={String(option.id)}
                                            >
                                                {option.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            )}
                            {!isPlatform && companyName && (
                                <p className="text-sm text-slate-500">
                                    Company:{' '}
                                    <span className="font-medium text-slate-800">
                                        {companyName}
                                    </span>
                                </p>
                            )}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    id="name"
                                    label="Category Name"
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
                                        placeholder="e.g. Staff Salaries"
                                        autoComplete="off"
                                        aria-invalid={
                                            !!visibleError(
                                                'name',
                                                errors.name as
                                                    | string
                                                    | undefined,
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
                                    id="type"
                                    label="Type"
                                    required
                                    error={visibleError(
                                        'type',
                                        errors.type as string | undefined,
                                    )}
                                    hint="Fixed costs repeat; operational costs vary."
                                >
                                    <select
                                        id="type"
                                        name="type"
                                        value={type}
                                        onChange={(event) => {
                                            setType(event.target.value);
                                            markTouched('type');
                                        }}
                                        className={selectClassName}
                                    >
                                        <option value="operational">
                                            Operational
                                        </option>
                                        <option value="fixed">Fixed</option>
                                    </select>
                                </FormField>
                            </div>
                            <FormField
                                id="branch_id"
                                label="Branch Scope"
                                error={visibleError(
                                    'branch_id',
                                    errors.branch_id as string | undefined,
                                )}
                                hint="Leave empty for a company-wide category."
                            >
                                <select
                                    id="branch_id"
                                    name="branch_id"
                                    value={branchId}
                                    onChange={(event) => {
                                        setBranchId(event.target.value);
                                        markTouched('branch_id');
                                    }}
                                    className={selectClassName}
                                >
                                    <option value="">
                                        Company-wide (all branches)
                                    </option>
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
                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Category"
                                    description="Inactive categories cannot be selected for new expenses."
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
                        </FormSection>
                    </div>

                    <div className="mt-4 flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-500">
                            Required fields are marked with{' '}
                            <span className="text-red-500" aria-hidden="true">
                                *
                            </span>
                        </p>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                className="h-9"
                                onClick={handleCancel}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing}
                                onClick={handleSubmitClick}
                                className="h-9 min-w-36 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            >
                                {processing && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {processing
                                    ? isEdit
                                        ? 'Saving Changes...'
                                        : 'Creating Category...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Category'}
                            </Button>
                        </div>
                    </div>

                    <Dialog
                        open={showLeaveDialog}
                        onOpenChange={setShowLeaveDialog}
                    >
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Unsaved changes</DialogTitle>
                                <DialogDescription>
                                    You have unsaved changes. Are you sure you
                                    want to leave?
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setShowLeaveDialog(false)}
                                >
                                    Stay
                                </Button>
                                <Button type="button" onClick={confirmLeave}>
                                    Leave
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </>
            )}
        </Form>
    );
}
