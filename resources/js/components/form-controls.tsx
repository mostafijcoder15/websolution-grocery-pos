import { Link } from '@inertiajs/react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Shared enterprise form controls used by the Company, Branch and
 * Warehouse management modules. Keep every module on this single
 * visual language instead of duplicating controls per module.
 */

export function ToggleSwitch({
    id,
    label,
    description,
    checked,
    onChange,
}: {
    id: string;
    label: string;
    description?: string;
    checked: boolean;
    onChange: (next: boolean) => void;
}) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="min-w-0">
                <p
                    id={`${id}-label`}
                    className="text-sm font-medium text-slate-800"
                >
                    {label}
                </p>
                {description && (
                    <p className="mt-0.5 text-xs leading-4 text-slate-500">
                        {description}
                    </p>
                )}
            </div>
            <button
                type="button"
                id={id}
                role="switch"
                aria-checked={checked}
                aria-labelledby={`${id}-label`}
                onClick={() => onChange(!checked)}
                className={cn(
                    'relative h-[22px] w-10 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    checked ? 'bg-[#1e3a5f]' : 'bg-slate-300',
                )}
            >
                <span
                    aria-hidden="true"
                    className={cn(
                        'absolute top-[3px] left-[3px] size-4 rounded-full bg-white shadow transition-transform',
                        checked && 'translate-x-[18px]',
                    )}
                />
            </button>
        </div>
    );
}

export type ComboboxOption = {
    value: string;
    label: string;
    sublabel?: string;
};

export function SearchableCombobox({
    id,
    name,
    value,
    onChange,
    options,
    placeholder,
    searchPlaceholder = 'Search...',
    emptyText = 'No results found.',
    clearLabel,
    ariaInvalid,
}: {
    id: string;
    name: string;
    value: string;
    onChange: (next: string) => void;
    options: ComboboxOption[];
    placeholder: string;
    searchPlaceholder?: string;
    emptyText?: string;
    clearLabel?: string;
    ariaInvalid?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const boxRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) {
            return;
        }
        const onPointerDown = (event: globalThis.MouseEvent): void => {
            if (
                boxRef.current &&
                !boxRef.current.contains(event.target as Node)
            ) {
                setOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open ]);

    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (needle === '') {
            return options;
        }
        return options.filter((option) =>
            `${option.label} ${option.sublabel ?? ''}`
                .toLowerCase()
                .includes(needle),
        );
    }, [options, query]);

    const selected = options.find((option) => option.value === value);

    const select = (next: string): void => {
        onChange(next);
        setOpen(false);
        setQuery('');
    };

    return (
        <div ref={boxRef} className="relative">
            <input type="hidden" name={name} value={value} />
            <button
                type="button"
                id={id}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-invalid={ariaInvalid}
                onClick={() => setOpen((isOpen) => !isOpen)}
                className={cn(
                    'flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-white px-3 text-sm shadow-xs outline-none transition focus-visible:ring-2 focus-visible:ring-ring',
                    ariaInvalid ? 'border-red-400' : 'border-input',
                )}
            >
                <span
                    className={cn(
                        'truncate',
                        !selected && 'text-muted-foreground',
                    )}
                >
                    {selected ? selected.label : placeholder}
                </span>
                <ChevronDown className="size-4 shrink-0 opacity-50" />
            </button>
            {open && (
                <div
                    role="listbox"
                    aria-label={placeholder}
                    className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg"
                >
                    <div className="relative p-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={searchPlaceholder}
                            aria-label={searchPlaceholder}
                            className="h-8 w-full rounded-md border border-slate-200 pr-2 pl-8 text-sm outline-none focus:border-ring"
                        />
                    </div>
                    {clearLabel !== undefined && (
                        <button
                            type="button"
                            role="option"
                            aria-selected={value === ''}
                            onClick={() => select('')}
                            className="flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-slate-600 hover:bg-slate-100"
                        >
                            {clearLabel}
                            {value === '' && (
                                <Check className="size-4 text-[#1e3a5f]" />
                            )}
                        </button>
                    )}
                    {filtered.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={option.value === value}
                            onClick={() => select(option.value)}
                            className="flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-slate-100"
                        >
                            <span className="min-w-0">
                                <span className="block truncate font-medium text-slate-800">
                                    {option.label}
                                </span>
                                {option.sublabel && (
                                    <span className="block truncate text-xs text-slate-500">
                                        {option.sublabel}
                                    </span>
                                )}
                            </span>
                            {option.value === value && (
                                <Check className="size-4 shrink-0 text-[#1e3a5f]" />
                            )}
                        </button>
                    ))}
                    {filtered.length === 0 && (
                        <p className="px-3 py-2 text-sm text-slate-500">
                            {emptyText}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * Reusable read-only information item for detail pages
 * (Company, Branch, Warehouse, Supplier, Customer, Employee).
 */
export function InfoItem({
    label,
    value,
    mono,
    href,
}: {
    label: string;
    value?: string | null;
    mono?: boolean;
    href?: string;
}) {
    return (
        <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                {label}
            </p>
            <p
                className={
                    mono
                        ? 'mt-1 font-mono text-sm break-words text-slate-600'
                        : 'mt-1 text-sm break-words text-slate-700'
                }
            >
                {value ? (
                    href ? (
                        <Link
                            href={href}
                            className="font-medium text-[#1e3a5f] hover:underline"
                        >
                            {value}
                        </Link>
                    ) : (
                        value
                    )
                ) : (
                    <span className="text-slate-400">Not provided</span>
                )}
            </p>
        </div>
    );
}

/**
 * Focus the first field (by element id) present in the error map,
 * following the given key order. Dotted keys map to dashed ids.
 */
export function focusFirstError(
    errorMap: Record<string, string | undefined>,
    order: string[],
): void {
    for (const key of order) {
        if (!errorMap[key]) {
            continue;
        }
        const element = document.getElementById(key.replaceAll('.', '-'));
        if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            element.focus({ preventScroll: true });
        }
        return;
    }
}

/**
 * Watches an Inertia `<Form>` render-prop state: flags successful
 * submission (to silence leave-guards) and reports fresh server-side
 * validation errors exactly once per change.
 */
export function FormSubmitWatcher({
    wasSuccessful,
    errors,
    onSubmitted,
    onServerErrors,
}: {
    wasSuccessful: boolean;
    errors: Record<string, string>;
    onSubmitted: () => void;
    onServerErrors: (serverErrors: Record<string, string>) => void;
}) {
    const previousKey = useRef('{}');
    const submittedRef = useRef(onSubmitted);
    submittedRef.current = onSubmitted;
    const errorRef = useRef(onServerErrors);
    errorRef.current = onServerErrors;

    useEffect(() => {
        if (wasSuccessful) {
            submittedRef.current();
        }
    }, [wasSuccessful]);

    useEffect(() => {
        const key = JSON.stringify(errors);
        if (key !== previousKey.current) {
            previousKey.current = key;
            if (Object.keys(errors).length > 0) {
                errorRef.current(errors);
            }
        }
    }, [errors]);

    return null;
}
