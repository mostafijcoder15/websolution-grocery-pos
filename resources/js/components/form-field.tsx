import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import InputError from '@/components/input-error';
import { cn } from '@/lib/utils';

type FormFieldProps = {
    id: string;
    label: string;
    error?: string;
    hint?: string;
    required?: boolean;
    children: ReactNode;
    className?: string;
};

export function FormField({
    id,
    label,
    error,
    hint,
    required,
    children,
    className,
}: FormFieldProps) {
    return (
        <div className={cn('grid gap-1.5', className)}>
            <Label htmlFor={id} className="text-sm font-medium text-slate-700">
                {label}
                {required && (
                    <span className="ml-1 text-red-500" aria-hidden="true">
                        *
                    </span>
                )}
            </Label>
            {children}
            <div className="min-h-3">
                {error ? (
                    <InputError
                        id={`${id}-error`}
                        message={error}
                        className="text-xs leading-4"
                    />
                ) : hint ? (
                    <p className="text-xs leading-4 text-slate-400">{hint}</p>
                ) : (
                    <span
                        aria-hidden="true"
                        className="block text-[10px] leading-3"
                    >
                        &nbsp;
                    </span>
                )}
            </div>
        </div>
    );
}

export function FormSection({
    title,
    description,
    icon,
    children,
    className,
}: {
    title: string;
    description?: string;
    icon?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn(
                'rounded-xl border border-slate-200 bg-white shadow-xs',
                className,
            )}
        >
            <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                {icon && (
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        {icon}
                    </div>
                )}
                <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                        {title}
                    </h2>
                    {description && (
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                            {description}
                        </p>
                    )}
                </div>
            </div>
            <div className="grid gap-3 p-5 sm:p-6">{children}</div>
        </section>
    );
}
