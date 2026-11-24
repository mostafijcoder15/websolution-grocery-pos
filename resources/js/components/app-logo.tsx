import AppLogoIcon from '@/components/app-logo-icon';
import { cn } from '@/lib/utils';

export default function AppLogo({
    tone = 'light',
}: {
    tone?: 'light' | 'dark';
}) {
    const isLight = tone === 'light';

    return (
        <div className="flex items-center gap-2.5 overflow-hidden">
            <div
                className={cn(
                    'flex aspect-square size-10 shrink-0 items-center justify-center rounded-xl shadow-sm',
                    isLight ? 'bg-white' : 'bg-[#1b5bb5]',
                )}
            >
                <AppLogoIcon
                    className={cn(
                        'size-5 fill-current',
                        isLight ? 'text-[#1b5bb5]' : 'text-white',
                    )}
                />
            </div>
            <div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span
                    className={cn(
                        'truncate text-[17px] font-semibold tracking-tight',
                        isLight ? 'text-white' : 'text-[#1e3a5f]',
                    )}
                >
                    WebBiz
                </span>
                <span
                    className={cn(
                        'truncate text-xs font-normal',
                        isLight ? 'text-white/70' : 'text-slate-400',
                    )}
                >
                    Management System
                </span>
            </div>
        </div>
    );
}
