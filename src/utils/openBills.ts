import type { SaleItem } from '../types';

export interface OpenBill {
  id: string;
  name: string;
  customerName: string;
  staffName: string;
  items: SaleItem[];
  createdAt: string;
  updatedAt: string;
}

export const billTotal = (items: SaleItem[]) => items.reduce((sum, i) => sum + (i.lineTotal || 0), 0);

// A table orders in rounds, so the same soda arrives as several lines. Lines
// that match in every way that changes the price are added together.
export function mergeBillLines(items: SaleItem[]): SaleItem[] {
  const merged = new Map<string, SaleItem>();
  for (const item of items) {
    const key = JSON.stringify([item.productId || item.productName, item.variantId || '', item.saleUnit || '', item.unitPrice]);
    const have = merged.get(key);
    if (!have) { merged.set(key, { ...item }); continue; }
    have.qty += item.qty;
    have.lineTotal += item.lineTotal;
    if (item.lineDiscount) have.lineDiscount = (have.lineDiscount || 0) + item.lineDiscount;
  }
  return [...merged.values()];
}

// One person at the table pays for their own items. `take[i]` is how many of
// line i are paid now; the rest stays on the bill. Money is divided so the two
// halves always add back up to the original line.
export function splitBillLines(items: SaleItem[], take: number[]): { payNow: SaleItem[]; rest: SaleItem[] } {
  const payNow: SaleItem[] = [];
  const rest: SaleItem[] = [];
  items.forEach((item, index) => {
    const qty = Math.min(item.qty, Math.max(0, take[index] || 0));
    const part = (value: number) => Math.round((value * qty) / item.qty);
    const piece = (q: number, lineTotal: number, discount: number): SaleItem => {
      const line = { ...item, qty: q, lineTotal };
      if (discount > 0) line.lineDiscount = discount; else delete line.lineDiscount;
      return line;
    };
    const discount = item.lineDiscount || 0;
    if (qty > 0) payNow.push(piece(qty, part(item.lineTotal), part(discount)));
    if (qty < item.qty) rest.push(piece(item.qty - qty, item.lineTotal - part(item.lineTotal), discount - part(discount)));
  });
  return { payNow, rest };
}
