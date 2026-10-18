import Create from '@/pages/quotations/create';
import type { BreadcrumbItem } from '@/types/navigation';

type EditQuotation = {
    id: number;
    quote_no: string;
    branch_id: number | null;
    warehouse_id?: number | null;
    customer_id: number | null;
    quote_date: string;
    valid_until?: string | null;
    reference?: string | null;
    note?: string | null;
    terms?: string | null;
    other_charges?: string | number | null;
    items: {
        product_id: number;
        product_name?: string | null;
        unit_id?: number | null;
        quantity: string | number;
        unit_price: string | number;
        discount?: string | number | null;
        discount_type?: string | null;
        tax_rate?: string | number | null;
    }[];
};

export default function Edit({
    quotation,
    branches,
    warehouses,
    customers,
}: {
    quotation: EditQuotation;
    branches: { id: number; name: string }[];
    warehouses: { id: number; name: string; branch_id: number }[];
    customers: { id: number; name: string; phone?: string | null }[];
}) {
    return (
        <Create
            branches={branches}
            warehouses={warehouses}
            customers={customers}
            initial={{
                branch_id: quotation.branch_id,
                warehouse_id: quotation.warehouse_id,
                customer_id: quotation.customer_id,
                quote_date: quotation.quote_date,
                valid_until: quotation.valid_until,
                reference: quotation.reference,
                note: quotation.note,
                terms: quotation.terms,
                other_charges: quotation.other_charges,
                items: quotation.items,
            }}
            submitUrl={`/quotations/${quotation.id}`}
            submitLabel="Save Changes"
            title={`Edit ${quotation.quote_no}`}
            backHref={`/quotations/${quotation.id}`}
            backLabel="Back to Quotation"
            method="patch"
        />
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Sales', href: '/sales' },
        { title: 'Quotations', href: '/quotations' },
        { title: 'Edit Quotation', href: '#' },
    ] satisfies BreadcrumbItem[],
};
