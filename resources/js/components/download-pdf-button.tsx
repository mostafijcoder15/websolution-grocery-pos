import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Register download action shared by every list and document screen.
 *
 * The green tone mirrors the sidebar's active-state accent so the print
 * action reads as a positive, "ready to save" action next to the primary
 * blue buttons.
 */
export function DownloadPdfButton({
    href,
    title,
    className,
}: {
    href: string;
    title: string;
    className?: string;
}) {
    return (
        <Button
            asChild
            className={cn(
                'bg-[#059669] text-white shadow-xs hover:bg-[#047857]',
                className,
            )}
        >
            <a href={href} target="_blank" rel="noreferrer" title={title}>
                <Download className="size-4" /> Download PDF
            </a>
        </Button>
    );
}
