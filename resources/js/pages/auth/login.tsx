import { Form, Head } from '@inertiajs/react';
import { ArrowRight, Lock, Mail, ShoppingCart } from 'lucide-react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/login';
import { request } from '@/routes/password';
import PasskeyVerify from '@/components/passkey-verify';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

export default function Login({ status, canResetPassword }: Props) {
    return (
        <>
            <Head title="Log in" />

            <PasskeyVerify />

            {status && (
                <div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-700">
                    {status}
                </div>
            )}

            <Form
                {...store.form()}
                resetOnSuccess={['password']}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.target instanceof HTMLElement) {
                        const form = e.currentTarget as HTMLFormElement;
                        if (form.checkValidity && !form.checkValidity()) return;
                        form.requestSubmit();
                    }
                }}
                className="flex flex-col gap-5"
            >
                {({ processing, errors }) => (
                    <>
                        <div className="grid gap-5">
                            <div className="grid gap-2">
                                <Label
                                    htmlFor="email"
                                    className="text-sm font-medium text-neutral-700"
                                >
                                    Email or Username
                                </Label>
                                <div className="relative">
                                    <Mail
                                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                                        aria-hidden="true"
                                    />
                                    <Input
                                        id="email"
                                        type="text"
                                        name="email"
                                        required
                                        autoFocus
                                        tabIndex={1}
                                        autoComplete="username"
                                        placeholder="Enter your email or username"
                                        aria-invalid={!!errors.email}
                                        className="h-11 rounded-lg border-neutral-200 pl-10 text-sm shadow-none focus-visible:ring-emerald-500/20"
                                    />
                                </div>
                                <InputError message={errors.email} />
                            </div>

                            <div className="grid gap-2">
                                <div className="flex items-center">
                                    <Label
                                        htmlFor="password"
                                        className="text-sm font-medium text-neutral-700"
                                    >
                                        Password
                                    </Label>
                                    {canResetPassword && (
                                        <TextLink
                                            href={request()}
                                            className="ml-auto text-sm font-medium text-emerald-600 no-underline hover:underline"
                                            tabIndex={5}
                                        >
                                            Forgot password?
                                        </TextLink>
                                    )}
                                </div>
                                <div className="relative">
                                    <Lock
                                        className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-neutral-400"
                                        aria-hidden="true"
                                    />
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        required
                                        tabIndex={2}
                                        autoComplete="current-password"
                                        placeholder="Enter your password"
                                        aria-invalid={!!errors.password}
                                        className="h-11 rounded-lg border-neutral-200 pr-10 pl-10 text-sm shadow-none focus-visible:ring-emerald-500/20"
                                    />
                                </div>
                                <InputError message={errors.password} />
                            </div>

                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="remember"
                                    name="remember"
                                    tabIndex={3}
                                    className="border-neutral-300 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600"
                                />
                                <Label
                                    htmlFor="remember"
                                    className="text-sm font-medium text-neutral-700"
                                >
                                    Remember me
                                </Label>
                            </div>

                            <Button
                                type="submit"
                                tabIndex={4}
                                disabled={processing}
                                data-test="login-button"
                                className="h-11 w-full rounded-lg bg-[#1e3a5f] text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#17304f] focus-visible:ring-[#1e3a5f]/30"
                            >
                                {processing ? (
                                    <>
                                        <Spinner />
                                        Signing in...
                                    </>
                                ) : (
                                    <>
                                        <ShoppingCart
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                        Sign In
                                        <ArrowRight
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </>
                                )}
                            </Button>
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}

Login.layout = {
    title: 'Welcome Back',
    description: 'Sign in to continue to your dashboard',
};
