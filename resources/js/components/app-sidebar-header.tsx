import { Link, usePage } from '@inertiajs/react';
import { Bell, ChevronDown, Plus } from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { CompanyLogo } from '@/components/company-logo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { UserMenuContent } from '@/components/user-menu-content';
import { useInitials } from '@/hooks/use-initials';
import { getUserRoleLabel } from '@/hooks/use-navigation';
import { dashboard } from '@/routes';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItemType[];
}) {
    const { auth } = usePage().props;
    const getInitials = useInitials();
    const pageTitle = breadcrumbs[breadcrumbs.length - 1]?.title ?? 'Dashboard';
    const roleLabel = getUserRoleLabel(auth);
    const company = auth.company;

    return (
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white pr-3 pl-2 shadow-sm md:px-4 md:pl-3 print:hidden">
            <div className="flex min-w-0 items-center gap-2 sm:gap-4">
                <SidebarTrigger className="shrink-0 text-slate-600 hover:bg-slate-100 hover:text-slate-900" />
                <Link
                    href={dashboard()}
                    prefetch
                    className="flex h-11 max-w-48 shrink-0 items-center overflow-hidden sm:max-w-64"
                    aria-label={company?.name ?? 'WebBiz'}
                >
                    {company ? (
                        <CompanyLogo
                            name={company.name}
                            logo={company.logo}
                            size="xl"
                        />
                    ) : (
                        <AppLogo tone="dark" />
                    )}
                </Link>
                <div className="hidden h-6 w-px bg-slate-200 lg:block" />
                <h1 className="hidden min-w-0 truncate text-xl font-extrabold tracking-tight whitespace-nowrap text-[#1e3a5f] lg:block">
                    {pageTitle}
                </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            aria-label="Notifications"
                            data-test="notifications-menu"
                            className="flex h-10 items-center gap-2 rounded-xl bg-[#1b5bb5] px-3 text-[13px] font-semibold text-white shadow-sm transition-colors outline-none hover:bg-[#164e96] focus-visible:ring-2 focus-visible:ring-[#1b5bb5]/40 sm:px-4"
                        >
                            <Bell className="size-4" />
                            <span className="hidden md:inline">
                                Notifications
                            </span>
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        align="end"
                        sideOffset={10}
                        className="w-80 overflow-hidden rounded-2xl border-slate-200 p-0 shadow-xl"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                            <p className="text-sm font-bold text-slate-800">
                                Notifications
                            </p>
                            <span className="rounded-full bg-[#1b5bb5]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1b5bb5]">
                                0 new
                            </span>
                        </div>
                        <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
                            <div className="flex size-12 items-center justify-center rounded-full bg-[#1b5bb5]/10">
                                <Bell className="size-6 text-[#1b5bb5]" />
                            </div>
                            <p className="text-sm font-semibold text-slate-800">
                                You&apos;re all caught up
                            </p>
                            <p className="text-xs text-slate-400">
                                No new notifications right now.
                            </p>
                        </div>
                    </DropdownMenuContent>
                </DropdownMenu>

                <Link
                    href="/pos"
                    prefetch
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1b5bb5] px-3 text-[13px] font-semibold text-white shadow-sm transition-colors outline-none hover:bg-[#164e96] focus-visible:ring-2 focus-visible:ring-[#1b5bb5]/40 sm:px-4"
                    data-test="topbar-new-sale"
                >
                    <Plus className="size-4" strokeWidth={3} />
                    <span className="hidden sm:inline">Add Sale</span>
                </Link>

                {auth.user && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                data-test="topbar-user-menu"
                                className="flex h-10 items-center gap-2 rounded-xl px-1.5 transition-colors outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-300 sm:px-2"
                            >
                                <Avatar className="size-9 shrink-0 overflow-hidden rounded-full ring-2 ring-[#1b5bb5]/30">
                                    <AvatarImage
                                        src={auth.user.avatar}
                                        alt={auth.user.name}
                                    />
                                    <AvatarFallback className="bg-[#1b5bb5] text-sm font-bold text-white">
                                        {getInitials(auth.user.name)}
                                    </AvatarFallback>
                                </Avatar>
                                <span className="hidden min-w-0 text-left leading-tight md:block">
                                    <span className="block max-w-36 truncate text-[13px] font-bold text-slate-800">
                                        {auth.user.name}
                                    </span>
                                    {roleLabel && (
                                        <span className="block max-w-36 truncate text-[11px] font-medium text-slate-400">
                                            {roleLabel}
                                        </span>
                                    )}
                                </span>
                                <ChevronDown className="hidden size-4 shrink-0 text-slate-400 md:block" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            className="min-w-56 rounded-xl"
                            align="end"
                            sideOffset={10}
                        >
                            <UserMenuContent user={auth.user} />
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}

                <span className="hidden items-center gap-1.5 rounded-full bg-[#22b14c]/10 py-1.5 pr-3 pl-2.5 lg:flex">
                    <span className="relative flex size-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22b14c] opacity-60" />
                        <span className="relative inline-flex size-2.5 rounded-full bg-[#22b14c]" />
                    </span>
                    <span className="text-[12px] font-bold text-[#1da344]">
                        Online
                    </span>
                </span>
            </div>
        </header>
    );
}
