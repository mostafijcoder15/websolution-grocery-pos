import { usePage } from '@inertiajs/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useInitials } from '@/hooks/use-initials';
import { getUserRoleLabel } from '@/hooks/use-navigation';
import type { User } from '@/types';

export function UserInfo({
    user,
    showEmail = false,
    showRole = false,
}: {
    user: User;
    showEmail?: boolean;
    showRole?: boolean;
}) {
    const getInitials = useInitials();
    const { auth } = usePage().props;
    const roleLabel = getUserRoleLabel(auth);

    return (
        <>
            <Avatar className="h-8 w-8 shrink-0 overflow-hidden rounded-full">
                <AvatarImage src={user.avatar} alt={user.name} />
                <AvatarFallback className="rounded-lg bg-neutral-200 text-black dark:bg-neutral-700 dark:text-white">
                    {getInitials(user.name)}
                </AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-semibold text-slate-800">
                    {user.name}
                </span>
                {showRole && roleLabel && (
                    <span className="truncate text-xs text-slate-400">
                        {roleLabel}
                    </span>
                )}
                {showEmail && (
                    <span className="truncate text-xs text-slate-400">
                        {user.email}
                    </span>
                )}
            </div>
        </>
    );
}
