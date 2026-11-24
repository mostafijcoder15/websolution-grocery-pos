import { Building2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Company logo with graceful fallback.
 *
 * Served through `/media/{path}` (MediaController) instead of `/storage/...`
 * so shared hosts without `php artisan storage:link` still render it.
 * If the image fails to load, initials (or a building icon) are shown instead.
 */
export function CompanyLogo({
    name,
    logo,
    size = 'md',
    className,
}: {
    name?: string | null;
    logo?: string | null;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    className?: string;
}) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [logo]);

    const initials = (name ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase();
    const logoUrl = logo && !failed ? `/media/${logo}` : null;

    if (size === 'xl') {
        // Full-width wordmark logo — shown in the top bar; no company name text beside it.
        if (logoUrl) {
            return (
                <img
                    src={logoUrl}
                    alt={name ? `${name} logo` : 'Company logo'}
                    onError={() => setFailed(true)}
                    className={cn(
                        'h-11 max-w-44 object-contain sm:max-w-56',
                        className,
                    )}
                />
            );
        }

        return (
            <div
                aria-hidden="true"
                className={cn(
                    'flex h-11 min-w-11 items-center justify-center rounded-xl bg-[#1e3a5f]/10 px-3 text-sm font-bold text-[#1e3a5f]',
                    className,
                )}
            >
                {initials || <Building2 className="size-5" />}
            </div>
        );
    }

    const box =
        size === 'lg'
            ? 'size-16 rounded-xl text-lg'
            : size === 'sm'
              ? 'size-9 rounded-lg text-xs'
              : 'size-10 rounded-xl text-sm';

    if (logoUrl) {
        return (
            <img
                src={logoUrl}
                alt={name ? `${name} logo` : 'Company logo'}
                onError={() => setFailed(true)}
                className={cn(
                    'shrink-0 border border-slate-200 object-cover',
                    box,
                    className,
                )}
            />
        );
    }

    return (
        <div
            aria-hidden="true"
            className={cn(
                'flex shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 font-bold text-[#1e3a5f]',
                box,
                className,
            )}
        >
            {initials || (
                <Building2 className={size === 'lg' ? 'size-6' : 'size-5'} />
            )}
        </div>
    );
}
