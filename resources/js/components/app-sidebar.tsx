import { Link, router, usePage } from '@inertiajs/react';
import { LogOut } from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { SidebarMenuGroup } from '@/components/sidebar-menu-group';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
    SidebarSeparator,
} from '@/components/ui/sidebar';
import { useNavigation } from '@/hooks/use-navigation';
import { dashboard, logout } from '@/routes';

export function AppSidebar() {
    const groups = useNavigation();
    const { auth } = usePage().props;

    const handleLogout = () => {
        router.flushAll();
    };

    return (
        <Sidebar
            collapsible="icon"
            variant="sidebar"
            className="top-16! h-[calc(100svh-4rem)]! border-r border-[#164e96] bg-[#1b5bb5] print:hidden"
        >
            <SidebarHeader className="bg-transparent px-4 pt-4 pb-0 md:hidden">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            size="lg"
                            asChild
                            tooltip={{
                                children: 'WebBiz',
                                side: 'right',
                                align: 'center',
                            }}
                            className="h-auto justify-start p-0 hover:bg-transparent"
                        >
                            <Link href={dashboard()} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
                <SidebarSeparator className="mx-0 mt-4 bg-white/15" />
            </SidebarHeader>

            <SidebarContent className="sidebar-scroll gap-2 bg-[#1b5bb5] px-0 pt-4 pb-4">
                {groups.map((group) => (
                    <SidebarMenuGroup key={group.label} group={group} />
                ))}
            </SidebarContent>

            {auth.user && (
                <SidebarFooter className="border-t border-white/10 bg-[#1b5bb5] p-3">
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                asChild
                                tooltip={{
                                    children: 'Log out',
                                    side: 'right',
                                    align: 'center',
                                }}
                                className="h-11 justify-center rounded-xl bg-[#22b14c]! px-4 font-semibold text-white! shadow-md transition-all duration-150 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0! hover:bg-[#1da344]! hover:text-white!"
                            >
                                <Link
                                    href={logout()}
                                    as="button"
                                    onClick={handleLogout}
                                    data-test="sidebar-logout"
                                >
                                    <span className="flex-1 text-left group-data-[collapsible=icon]:hidden">
                                        Logout
                                    </span>
                                    <LogOut className="size-5 shrink-0 text-white" />
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarFooter>
            )}

            <SidebarRail />
        </Sidebar>
    );
}
