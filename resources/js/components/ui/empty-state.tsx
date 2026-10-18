import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type EmptyStateProps = {
    icon: LucideIcon;
    title: string;
    description?: string;
    action?: ReactNode;
    className?: string;
};

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
    return (
        <div className={cn('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
            <div className="flex size-12 items-center justify-center rounded-xl border border-[#d9e3ee] bg-[#f6f9fc] text-[#1e3a5f] shadow-xs">
                <Icon className="size-5" strokeWidth={1.8} />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-[#1e3a5f]">{title}</h3>
            {description && <p className="mt-1 max-w-xs text-sm leading-6 text-[#49627f]">{description}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}
