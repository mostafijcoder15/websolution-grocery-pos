import { Link } from '@inertiajs/react';
import AppLogo from '@/components/app-logo';
import { SidebarMenuGroup } from '@/components/sidebar-menu-group';
import {
    Sidebar,
    SidebarContent,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
    SidebarSeparator,
} from '@/components/ui/sidebar';
import { useNavigation } from '@/hooks/use-navigation';
import { dashboard } from '@/routes';

export function AppSidebar() {
    const groups = useNavigation();

    return (
        <Sidebar collapsible="icon" variant="sidebar" className="border-r border-slate-200 bg-white">
            <SidebarHeader className="bg-white px-4 pt-4 pb-0">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            size="lg"
                            asChild
                            tooltip={{ children: 'Smart POS', side: 'right', align: 'center' }}
                            className="h-auto justify-start p-0 hover:bg-transparent group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0!"
                        >
                            <Link href={dashboard()} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
                <SidebarSeparator className="mx-0 mt-4 bg-slate-100" />
            </SidebarHeader>

            <SidebarContent className="sidebar-scroll gap-2 bg-white px-0 py-4">
                {groups.map((group) => (
                    <SidebarMenuGroup key={group.label} group={group} />
                ))}
            </SidebarContent>

            <SidebarRail />
        </Sidebar>
    );
}
