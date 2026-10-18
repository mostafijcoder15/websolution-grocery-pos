import type { ReactNode } from 'react';

/**
 * Full-screen POS terminal shell — no sidebar, no header chrome.
 *
 * Shwapno-style sales counter: the POS page owns the entire viewport
 * so cashiers get maximum space for products, cart and totals.
 */
export default function PosLayout({ children }: { children: ReactNode }) {
    return (
        <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900 antialiased">
            {children}
        </div>
    );
}
