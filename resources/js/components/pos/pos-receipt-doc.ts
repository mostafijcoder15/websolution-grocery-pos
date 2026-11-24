import { money } from '@/types/pos';
import type { PosSaleResult } from '@/types/pos';

export type ReceiptWidth = '80mm' | '58mm';

function esc(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function addressLines(address: unknown): string[] {
    if (!address) return [];
    if (typeof address === 'string')
        return address
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);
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

function methodTotals(
    sale: PosSaleResult,
): { label: string; amount: string }[] {
    if (sale.payments && sale.payments.length > 0) {
        return sale.payments.map((p) => ({ label: p.label, amount: p.amount }));
    }
    return [{ label: 'Cash', amount: sale.paid }];
}

/**
 * Standalone thermal receipt document (80mm / 58mm), super-shop style.
 * Rendered in an iframe for pixel-exact preview and printed from an
 * isolated popup window so no app chrome ever leaks onto the paper.
 */
export function buildReceiptHtml(
    sale: PosSaleResult,
    width: ReceiptWidth,
): string {
    const company = sale.company;
    const branch = sale.branch;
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
    const dt = new Date(sale.created_at);
    const dateStr = Number.isNaN(dt.getTime())
        ? String(sale.sale_date ?? '')
        : dt.toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
          });
    const timeStr = Number.isNaN(dt.getTime())
        ? ''
        : dt.toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
          });
    const payLines = methodTotals(sale);
    const itemCount = sale.items.reduce(
        (s, i) => s + (Number(i.quantity) || 0),
        0,
    );

    const rows = sale.items
        .map((it, idx) => {
            const sub = [
                it.variant?.name,
                it.unit ? `per ${it.unit.short_code}` : null,
            ]
                .filter(Boolean)
                .join(' · ');
            const disc = Number(it.discount) || 0;
            return `<tr>
                <td class="sl">${idx + 1}</td>
                <td class="desc">${esc(it.product?.name ?? 'Item')}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</td>
                <td class="num">${Number(it.quantity)} × ${money(it.unit_price)}</td>
                <td class="num">${disc > 0 ? money(it.discount) : '—'}</td>
                <td class="num amt">${money(it.line_total)}</td>
            </tr>`;
        })
        .join('');

    const payRows = payLines
        .map(
            (p) =>
                `<div class="row"><span>Paid (${esc(p.label)})</span><span>${money(p.amount)}</span></div>`,
        )
        .join('');

    return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(sale.sale_no)}</title>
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
  .row { display: flex; justify-content: space-between; padding: 0.4mm 0; }
  .grand { margin-top: 1mm; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 1.5mm 0; font-family: Arial, Helvetica, sans-serif; font-size: 15px; font-weight: 900; }
  .due { color: #b91c1c; font-weight: 700; }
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
    <div class="t">SALES INVOICE</div>
    <div class="n">${esc(sale.sale_no)}</div>
  </div>
  <div class="grid">
    <div class="col">Date: ${esc(dateStr)}<br>Time: ${esc(timeStr)}<br>Cashier: ${esc(sale.cashier?.name ?? '—')}</div>
    <div class="col r">Counter: ${esc(sale.warehouse?.name ?? branch?.name ?? '—')}<br>Customer: ${esc(sale.customer?.name ?? 'Walk-in')}<br>${sale.customer?.phone ? `Ph: ${esc(sale.customer.phone)}` : '&nbsp;'}</div>
  </div>
  <table class="items">
    <thead><tr><th>#</th><th>Item</th><th class="num">Qty×Rate</th><th class="num">Disc</th><th class="num">Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Items: ${sale.items.length} (Qty: ${itemCount})</span><span>Subtotal: ${money(sale.subtotal)}</span></div>
    <div class="row"><span>Discount</span><span>−${money(sale.total_discount)}</span></div>
    <div class="row"><span>VAT</span><span>${money(sale.total_tax)}</span></div>
  </div>
  <div class="grand"><div class="row"><span>GRAND TOTAL</span><span>৳ ${money(sale.total)}</span></div></div>
  <div class="totals">
    ${payRows}
    ${Number(sale.change) > 0 ? `<div class="row"><span>Change</span><span><strong>৳ ${money(sale.change)}</strong></span></div>` : ''}
    ${Number(sale.due) > 0 ? `<div class="row due"><span>Due</span><span>৳ ${money(sale.due)}</span></div>` : ''}
  </div>
  <div class="foot">
    <div class="thanks">Thank you for shopping with us!</div>
    <div>Goods can be exchanged within 7 days with this receipt.</div>
    <div>VAT included where applicable · E&amp;OE</div>
    <div class="barcode-no">* ${esc(sale.sale_no)} *</div>
  </div>
</div>
</body></html>`;
}

/** Print the receipt in an isolated popup window (no app chrome on paper). */
export function printReceipt(
    sale: PosSaleResult,
    width: ReceiptWidth,
): boolean {
    const html = buildReceiptHtml(sale, width);
    const popup = window.open('', '_blank', 'width=360,height=640');
    if (!popup) return false;
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    window.setTimeout(() => {
        popup.print();
    }, 250);
    return true;
}
