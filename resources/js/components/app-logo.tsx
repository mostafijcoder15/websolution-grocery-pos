import AppLogoIcon from '@/components/app-logo-icon';

export default function AppLogo() {
    return (
        <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex aspect-square size-10 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f] shadow-sm">
                <AppLogoIcon className="size-5 fill-current text-white" />
            </div>
            <div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate text-[17px] font-semibold tracking-tight text-slate-800">
                    Smart POS
                </span>
                <span className="truncate text-xs font-normal text-slate-400">
                    Management System
                </span>
            </div>
        </div>
    );
}
