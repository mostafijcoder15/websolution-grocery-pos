import type { ReactNode } from 'react';

/**
 * Shared filter controls for the Reports section.
 *
 * The native <select> and the Input component ship different base styles —
 * different border colour, padding, font size and shadow — so mixing them in
 * one filter row produced controls of visibly different heights. One class
 * string is used for every filter control so they all render at the same
 * size, and one wrapper component is used for every labelled field so the
 * labels and the controls beneath them always line up.
 */
export const filterFieldClass =
    'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]';

/**
 * A labelled filter control.
 *
 * Every field uses this, so a label can never wrap to two lines and push
 * its control out of alignment with the ones beside it.
 */
export function FilterField({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    return (
        <div className="min-w-0">
            <label className="mb-1 block truncate text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                {label}
            </label>
            {children}
        </div>
    );
}
