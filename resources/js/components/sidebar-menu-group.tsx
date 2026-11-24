import { Link } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn } from '@/lib/utils';
import type { SidebarNavGroup, SidebarNavItem } from '@/config/navigation';

function useCloseMobileSidebar() {
    const { isMobile, setOpenMobile } = useSidebar();

    return () => {
        if (isMobile) {
            setOpenMobile(false);
        }
    };
}

function ItemBadge({
    label,
    active = false,
}: {
    label: string;
    active?: boolean;
}) {
    return (
        <span
            className={cn(
                'ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide group-data-[collapsible=icon]:hidden',
                active
                    ? 'bg-white/25 text-white!'
                    : 'bg-white/15 text-white/80',
            )}
        >
            {label}
        </span>
    );
}

function SidebarLeafItem({ item }: { item: SidebarNavItem }) {
    const { isCurrentUrl } = useCurrentUrl();
    const closeMobileSidebar = useCloseMobileSidebar();
    const isActive = isCurrentUrl(item.href);
    const Icon = item.icon;

    return (
        <SidebarMenuItem key={item.title}>
            <SidebarMenuButton
                asChild
                isActive={isActive}
                tooltip={{
                    children: item.title,
                    side: 'right',
                    align: 'center',
                }}
                className={cn(
                    'h-11 rounded-xl px-3 text-[15px] font-medium transition-all duration-150',
                    // Center icon when collapsed (icons-only mode)
                    'group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0!',
                    isActive
                        ? 'bg-[#22b14c]! font-semibold text-white! shadow-md hover:bg-[#1da344]! hover:text-white!'
                        : 'text-white/90 hover:bg-white/10 hover:text-white',
                )}
            >
                <Link href={item.href} prefetch onClick={closeMobileSidebar}>
                    <Icon
                        className={cn(
                            'size-5 shrink-0 transition-colors',
                            isActive ? 'text-white!' : 'text-white/75',
                        )}
                    />
                    <span className="truncate group-data-[collapsible=icon]:hidden">
                        {item.title}
                    </span>
                    {item.badge && (
                        <ItemBadge label={item.badge} active={isActive} />
                    )}
                </Link>
            </SidebarMenuButton>
        </SidebarMenuItem>
    );
}

