import { describe, expect, it } from 'vitest';
import { creditSalesTotal, openCreditSales } from './creditSales';
import { buildReceiptLines, receiptText, receiptThermalText } from './receipt';
import { formatDate } from './dates';
import type { Sale } from '../types';

const credit = (over: Partial<Sale> = {}): Sale => ({
  id: 's1', orderNumber: 'Order #1', timestamp: '2026-12-18T08:00:00.000Z',
  items: [{ productId: 'p', productName: 'Sugar 1kg', qty: 1, unitPrice: 4500, unitCost: 3800, lineTotal: 4500 }],
  subtotal: 4500, tax: 0, total: 4500, paymentMethod: 'Credit / Book', refunded: false,
  customerName: 'Nakato', creditDue: '2026-12-25', ...over,
} as Sale);

describe('till credit sales', () => {
  it('counts what is still unpaid and ignores refunds and cash', () => {
    const sales = [credit(), credit({ id: 's2', refunded: true }), credit({ id: 's3', paymentMethod: 'Cash' })];
    const paid = [{ id: 'c', saleId: 's1', amount: 1500, createdAt: '2026-12-19' }] as never;
    expect(openCreditSales(sales, paid).map(c => c.sale.id)).toEqual(['s1']);
    expect(creditSalesTotal(sales, paid)).toBe(3000);
  });
});

describe('receipt', () => {
  const settings = { shopTin: 1000000000 as unknown as string, shopPhone: '0700000001', momoMtnCode: '123456' };
  it('says a credit sale is not paid and how to pay, even with a numeric TIN', () => {
    const text = receiptText(buildReceiptLines(credit(), 'My Shop', String, settings));
    expect(text).toContain('NOT YET PAID');
    expect(text).toContain('TIN: 1000000000');
    expect(text).toContain('MTN MoMo Pay: 123456');
  });
  it('fits a 58mm printer', () => {
    const lines = receiptThermalText(buildReceiptLines(credit(), 'My Shop', (n: number) => `USh ${n.toLocaleString('en-UG')}`, settings)).split('\n');
    expect(Math.max(...lines.map(l => l.length))).toBeLessThanOrEqual(32);
  });
});

describe('formatDate', () => {
  it('writes day first', () => {
    expect(formatDate('2026-12-25')).toBe('25/12/2026');
  });
});
