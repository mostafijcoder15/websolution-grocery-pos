import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { PurchaseReturnDocument } from '@/components/purchase-return-document';
import { Button } from '@/components/ui/button';
import type { PurchaseReturn } from '@/types/purchase';

export default function PrintDetail({
    return: purchaseReturn,
}: {
    return: PurchaseReturn;
}) {
    const autoPrint = useRef(
        typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('print') === '1',
    );

    useEffect(() => {
        if (!autoPrint.current) {
            return;
        }

        autoPrint.current = false;
        const timer = window.setTimeout(() => window.print(), 250);

        return () => window.clearTimeout(timer);
    }, []);

    return (
        <main className="flex w-full flex-1 flex-col gap-4 p-4 sm:p-6 print:gap-0 print:p-0">
            <Head title={`Purchase Return ${purchaseReturn.return_no} PDF`} />
            <style>{`
                @page {
                    size: A4 portrait;
                    margin: 10mm;
                }
            `}</style>

            <div className="app-print-hidden flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/purchase-returns/${purchaseReturn.id}`}>
                        <ArrowLeft className="size-4" /> Back to Return
                    </Link>
                </Button>
                <Button
                    size="sm"
                    className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    onClick={() => window.print()}
                >
                    <Printer className="size-4" /> Print / Save PDF
                </Button>
            </div>

            <p className="w-full text-center text-xs text-slate-400 print:hidden">
                Choose “Save as PDF” as the destination in the print dialog to
                download this return as a PDF file.
            </p>

            <PurchaseReturnDocument purchaseReturn={purchaseReturn} />
        </main>
    );
}
