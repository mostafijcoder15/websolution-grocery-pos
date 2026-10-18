import { Form, Link, router } from '@inertiajs/react';
import { ArrowLeft, DoorOpen, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { toast } from 'sonner';
import { FormField, FormSection } from '@/components/form-field';
import { FormSubmitWatcher, focusFirstError } from '@/components/form-controls';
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
import type { SessionRegisterOption } from '@/types/cash-register';
import type { BreadcrumbItem } from '@/types/navigation';

const ERROR_ORDER = ['register_id', 'opening_cash', 'note'];

const selectClassName =
    'border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white px-3 text-sm shadow-xs outline-none focus-visible:ring-2';

export default function Create({
    registerOptions,
}: {
    registerOptions: SessionRegisterOption[];
}) {
    const [registerId, setRegisterId] = useState('');
    const [openingCash, setOpeningCash] = useState('');
    const [note, setNote] = useState('');
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);

    const submittedRef = useRef(false);
    const submitAttemptedRef = useRef(false);
    const isDirty = registerId !== '' || openingCash !== '' || note !== '';

    const clientErrors = (): Record<string, string> => {
        const result: Record<string, string> = {};
        if (registerId === '') {
            result.register_id = 'Select a register.';
        }
        if (
            openingCash.trim() === '' ||
            !/^\d{1,10}(\.\d{1,2})?$/.test(openingCash.trim())
        ) {
            result.opening_cash = 'Enter a valid opening cash amount.';
        }
        return result;
    };

    const handleSubmitClick = (
        event: ReactMouseEvent<HTMLButtonElement>,
    ): void => {
        const errors = clientErrors();
        if (Object.keys(errors).length > 0) {
            event.preventDefault();
            event.stopPropagation();
            toast.error('Please fix the highlighted fields.');
            focusFirstError(errors, ERROR_ORDER);
            return;
        }
        submitAttemptedRef.current = true;
    };

    return (
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col p-4 sm:p-6">
            <Form
                action="/cash-registers/sessions"
                method="post"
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
                                        (serverErrors.register_id as string) ??
                                            'Please fix the highlighted fields.',
                                    );
                                    focusFirstError(serverErrors, ERROR_ORDER);
                                }
                            }}
                        />

                        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                                    Sales · Cash Registers
                                </p>
                                <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                                    Open Session
                                </h1>
                                <p className="mt-1 max-w-xl text-sm text-slate-500">
                                    Count the drawer and start a new session.
                                    Only registers without an open session are
                                    listed.
                                </p>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9"
                                asChild
                            >
                                <Link href="/cash-registers">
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
                                {(errors.register_id as string) ??
                                    'Please correct the highlighted fields before saving.'}
                            </div>
                        )}

                        <FormSection
                            title="Opening Count"
                            description="Register and starting cash."
                            icon={<DoorOpen className="size-4" />}
                        >
                            <FormField
                                id="register_id"
                                label="Register"
                                required
                                error={errors.register_id as string | undefined}
                            >
                                <select
                                    id="register_id"
                                    name="register_id"
                                    value={registerId}
                                    onChange={(event) =>
                                        setRegisterId(event.target.value)
                                    }
                                    className={selectClassName}
                                >
                                    <option value="">Select register</option>
                                    {registerOptions.map((option) => (
                                        <option
                                            key={option.id}
                                            value={String(option.id)}
                                        >
                                            {option.name} ({option.code})
                                            {option.branch
                                                ? ` · ${option.branch}`
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                            </FormField>
                            <FormField
                                id="opening_cash"
                                label="Opening Cash"
                                required
                                error={
                                    errors.opening_cash as string | undefined
                                }
                            >
                                <Input
                                    id="opening_cash"
                                    name="opening_cash"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={openingCash}
                                    inputMode="decimal"
                                    placeholder="e.g. 5000.00"
                                    onChange={(event) =>
                                        setOpeningCash(event.target.value)
                                    }
                                    className="h-9 font-mono"
                                />
                            </FormField>
                            <FormField id="note" label="Opening Note">
                                <Input
                                    id="note"
                                    name="note"
                                    value={note}
                                    maxLength={1000}
                                    placeholder="Optional note..."
                                    autoComplete="off"
                                    onChange={(event) =>
                                        setNote(event.target.value)
                                    }
                                    className="h-9"
                                />
                            </FormField>
                        </FormSection>

                        <div className="mt-4 flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-slate-500">
                                One open session per register.
                            </p>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-9"
                                    onClick={() =>
                                        isDirty
                                            ? setShowLeaveDialog(true)
                                            : router.visit('/cash-registers')
                                    }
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
                                    {processing ? 'Opening...' : 'Open Session'}
                                </Button>
                            </div>
                        </div>

                        <Dialog
                            open={showLeaveDialog}
                            onOpenChange={setShowLeaveDialog}
                        >
                            <DialogContent className="sm:max-w-md">
                                <DialogHeader>
                                    <DialogTitle>Discard changes?</DialogTitle>
                                    <DialogDescription>
                                        The opening count has not been saved.
                                    </DialogDescription>
                                </DialogHeader>
                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() =>
                                            setShowLeaveDialog(false)
                                        }
                                    >
                                        Stay
                                    </Button>
                                    <Button
                                        type="button"
                                        onClick={() =>
                                            router.visit('/cash-registers')
                                        }
                                    >
                                        Leave
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </>
                )}
            </Form>
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/cash-registers' },
        { title: 'Cash Registers', href: '/cash-registers' },
        { title: 'Open Session', href: '/cash-registers/sessions/create' },
    ] satisfies BreadcrumbItem[],
};
