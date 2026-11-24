import { money, qty } from '@/types/pos';
import type { SalesReturnDetail } from '@/types/sales';

export type ReturnReceiptWidth = '80mm' | '58mm';

function esc(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function addressLines(address: unknown): string[] {
    if (!address) return [];
    if (typeof address === 'string') {
        return address
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);
    }
    if (typeof address === 'object') {
        const o = address as Record<string, unknown>;
        const parts = [
            [o.address_line1 ?? o.line1 ?? o.line_1, o.address_line2 ?? o.line2]
                .filter(Boolean)
                .join(', '),
            [
                o.city ?? o.town,
                o.state ?? o.district,
                o.postal_code ?? o.postcode,
            ]
                .filter(Boolean)
                .join(', '),
            o.country,
        ];
        return parts.map((s) => String(s ?? '').trim()).filter(Boolean);
    }
    return [];
}

function logoUrl(logo: string | null | undefined): string | null {
    if (!logo) return null;
    if (/^https?:\/\//.test(logo)) return logo;
    return `/media/${logo.replace(/^\//, '')}`;
}

const METHOD_LABELS: Record<string, string> = {
    original: 'Original payment method',
    cash: 'Cash',
    card: 'Card',
    bank: 'Bank',
    mobile: 'Mobile (bKash / Nagad)',
    store_credit: 'Customer credit',
    gift_card: 'Gift card',
    none: 'No refund',
};

/**
 * Standalone thermal SALES RETURN slip (80mm / 58mm), same super-shop style
 * as the POS sale receipt. Rendered inside an isolated iframe and printed
 * from there, so no app chrome, header or footer ever reaches the paper.
 */
export function buildReturnReceiptHtml(
    salesReturn: SalesReturnDetail,
    width: ReturnReceiptWidth,
): string {
    const company = salesReturn.company ?? null;
    const branch = salesReturn.branch ?? null;
    const storeName = company?.legal_name || company?.name || 'Super Shop';
    const addr = [
        ...addressLines(branch?.address),
        ...addressLines(company?.address),
    ].filter((v, i, a) => v && a.indexOf(v) === i);
    const phones = [branch?.phone, company?.phone, company?.phone_2]
        .filter(Boolean)
        .join(' · ');
    const vatNo = company?.vat_number || branch?.tax_registration_number;
    const logo = logoUrl(company?.logo);

    const createdAt = salesReturn.created_at
        ? new Date(salesReturn.created_at)
        : null;
    const createdValid =
        createdAt !== null && !Number.isNaN(createdAt.getTime());
    const dateStr = String(salesReturn.return_date ?? '').slice(0, 10);
    const timeStr = createdValid
        ? createdAt.toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
          })
        : '';

    const items = salesReturn.items ?? [];
    const totalQty = items.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0),
        0,
    );
    const isDraft = salesReturn.status === 'draft';
    const isCancelled = salesReturn.status === 'cancelled';
    const restockingFee = Number(salesReturn.restocking_fee ?? 0);
    const discount = Number(salesReturn.discount ?? 0);
    const returned = Number(salesReturn.refunded_amount ?? 0);
    const dueReduction = Number(salesReturn.due_reduction ?? 0);

    const rows = items
        .map((item, idx) => {
            const sub = [
                item.product?.sku ?? item.product?.code ?? null,
                item.condition && item.condition !== 'resalable'
                    ? `[${item.condition}]`
                    : null,
            ]
                .filter(Boolean)
                .join(' · ');
            return `<tr>
                <td class="sl">${idx + 1}</td>
                <td class="desc">${esc(item.product?.name ?? `Item #${item.product_id}`)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</td>
                <td class="num">${qty(item.quantity as number | string)} × ${money(item.unit_price as number | string)}</td>
                <td class="num amt">${money(item.line_total as number | string)}</td>
            </tr>`;
        })
        .join('');

    const methodLabel =
        METHOD_LABELS[salesReturn.refund_method] ?? salesReturn.refund_method;
    const statusNote = isDraft
        ? '<div class="flag flag-draft">DRAFT — PENDING APPROVAL</div>'
        : isCancelled
          ? '<div class="flag flag-cancel">CANCELLED</div>'
          : '';

    return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(salesReturn.return_no)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', Courier, monospace; color: #111; background: #fff; }
  .sheet { width: ${width}; margin: 0 auto; padding: 2mm 1mm 6mm; font-size: 11px; line-height: 1.45; }
  .center { text-align: center; }
  .logo { max-width: 44mm; max-height: 16mm; margin-bottom: 1mm; }
  .store { font-family: Arial, Helvetica, sans-serif; font-size: 17px; font-weight: 900; letter-spacing: 0.5px; }
  .branch { font-family: Arial, Helvetica, sans-serif; font-size: 12px; font-weight: 700; }
  .meta { font-size: 10.5px; color: #222; }
  .invband { margin: 2mm 0; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 1.2mm 0; }
  .invband .t { font-family: Arial, Helvetica, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 2px; }
  .invband .n { font-size: 15px; font-weight: 900; letter-spacing: 1px; }
  .invband .ref { font-size: 10px; color: #333; margin-top: 0.6mm; }
  .grid { display: flex; justify-content: space-between; gap: 2mm; font-size: 10.5px; }
  .grid .col { flex: 1; min-width: 0; }
  .grid .r { text-align: right; }
  table.items { width: 100%; border-collapse: collapse; margin-top: 1.5mm; font-size: 10.5px; }
  table.items thead th { font-family: Arial, Helvetica, sans-serif; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.5px; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 1mm 0; text-align: left; }
  table.items thead th.num, table.items td.num { text-align: right; white-space: nowrap; }
  table.items td { padding: 1mm 0; vertical-align: top; }
  table.items td.sl { color: #444; padding-right: 1.5mm; }
  table.items td.desc .sub { display: block; font-size: 9px; color: #444; }
  table.items td.amt { font-weight: 700; }
  .totals { margin-top: 1mm; border-top: 1px dashed #000; padding-top: 1.5mm; font-size: 11px; }
  .row { display: flex; justify-content: space-between; gap: 2mm; padding: 0.4mm 0; }
  .grand { margin-top: 1mm; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 1.5mm 0; font-family: Arial, Helvetica, sans-serif; font-size: 15px; font-weight: 900; }
  .flag { margin: 1.5mm 0 0; padding: 1mm 0; font-family: Arial, Helvetica, sans-serif; font-size: 10px; font-weight: 800; letter-spacing: 1px; border-top: 1px solid #000; border-bottom: 1px solid #000; }
  .flag-draft { color: #b45309; }
  .flag-cancel { color: #b91c1c; }
  .foot { margin-top: 2mm; text-align: center; font-size: 10px; color: #222; }
  .foot .thanks { font-family: Arial, Helvetica, sans-serif; font-size: 12px; font-weight: 800; margin-bottom: 1mm; }
  .barcode-no { font-size: 13px; font-weight: 900; letter-spacing: 4px; margin-top: 1.5mm; }
  @media print { @page { size: auto; margin: 0; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style></head><body>
<div class="sheet">
  <div class="center">
    ${logo ? `<img class="logo" src="${esc(logo)}" alt="">` : ''}
    <div class="store">${esc(storeName)}</div>
    ${branch?.name ? `<div class="branch">${esc(branch.name)}</div>` : ''}
    ${addr.map((a) => `<div class="meta">${esc(a)}</div>`).join('')}
    ${phones ? `<div class="meta">Tel: ${esc(phones)}</div>` : ''}
    ${vatNo ? `<div class="meta">VAT Reg / BIN: ${esc(vatNo)}</div>` : ''}
  </div>
  <div class="invband center">
    <div class="t">SALES RETURN</div>
    <div class="n">${esc(salesReturn.return_no)}</div>
    <div class="ref">Against Invoice: ${esc(salesReturn.sale?.sale_no ?? `#${salesReturn.sale_id}`)}</div>
  </div>
  ${statusNote}
  <div class="grid" style="margin-top:1.5mm">
    <div class="col">Date: ${esc(dateStr)}${timeStr ? `<br>Time: ${esc(timeStr)}` : ''}<br>Cashier: ${esc(salesReturn.creator?.name ?? '—')}</div>
    <div class="col r">Counter: ${esc(branch?.name ?? '—')}<br>Customer: ${esc(salesReturn.customer?.name ?? 'Walk-in')}<br>${salesReturn.customer?.phone ? `Ph: ${esc(salesReturn.customer.phone)}` : '&nbsp;'}</div>
  </div>
  <table class="items">
    <thead><tr><th>#</th><th>Item</th><th class="num">Qty × Rate</th><th class="num">Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Items: ${items.length} (Qty: ${qty(totalQty)})</span><span>Subtotal: ${money(salesReturn.subtotal as number | string)}</span></div>
    ${discount > 0 ? `<div class="row"><span>Discount</span><span>−${money(discount)}</span></div>` : ''}
    ${Number(salesReturn.tax ?? 0) > 0 ? `<div class="row"><span>VAT</span><span>${money(salesReturn.tax as number | string)}</span></div>` : ''}
    ${restockingFee > 0 ? `<div class="row"><span>Restocking fee (${esc(salesReturn.restocking_fee_rate ?? 0)}%)</span><span>−${money(restockingFee)}</span></div>` : ''}
  </div>
  <div class="grand"><div class="row"><span>RETURN TOTAL</span><span>৳ ${money(salesReturn.total as number | string)}</span></div></div>
  <div class="totals">
    <div class="row"><span>Due reduced</span><span>${money(dueReduction)}</span></div>
    <div class="row"><span>Refunded (${esc(methodLabel)})</span><span>${money(returned)}</span></div>
  </div>
  <div class="foot">
    <div class="thanks">Thank you!</div>
    <div>Goods can be exchanged within 7 days with this return slip.</div>
    <div>VAT included where applicable · E&amp;OE</div>
    <div class="barcode-no">* ${esc(salesReturn.return_no)} *</div>
  </div>
</div>
</body></html>`;
}
