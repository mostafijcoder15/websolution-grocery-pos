import flatpickr from 'flatpickr';
import type { Options } from 'flatpickr/dist/types/options';
import { CalendarDays } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export type DatePickerMode = 'date' | 'time';

type DatePickerProps = {
    id: string;
    /** Form field name (YYYY-MM-DD / HH:MM submitted). Omit for controlled-only usage. */
    name?: string;
    /** Controlled value: YYYY-MM-DD (date) or HH:MM (time). Empty string clears. */
    value: string;
    onChange: (value: string) => void;
    onBlur?: () => void;
    min?: string;
    max?: string;
    mode?: DatePickerMode;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
    ariaInvalid?: boolean;
};

/**
 * Project-standard date/time picker.
 *
 * All date-related fields must use this component (never a native
 * `<input type="date">`) so the UX is identical everywhere: calendar popup,
 * `d M Y` display, `Y-m-d` submit value, and time-only support for
 * opening-hours style fields.
 */
export function DatePicker({
    id,
    name,
    value,
    onChange,
    onBlur,
    min,
    max,
    mode = 'date',
    placeholder,
    disabled = false,
    className,
    ariaInvalid = false,
}: DatePickerProps) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const instanceRef = useRef<flatpickr.Instance | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const onBlurRef = useRef(onBlur);
    onBlurRef.current = onBlur;

    const isTime = mode === 'time';

    useEffect(() => {
        const node = inputRef.current;

        if (!node) {
            return;
        }

        const options: Options = {
            allowInput: true,
            altInput: true,
            altFormat: isTime ? 'h:i K' : 'd M Y',
            clickOpens: true,
            dateFormat: isTime ? 'H:i' : 'Y-m-d',
            disableMobile: true,
            enableTime: isTime,
            noCalendar: isTime,
            time_24hr: isTime,
            defaultDate: value === '' ? undefined : value,
            minDate: min === undefined || min === '' ? undefined : min,
            maxDate: max === undefined || max === '' ? undefined : max,
            onChange: (selectedDates, dateStr) => {
                onChangeRef.current(selectedDates.length === 0 ? '' : dateStr);
            },
            onClose: () => {
                onBlurRef.current?.();
            },
        };

        const instance = flatpickr(node, options);
        instanceRef.current = Array.isArray(instance) ? instance[0] : instance;

        // flatpickr switches the original input to type="hidden", but that
        // alone does not guarantee hiding under every stylesheet. Force it:
        // the alternate (pretty) input is the only visible field.
        node.setAttribute('hidden', '');
        node.style.display = 'none';

        return () => {
            instanceRef.current?.destroy();
            instanceRef.current = null;
        };
        // Re-create only when the mode or bounds change; value syncs below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isTime, min, max]);

    // Keep the calendar in sync when the value changes externally
    // (form reset, filter clear, min/max clamping by a sibling field).
    useEffect(() => {
        const instance = instanceRef.current;

        if (!instance) {
            return;
        }

        if (value === '') {
            instance.clear();
        } else {
            instance.setDate(value, false);
        }
    }, [value]);

    // Mirror the disabled state onto flatpickr's inputs. flatpickr
    // refuses to open on a disabled input, and the alternate (visible)
    // input needs the flag too for correct dimmed styling.
    // NOTE: never use `instance.set('disable', ...)` here — that option
    // expects an array of disabled dates, not a boolean, and crashes.
    useEffect(() => {
        const instance = instanceRef.current;

        if (!instance) {
            return;
        }

        instance.input.disabled = disabled;

        if (instance.altInput) {
            instance.altInput.disabled = disabled;
        }
    }, [disabled]);

    return (
        <span className={cn('relative block', className)}>
            <input
                ref={inputRef}
                id={id}
                name={name}
                defaultValue={value}
                placeholder={
                    placeholder ?? (isTime ? 'Select time' : 'Select date')
                }
                disabled={disabled}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={ariaInvalid}
                data-date-picker={mode}
                className="border-input focus-visible:ring-ring h-9 w-full rounded-md border bg-white pr-9 pl-3 text-sm shadow-xs outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <CalendarDays className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400" />
        </span>
    );
}
