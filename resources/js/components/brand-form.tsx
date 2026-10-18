import { Form, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    ImagePlus,
    LoaderCircle,
    Tags,
    TriangleAlert,
    X,
} from 'lucide-react';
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
import type { Brand, BrandCompany } from '@/types/brand';

function validateName(value: string): string | undefined {
    const name = value.trim().replace(/\s+/g, ' ');
    if (name === '') {
        return 'Brand name is required.';
    }
    if (name.length < 2) {
        return 'Brand name must be at least 2 characters.';
    }
    if (name.length > 255) {
        return 'Brand name must not exceed 255 characters.';
    }
    return undefined;
}

const ERROR_ORDER = ['name', 'logo', 'company_id', 'is_active'];

export function BrandForm({
    brand,
    companies,
    companyName,
}: {
    brand?: Brand;
    companies: BrandCompany[];
    companyName: string | null;
}) {
    const isEdit = brand !== undefined;
    const action = isEdit ? `/brands/${brand.id}` : '/brands';

    const [name, setName] = useState(brand?.name ?? '');
    const [isActive, setIsActive] = useState(brand?.is_active ?? true);

    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoPreview, setLogoPreview] = useState<string | null>(
        brand?.logo_url ?? null,
    );
    const [removeLogo, setRemoveLogo] = useState(false);
    const [logoError, setLogoError] = useState<string | undefined>();
    const fileRef = useRef<HTMLInputElement>(null);

    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const bypassLeaveRef = useRef(false);
    const pendingUrlRef = useRef<string | null>(null);
    const logoObjectUrlRef = useRef<string | null>(null);

    const initialSnapshot = useRef(
        JSON.stringify({
            name: brand?.name ?? '',
            isActive: brand?.is_active ?? true,
            hasLogo: Boolean(brand?.logo_url),
        }),
    );

    const snapshot = useMemo(
        () =>
            JSON.stringify({
                name,
                isActive,
                hasLogo:
                    logoFile !== null || (logoPreview !== null && !removeLogo),
                removeLogo,
            }),
        [name, isActive, logoFile, logoPreview, removeLogo],
    );

    const isDirty = snapshot !== initialSnapshot.current;
    const dirtyRef = useRef(isDirty);
    dirtyRef.current = isDirty;

    const clientErrors = useMemo<Record<string, string>>(() => {
        const result: Record<string, string> = {};
        const nameError = validateName(name);
        if (nameError) {
            result.name = nameError;
        }
        if (logoError) {
            result.logo = logoError;
        }
        return result;
    }, [name, logoError]);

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

    useEffect(() => {
        return () => {
            if (logoObjectUrlRef.current) {
                URL.revokeObjectURL(logoObjectUrlRef.current);
            }
        };
    }, []);

    const handleLogoSelect = (file: File | undefined): void => {
        setLogoError(undefined);
        if (!file) {
            return;
        }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setLogoError('Brand logo must be a JPG, PNG or WebP file.');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            setLogoError('Brand logo must not exceed 2 MB.');
            return;
        }
        if (logoObjectUrlRef.current) {
            URL.revokeObjectURL(logoObjectUrlRef.current);
        }
        logoObjectUrlRef.current = URL.createObjectURL(file);
        setLogoFile(file);
        setLogoPreview(logoObjectUrlRef.current);
        setRemoveLogo(false);
        markTouched('logo');
    };

    const handleLogoRemove = (): void => {
        if (logoObjectUrlRef.current) {
            URL.revokeObjectURL(logoObjectUrlRef.current);
            logoObjectUrlRef.current = null;
        }
        setLogoFile(null);
        setLogoPreview(null);
        setRemoveLogo(isEdit && Boolean(brand?.logo));
        setLogoError(undefined);
        if (fileRef.current) {
            fileRef.current.value = '';
        }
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
            return;
        }
        submitAttemptedRef.current = true;
    };

    const handleCancel = (): void => {
        if (!isDirty) {
            router.visit('/brands');
            return;
        }
        pendingUrlRef.current = '/brands';
        setShowLeaveDialog(true);
    };

    const confirmLeave = (): void => {
        bypassLeaveRef.current = true;
        setShowLeaveDialog(false);
        router.visit(pendingUrlRef.current ?? '/brands');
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
                                Products · Brands
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                {isEdit ? 'Edit Brand' : 'Add Brand'}
                            </h1>
                            <p className="mt-1 max-w-xl text-sm text-slate-500">
                                {isEdit
                                    ? 'Update brand details, logo and availability.'
                                    : 'Create a new product brand for your grocery catalog.'}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            asChild
                        >
                            <Link href="/brands">
                                <ArrowLeft className="size-4" />
                                Back to Brands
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
                            title="Brand Information"
                            description="Name, logo and availability of this brand."
                            icon={<Tags className="size-4" />}
                        >
                            <FormField
                                id="name"
                                label="Brand Name"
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
                                    placeholder="e.g. Pran"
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
                                id="logo"
                                label="Brand Logo"
                                error={visibleError(
                                    'logo',
                                    errors.logo as string | undefined,
                                )}
                                hint="JPG, PNG or WebP · max 2 MB."
                            >
                                {logoPreview ? (
                                    <div className="flex items-start gap-4">
                                        <div className="relative">
                                            <img
                                                src={logoPreview}
                                                alt="Brand logo preview"
                                                className="h-24 w-24 rounded-xl border border-slate-200 bg-white object-contain p-2"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleLogoRemove}
                                                aria-label="Remove logo"
                                                className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-slate-900 text-white shadow hover:bg-slate-700"
                                            >
                                                <X className="size-3.5" />
                                            </button>
                                        </div>
                                        <div className="grid gap-2">
                                            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                                                Current Logo
                                            </p>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    fileRef.current?.click()
                                                }
                                            >
                                                Replace Logo
                                            </Button>
                                            <p className="max-w-44 truncate text-xs text-slate-500">
                                                {logoFile?.name ??
                                                    'Uploaded logo'}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-4">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                fileRef.current?.click()
                                            }
                                            className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-slate-400 hover:text-slate-500"
                                        >
                                            <ImagePlus className="size-5" />
                                            <span className="text-[11px] font-medium">
                                                Upload Logo
                                            </span>
                                        </button>
                                        <p className="text-xs text-slate-500">
                                            No logo uploaded
                                        </p>
                                    </div>
                                )}
                                <input
                                    ref={fileRef}
                                    id="logo"
                                    type="file"
                                    name="logo"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="sr-only"
                                    aria-invalid={
                                        !!visibleError(
                                            'logo',
                                            errors.logo as string | undefined,
                                        )
                                    }
                                    onChange={(event) =>
                                        handleLogoSelect(
                                            event.target.files?.[0],
                                        )
                                    }
                                />
                                {isEdit && (
                                    <input
                                        type="hidden"
                                        name="remove_logo"
                                        value={removeLogo ? '1' : '0'}
                                    />
                                )}
                            </FormField>

                            <div>
                                <ToggleSwitch
                                    id="is_active"
                                    label="Active Brand"
                                    description="Inactive brands stay in history but are hidden from new product assignments."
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
                                    This brand will belong to{' '}
                                    <span className="font-semibold text-slate-700">
                                        {companyName}
                                    </span>
                                    .
                                </p>
                            )}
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
                                        : 'Creating Brand...'
                                    : isEdit
                                      ? 'Save Changes'
                                      : 'Create Brand'}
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
