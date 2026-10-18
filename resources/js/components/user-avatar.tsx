import { useInitials } from '@/hooks/use-initials';
import { cn } from '@/lib/utils';
import { StatusDot } from '@/components/ui/list-card';
import { useEffect, useState } from 'react';

/**
 * Compact user avatar: photo when available, initials otherwise.
 * Broken image URLs fall back to initials automatically.
 * Follows the same visual language as the branch/management modules.
 */
export function UserAvatar({
    name,
    avatar,
    size = 'md',
}: {
    name: string;
    avatar?: string | null;
    size?: 'sm' | 'md' | 'lg';
}) {
    const getInitials = useInitials();
    const initials = getInitials(name) || '•';
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [avatar]);

    const sizes = {
        sm: 'size-7 text-[11px]',
        md: 'size-9 text-xs',
        lg: 'size-14 text-lg',
    } as const;

    if (avatar && !failed) {
        return (
            <img
                src={avatar}
                alt={name}
                loading="lazy"
                onError={() => setFailed(true)}
                className={cn(
                    'shrink-0 rounded-full border border-slate-200 object-cover',
                    sizes[size],
                )}
            />
        );
    }

    return (
        <span
            aria-hidden="true"
            className={cn(
                'flex shrink-0 items-center justify-center rounded-full bg-[#1e3a5f]/10 font-bold text-[#1e3a5f]',
                sizes[size],
            )}
        >
            {initials}
        </span>
    );
}

export function UserStatusBadge({ isActive }: { isActive: boolean }) {
    return (
        <StatusDot
            dotClassName={isActive ? 'bg-emerald-500' : 'bg-slate-400'}
            textClassName={isActive ? 'text-emerald-700' : 'text-slate-500'}
        >
            {isActive ? 'Active' : 'Inactive'}
        </StatusDot>
    );
}
