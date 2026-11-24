import { AppContent } from '@/components/app-content';
import { AppShell } from '@/components/app-shell';
import { AppSidebar } from '@/components/app-sidebar';
import { AppSidebarHeader } from '@/components/app-sidebar-header';
import type { AppLayoutProps } from '@/types';

export default function AppSidebarLayout({
    children,
    breadcrumbs = [],
}: AppLayoutProps) {
    return (
        <AppShell variant="sidebar" className="flex-col">
            <AppSidebarHeader breadcrumbs={breadcrumbs} />
            <div className="flex w-full flex-1">
                <AppSidebar />
                <AppContent
                    variant="sidebar"
                    className="min-w-0 overflow-x-clip bg-slate-100"
                >
                    <div className="flex-1 bg-slate-100">
                        {children}
                    </div>
                </AppContent>
            </div>
        </AppShell>
    );
}
