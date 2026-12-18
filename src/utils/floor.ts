import type { Sale, SaleItem } from '../types';
import { isLiveSale } from './saleStatus';
import { localDayKey } from './dates';
import { splitLegs } from './serviceSale';
import type { ReceiptContent } from './receipt';

export interface SellerTotal {
  name: string;
  count: number;
  cash: number;
  mobile: number;
  credit: number;
  total: number;
}

// What each waiter or cashier should be able to account for on one day.
export function totalsBySeller(sales: Sale[], dayKey: string): SellerTotal[] {
  const rows = new Map<string, SellerTotal>();
  for (const sale of sales) {
    if (!isLiveSale(sale) || localDayKey(sale.timestamp) !== dayKey) continue;
    const name = sale.staffName || 'Till';
    const row = rows.get(name) || { name, count: 0, cash: 0, mobile: 0, credit: 0, total: 0 };
    const total = Number(sale.total) || 0;
    row.count += 1;
    row.total += total;
    if (sale.paymentMethod === 'Cash') row.cash += total;
    else if (sale.paymentMethod === 'Credit / Book') row.credit += total;
    else if (sale.paymentMethod === 'Split') {
      for (const leg of splitLegs(sale)) {
        if (leg.method === 'Cash') row.cash += leg.amount; else row.mobile += leg.amount;
      }
    } else row.mobile += total;
    rows.set(name, row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total);
}

// The kitchen needs what to cook and for whom, never the prices.
export function kitchenSlip(billName: string, items: SaleItem[], staffName: string, time: string): ReceiptContent {
  return {
    shopName: 'KITCHEN',
    lines: [
      { left: billName, style: 'total' },
      { left: [staffName, time].filter(Boolean).join(' - '), style: 'center' },
      { left: '', style: 'divider' },
      ...items.map(i => ({ left: `${i.qty} x ${i.productName}${i.variantLabel ? ` (${i.variantLabel})` : ''}`, style: 'total' as const })),
    ],
  };
}
