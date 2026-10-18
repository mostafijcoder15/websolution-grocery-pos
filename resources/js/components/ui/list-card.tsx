import { ArrowRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Standard list/table card used by every list page in the project.
 * Keeps headers, tables, counts and footers visually consistent.
 */
export function ListCard({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <section
            className={cn(
                'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm',
                className,
            )}
        >
            {children}
        </section>
    );
}

export function ListCardHeader({
    icon: Icon,
    eyebrow,
    title,
    description,
    count,
    viewAllHref,
    viewAllLabel = 'View All',
    actions,
}: {
    icon: LucideIcon;
    eyebrow: string;
    title: string;
    description?: string;
    count?: number | string;
    viewAllHref?: string;
    viewAllLabel?: string;
    actions?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#2f4f7a]/10 text-[#2f4f7a]">
                    <Icon className="size-5" />
                </div>
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                        {eyebrow}
                    </p>
                    <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-bold tracking-tight text-slate-900">
                            {title}
                        </h3>
                        {count !== undefined && (
                            <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                                {count}
                            </span>
                        )}
                    </div>
                    {description && (
                        <p className="truncate text-[13px] text-slate-500">
                            {description}
                        </p>
                    )}
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                {actions}
                {viewAllHref && (
                    <a
                        href={viewAllHref}
                        className="flex items-center gap-1 text-[13px] font-semibold text-[#2f4f7a] hover:underline"
                    >
                        {viewAllLabel}
                        <ArrowRight className="size-3.5" />
                    </a>
                )}
            </div>
        </div>
    );
}

export function ListTable({ children }: { children: ReactNode }) {
    return (
        <div className="overflow-x-auto tabular-nums">
            <table className="w-full text-sm">{children}</table>
        </div>
    );
}

export function ListHead({ className, children }: { className?: string; children: ReactNode }) {
    return (
        <thead className={className}>
            <tr className="border-b border-[#17304f] bg-[#1e3a5f]">
                {children}
            </tr>
        </thead>
    );
}

export function ListHeadCell({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <th
            className={cn(
                'px-5 py-3 text-left text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap text-white/90 uppercase',
                className,
            )}
        >
            {children}
        </th>
    );
}

export function ListBody({ children }: { children: ReactNode }) {
    return <tbody className="divide-y divide-slate-100 bg-white">{children}</tbody>;
}

export function ListRow({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <tr className={cn('transition-colors hover:bg-slate-50', className)}>
            {children}
        </tr>
    );
}

export function ListCell({
    className,
    primary,
    children,
}: {
    className?: string;
    primary?: boolean;
    children: ReactNode;
}) {
    return (
        <td
            className={cn(
                'px-5 py-3.5 whitespace-nowrap',
                primary
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-500',
                className,
            )}
        >
            {children}
        </td>
    );
}

export function ListFooter({ children }: { children: ReactNode }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-[13px] text-slate-500">
            {children}
        </div>
    );
}

export function StatusDot({
    dotClassName,
    textClassName,
    children,
}: {
    dotClassName: string;
    textClassName: string;
    children: ReactNode;
}) {
    return (
        <span className="flex items-center gap-1.5">
            <span className={cn('size-2 shrink-0 rounded-full', dotClassName)} />
            <span className={cn('text-xs font-semibold', textClassName)}>
                {children}
            </span>
        </span>
    );
}