function SidebarParentItem({ item }: { item: SidebarNavItem }) {
    const { isCurrentUrl, isCurrentOrParentUrl } = useCurrentUrl();
    const { state, setOpen: setSidebarOpen } = useSidebar();
    const closeMobileSidebar = useCloseMobileSidebar();
    const children = item.items ?? [];
    const Icon = item.icon;
    const isCollapsed = state === 'collapsed';

    const hasActiveChild = children.some(
        (child) => isCurrentUrl(child.href) || isCurrentOrParentUrl(child.href),
    );
    const [open, setOpen] = useState(hasActiveChild);

    // Automatically expand when a child route is active or on page refresh
    useEffect(() => {
        if (hasActiveChild) {
            setOpen(true);
        }
    }, [hasActiveChild]);

    // When collapsed (icons-only), clicking the parent expands the sidebar
    // so sub-items become reachable. Tooltip already shows the title on hover.
    const handleCollapsedClick = () => {
        if (isCollapsed) {
            setSidebarOpen(true);
            setOpen(true);
        }
    };

    return (
        <SidebarMenuItem key={item.title}>
            <Collapsible
                open={isCollapsed ? false : open}
                onOpenChange={setOpen}
                className="group/collapsible"
            >
                <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                        isActive={hasActiveChild}
                        tooltip={{
                            children: item.title,
                            side: 'right',
                            align: 'center',
                        }}
                        onClick={handleCollapsedClick}
                        className={cn(
                            'h-11 rounded-xl px-3 text-[15px] font-medium transition-all duration-150',
                            'group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0!',
                            hasActiveChild
                                ? 'bg-[#22b14c]! font-semibold text-white! shadow-md hover:bg-[#1da344]! hover:text-white!'
                                : 'text-white/90 hover:bg-white/10 hover:text-white',
                        )}
                    >
                        <Icon
                            className={cn(
                                'size-5 shrink-0 transition-colors',
                                hasActiveChild
                                    ? 'text-white!'
                                    : 'text-white/75',
                            )}
                        />
                        <span className="flex-1 truncate text-left group-data-[collapsible=icon]:hidden">
                            {item.title}
                        </span>
                        {item.badge ? (
                            <ItemBadge
                                label={item.badge}
                                active={hasActiveChild}
                            />
                        ) : (
                            <ChevronRight
                                className={cn(
                                    'ml-auto size-4 shrink-0 text-white/60 transition-transform duration-200 group-data-[collapsible=icon]:hidden group-data-[state=open]/collapsible:rotate-90',
                                    hasActiveChild && 'text-white/70!',
                                )}
                            />
                        )}
                    </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent className="data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down overflow-hidden group-data-[collapsible=icon]:hidden">
                    <SidebarMenuSub className="mr-1 ml-9 gap-0.5 py-1">
                        {children.map((child) => {
                            const isActive = isCurrentUrl(child.href);
                            const ChildIcon = child.icon;
                            const isDisabled = child.disabled === true;

                            const rowClass = cn(
                                'h-9 rounded-lg px-2.5 text-sm font-medium transition-all duration-150',
                                isDisabled
                                    ? 'cursor-not-allowed text-white/35'
                                    : isActive
                                      ? 'bg-white/15! font-semibold text-white! hover:bg-white/20! hover:text-white!'
                                      : 'text-white/90 hover:bg-white/10 hover:text-white',
                            );

                            const rowContent = (
                                <>
                                    <ChildIcon
                                        className={cn(
                                            'size-4 shrink-0',
                                            isDisabled
                                                ? 'text-white/30'
                                                : isActive
                                                  ? 'text-white!'
                                                  : 'text-white/60',
                                        )}
                                    />
                                    <span className="truncate">
                                        {child.title}
                                    </span>
                                    {child.badge && (
                                        <ItemBadge
                                            label={child.badge}
                                            active={isActive && !isDisabled}
                                        />
                                    )}
                                </>
                            );

                            return (
                                <SidebarMenuSubItem key={child.title}>
                                    <SidebarMenuSubButton
                                        asChild={!isDisabled}
                                        isActive={isActive && !isDisabled}
                                        className={rowClass}
                                        aria-disabled={isDisabled || undefined}
                                        title={
                                            isDisabled
                                                ? `${child.title} — coming soon`
                                                : undefined
                                        }
                                    >
                                        {isDisabled ? (
                                            <span>{rowContent}</span>
                                        ) : (
                                            <Link
                                                href={child.href}
                                                prefetch
                                                onClick={closeMobileSidebar}
                                            >
                                                {rowContent}
                                            </Link>
                                        )}
                                    </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                            );
                        })}
                    </SidebarMenuSub>
                </CollapsibleContent>
            </Collapsible>
        </SidebarMenuItem>
    );
}

export function SidebarMenuGroup({ group }: { group: SidebarNavGroup }) {
    // Hide the label when it only repeats the single collapsible parent name
    // (e.g. label "Sales" + parent "Sales") to avoid doubled rows.
    const singleParent = group.items.length === 1 ? group.items[0] : null;
    const hideLabel =
        !!singleParent &&
        !!singleParent.items?.length &&
        singleParent.title.toLowerCase() === group.label.toLowerCase();

    return (
        <SidebarGroup className="px-3 py-0">
            {!hideLabel && (
                <SidebarGroupLabel className="px-3 pt-1 pb-2 text-[11px] font-semibold tracking-[0.14em] text-white/60 uppercase group-data-[collapsible=icon]:hidden">
                    {group.label}
                </SidebarGroupLabel>
            )}
            <SidebarMenu className="gap-1">
                {group.items.map((item) =>
                    item.items && item.items.length > 0 ? (
                        <SidebarParentItem key={item.title} item={item} />
                    ) : (
                        <SidebarLeafItem key={item.title} item={item} />
                    ),
                )}
            </SidebarMenu>
        </SidebarGroup>
    );
}
