import type { Sale, StoreSettings } from '../types';
import { formatDateTime, formatDate } from './dates';
import { paymentLabel } from './serviceSale';
import { unitLabel } from './units';

// ONE receipt. The screen, the printer, WhatsApp, the Bluetooth printer and the
// saved picture all render these lines, so no copy can say something different.

export type ReceiptLineStyle = 'shop' | 'item' | 'muted' | 'total' | 'center' | 'divider' | 'fiscal' | 'warning';

export interface ReceiptLine {
  left: string;
  right?: string;
  style: ReceiptLineStyle;
}

export interface ReceiptContent {
  shopName: string;
  lines: ReceiptLine[];
  footer?: string;
}

export type ReceiptSettings = Partial<Pick<StoreSettings,
  'shopPhone' | 'shopLocation' | 'shopTin' | 'receiptFooter' | 'efris' | 'momoMtnCode' | 'momoAirtelCode'>>;

/** A rehearsal invoice must never look like a real one to a customer or to URA. */
export function isTestFiscal(sale: Pick<Sale, 'efrisFdn'>): boolean {
  return /SANDBOX/i.test(sale.efrisFdn || '');
}

/** Cash handed over and the change given, when the till recorded it. */
export function cashGiven(sale: Pick<Sale, 'paymentMethod' | 'tenderedAmount' | 'total'>): { given: number; change: number } | null {
  if (sale.paymentMethod !== 'Cash') return null;
  const given = Number(sale.tenderedAmount) || 0;
  if (given <= 0 || given < sale.total) return null;
  return { given, change: given - sale.total };
}

export function buildReceiptLines(
  sale: Sale,
  shopName: string,
  formatCurrency: (val: number) => string,
  settings: ReceiptSettings = {},
): ReceiptContent {
  const lines: ReceiptLine[] = [];
  const add = (left: string, style: ReceiptLineStyle, right?: string) => lines.push(right === undefined ? { left, style } : { left, right, style });

  const tin = String(settings.shopTin || settings.efris?.tin || '').trim();
  const location = String(settings.shopLocation || '').trim();
  const phone = String(settings.shopPhone || '').trim();
  if (location) add(location, 'center');
  if (phone) add(`Tel: ${phone}`, 'center');
  if (tin) add(`TIN: ${tin}`, 'center');
  add(sale.orderNumber, 'muted');
  add(formatDateTime(sale.timestamp), 'muted');
  add('', 'divider');

  for (const i of sale.items) {
    const qtyLabel = i.saleUnit ? unitLabel(i.qty, i.saleUnit) : `x${i.qty}`;
    const name = i.variantLabel ? `${i.productName} (${i.variantLabel})` : i.productName;
    add(`${name} ${qtyLabel}`, 'item', formatCurrency(i.lineTotal));
    if ((i.lineDiscount || 0) > 0) add('  discount', 'muted', `-${formatCurrency(i.lineDiscount || 0)}`);
  }
  if (sale.discount && sale.discount > 0) add('Discount', 'muted', `-${formatCurrency(sale.discount)}`);

  add('', 'divider');
  add('TOTAL', 'total', formatCurrency(sale.total));

  const credit = sale.paymentMethod === 'Credit / Book';
  const payBits = [paymentLabel(sale)];
  if (sale.customerName) payBits.push(sale.customerName);
  // "Paid: Credit" told a customer they had paid when they had not.
  add(`${credit ? 'NOT YET PAID' : 'Paid'}: ${payBits.join(' • ')}`, 'muted');
  const cash = cashGiven(sale);
  if (cash) {
    add('Cash given', 'muted', formatCurrency(cash.given));
    add('Change', 'muted', formatCurrency(cash.change));
  }
  if (sale.paymentReference) add(`Transaction ID: ${sale.paymentReference}`, 'muted');
  if (credit && sale.creditDue) add(`Pay by: ${formatDate(sale.creditDue)}`, 'muted');
  if (credit && settings.momoMtnCode) add(`MTN MoMo Pay: ${settings.momoMtnCode}`, 'muted');
  if (credit && settings.momoAirtelCode) add(`Airtel Money Pay: ${settings.momoAirtelCode}`, 'muted');
  if (sale.staffName) add(`Served by ${sale.staffName}`, 'muted');
  add('Thank you for your business!', 'center');

  if (sale.efrisStatus === 'issued' && sale.efrisFdn) {
    add('', 'divider');
    if (isTestFiscal(sale)) {
      add('PRACTICE ONLY', 'warning');
      add('Not a URA fiscal receipt', 'warning');
    } else {
      add('URA E-FISCAL RECEIPT', 'fiscal');
    }
    add(`FDN: ${sale.efrisFdn}`, 'fiscal');
    if (sale.efrisInvoiceNo) add(`INV: ${sale.efrisInvoiceNo}`, 'fiscal');
    if (sale.efrisVerify) add(`VERIFY: ${sale.efrisVerify}`, 'fiscal');
  }
  return { shopName: shopName || 'My Shop', lines, footer: settings.receiptFooter || undefined };
}

