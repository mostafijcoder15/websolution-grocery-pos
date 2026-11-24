import { Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    buildReturnReceiptHtml,
    type ReturnReceiptWidth,
} from '@/components/sales-returns/return-receipt-doc';
import { Button } from '@/components/ui/button';
import type { BreadcrumbItem } from '@/types/navigation';
import type { SalesReturnDetail } from '@/types/sales';

export default function Receipt({
    return: salesReturn,
}: {
    return: SalesReturnDetail;
}) {
    const [width, setWidth] = useState<ReturnReceiptWidth>(() =>
        typeof window !== 'undefined' &&
        window.localStorage.getItem('pos-receipt-width') === '58mm'
            ? '58mm'
            : '80mm',
    );
    const frameRef = useRef<HTMLIFrameElement>(null);
    const autoPrint = useRef(
        typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('print') === '1',
    );

    const html = useMemo(
        () => buildReturnReceiptHtml(salesReturn, width),
        [salesReturn, width],
    );

    useEffect(() => {
        window.localStorage.setItem('pos-receipt-width', width);
    }, [width]);

    const printSlip = (): void => {
        const frame = frameRef.current;

        if (!frame?.contentWindow) {
            toast.error('Receipt preview is still loading.');
            return;
        }

        frame.contentWindow.focus();
        frame.contentWindow.print();
    };

    const handleFrameLoad = (): void => {
        if (!autoPrint.current) {
            return;
        }

        autoPrint.current = false;
        window.setTimeout(() => {
            frameRef.current?.contentWindow?.focus();
            frameRef.current?.contentWindow?.print();
        }, 150);
    };

    return (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center gap-4 p-4 sm:p-6">
            <div className="flex w-full flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href={`/sales-returns/${salesReturn.id}`}>
                        <ArrowLeft className="size-4" />
                        Back
                    </Link>
                </Button>
                <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
                <span className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                    {(['80mm', '58mm'] as const).map((option) => (
                        <button
                            key={option}
                            type="button"
                            onClick={() => setWidth(option)}
                            className={`h-8 rounded-md px-3 text-xs font-bold transition-colors ${
                                width === option
                                    ? 'bg-[#1e3a5f] text-white shadow-sm'
                                    : 'text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {option}
                        </button>
                    ))}
                </span>
                <span className="grow" />
                <Button size="sm" className="h-9" onClick={printSlip}>
                    <Printer className="size-4" />
                    Print Slip ({width})
                </Button>
            </div>

            <p className="w-full text-center text-xs text-slate-400">
                Choose “Save as PDF” as the destination in the print dialog to
                get a PDF file.
            </p>

            <iframe
                key={width}
                ref={frameRef}
                title={`Return slip ${salesReturn.return_no}`}
                srcDoc={html}
                onLoad={handleFrameLoad}
                style={{
                    width: width === '80mm' ? '80mm' : '58mm',
                    height: '76vh',
                }}
                className="rounded-lg border border-slate-200 bg-white shadow-sm"
            />
        </main>
    );
}

Receipt.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Sales Returns', href: '/sales-returns' },
        { title: 'Return Receipt', href: '#' },
    ] satisfies BreadcrumbItem[],
};
