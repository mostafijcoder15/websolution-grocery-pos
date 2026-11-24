import { router } from '@inertiajs/react';
import { KeyRound, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import type { ManagedUser } from '@/types/user';

function validatePassword(value: string): string | undefined {
    if (value === '') {
        return 'New password is required.';
    }
    if (value.length < 8) {
        return 'Password must be at least 8 characters.';
    }
    return undefined;
}

/**
 * Admin password-reset workflow: confirm the target, set a new password
 * (with confirmation), revoke other sessions on save.
 */
export function ResetPasswordDialog({
    user,
    passwordHint,
    open,
    onOpenChange,
}: {
    user: ManagedUser | null;
    passwordHint: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [processing, setProcessing] = useState(false);
    const [touched, setTouched] = useState(false);

    useEffect(() => {
        if (open) {
            setPassword('');
            setConfirm('');
            setProcessing(false);
            setTouched(false);
        }
    }, [open, user?.id]);

    if (user === null) {
        return null;
    }

    const passwordError = touched ? validatePassword(password) : undefined;
    const confirmError =
        touched && confirm !== ''
            ? confirm !== password
                ? 'Passwords do not match.'
                : undefined
            : touched && confirm === '' && password !== ''
              ? 'Please confirm the new password.'
              : undefined;

    const canSubmit =
        validatePassword(password) === undefined && confirm === password;

    const submit = (): void => {
        setTouched(true);
        if (!canSubmit) {
            toast.error('Please fix the highlighted fields.');
            return;
        }
        setProcessing(true);
        router.post(
            `/admin/users/${user.id}/reset-password`,
            { password, password_confirmation: confirm },
            {
                preserveScroll: true,
                onSuccess: () => onOpenChange(false),
                onError: () => toast.error('Could not reset the password.'),
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                            <KeyRound className="size-4" />
                        </span>
                        Reset password
                    </DialogTitle>
                    <DialogDescription>
                        Set a new password for{' '}
                        <span className="font-semibold text-slate-800">
                            {user.name}
                        </span>{' '}
                        ({user.email}). Their other active sessions will be
                        signed out. The password is never shown again after
                        saving.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-3">
                    <FormField
                        id="reset-password"
                        label="New password"
                        required
                        error={passwordError}
                        hint={passwordError ? undefined : passwordHint}
                    >
                        <Input
                            id="reset-password"
                            type="password"
                            value={password}
                            autoComplete="new-password"
                            aria-invalid={!!passwordError}
                            onChange={(event) =>
                                setPassword(event.target.value)
                            }
                            onBlur={() => setTouched(true)}
                            className="h-9"
                        />
                    </FormField>
                    <FormField
                        id="reset-password-confirm"
                        label="Confirm new password"
                        required
                        error={confirmError}
                    >
                        <Input
                            id="reset-password-confirm"
                            type="password"
                            value={confirm}
                            autoComplete="new-password"
                            aria-invalid={!!confirmError}
                            onChange={(event) => setConfirm(event.target.value)}
                            onBlur={() => setTouched(true)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    submit();
                                }
                            }}
                            className="h-9"
                        />
                    </FormField>
                </div>

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={processing}
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={submit}
                        disabled={processing || !canSubmit}
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        {processing && (
                            <LoaderCircle className="size-4 animate-spin" />
                        )}
                        {processing ? 'Resetting...' : 'Reset password'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