/** Plain text for WhatsApp and copy. */
export function receiptText(content: ReceiptContent): string {
  return [
    content.shopName,
    ...content.lines.map(l => (l.style === 'divider' ? '' : l.right ? `${l.left.trim()}: ${l.right}` : l.left)),
    ...(content.footer ? [content.footer] : []),
  ].join('\n');
}

/** Fixed-width text for small thermal printers: 32 characters is a 58mm roll,
 *  and 80mm rolls print it fine. Printers do not know "•" or "−". */
export function receiptThermalText(content: ReceiptContent, width = 32): string {
  const ascii = (s: string) => s.replace(/[•·]/g, '-').replace(/[−–—]/g, '-').replace(/[^\x20-\x7E]/g, '');
  const wrap = (s: string): string[] => {
    const out: string[] = [];
    let line = '';
    for (const word of s.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (next.length <= width) { line = next; continue; }
      if (line) out.push(line);
      let rest = word;
      while (rest.length > width) { out.push(rest.slice(0, width)); rest = rest.slice(width); }
      line = rest;
    }
    out.push(line);
    return out;
  };
  const center = (s: string) => wrap(s).map(l => ' '.repeat(Math.max(0, Math.floor((width - l.length) / 2))) + l);
  const rows: string[] = center(ascii(content.shopName).toUpperCase());
  for (const l of content.lines) {
    const left = ascii(l.left);
    if (l.style === 'divider') { rows.push('-'.repeat(width)); continue; }
    if (l.style === 'center' || l.style === 'fiscal' || l.style === 'warning') { rows.push(...center(left)); continue; }
    if (!l.right) { rows.push(...wrap(left)); continue; }
    const right = ascii(l.right);
    const room = width - right.length - 1;
    if (left.length <= room) rows.push(left + ' '.repeat(width - left.length - right.length) + right);
    else rows.push(...wrap(left), ' '.repeat(Math.max(0, width - right.length)) + right);
  }
  if (content.footer) rows.push(...center(ascii(content.footer)));
  return rows.join('\n');
}

/** Printable page, sized for an 80mm roll. */
export function receiptHtml(content: ReceiptContent, logoUrl = ''): string {
  const body = content.lines.map(l => {
    const left = escapeHtml(l.left);
    if (l.style === 'divider') return '<div class="divider"></div>';
    if (l.right) return `<div class="row ${l.style}"><span>${left}</span><span class="amount">${escapeHtml(l.right)}</span></div>`;
    return `<div class="${l.style}${l.style === 'item' ? '' : ' mid'}">${left}</div>`;
  }).join('\n');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Receipt</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; color: #111; margin: 0; padding: 24px; width: 80mm; font-size: 12px; line-height: 1.45; }
  @media print { body { padding: 0 2mm; } @page { size: 80mm auto; margin: 0; } }
  h1 { font-size: 17px; margin: 0 0 2px; text-transform: uppercase; text-align: center; }
  .logo { display: block; margin: 0 auto 4px; max-width: 190px; max-height: 90px; }
  .mid { text-align: center; }
  .muted { color: #333; }
  .row { display: flex; justify-content: space-between; gap: 8px; }
  .row span:first-child { overflow-wrap: anywhere; }
  .amount { white-space: nowrap; }
  .divider { border-top: 1px dashed #888; margin: 8px 0; }
  .total { font-size: 16px; font-weight: bold; }
  .fiscal, .warning, .footer { font-weight: bold; }
  .warning { font-size: 14px; }
</style>
</head>
<body>
${logoUrl ? `<img class="logo" src="${escapeHtml(logoUrl)}" alt="" />` : ''}
<h1>${escapeHtml(content.shopName)}</h1>
${body}
${content.footer ? `<div class="mid footer">${escapeHtml(content.footer)}</div>` : ''}
<script>window.onload = function () { setTimeout(function () { window.print(); }, 150); };<\/script>
</body>
</html>`;
}

// Opens a printable receipt in a new window (works on desktop + Chrome Android,
// which offers print-to-PDF / thermal printer output). Old WebViews can refuse
// the window; false tells the caller to offer Copy or WhatsApp instead.
export function printReceiptContent(content: ReceiptContent, logoUrl = ''): boolean {
  const win = window.open('', '_blank', 'width=380,height=600');
  if (!win) return false;
  try {
    win.document.write(receiptHtml(content, logoUrl));
    win.document.close();
    win.focus();
    return true;
  } catch {
    return false;
  }
}

export function printReceipt(sale: Sale, settings: StoreSettings, formatCurrency: (val: number) => string): boolean {
  return printReceiptContent(
    buildReceiptLines(sale, settings.shopName, formatCurrency, settings),
    (settings.receiptLogoUrl || '').trim(),
  );
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
