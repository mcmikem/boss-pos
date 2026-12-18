import { describe, expect, it } from 'vitest';
import { kitchenSlip, totalsBySeller } from './floor';
import { receiptText } from './receipt';
import type { Sale } from '../types';

const sale = (over: Partial<Sale>): Sale => ({
  id: 's', orderNumber: '#1', timestamp: '2026-12-18T09:00:00.000Z', items: [], subtotal: 0, tax: 0,
  total: 1000, paymentMethod: 'Cash', refunded: false, staffName: 'Amina', ...over,
} as Sale);

describe('totals per seller', () => {
  it('separates cash, phone money and credit, and skips refunds', () => {
    const [amina] = totalsBySeller([
      sale({}),
      sale({ paymentMethod: 'MTN MoMo' }),
      sale({ paymentMethod: 'Credit / Book' }),
      sale({ paymentMethod: 'Split', splitTenders: [{ method: 'Cash', amount: 400 }, { method: 'Airtel Money', amount: 600 }] }),
      sale({ refunded: true }),
    ], '2026-12-18');
    expect(amina).toMatchObject({ count: 4, cash: 1400, mobile: 1600, credit: 1000, total: 4000 });
  });
});

describe('kitchen slip', () => {
  it('lists what to cook without prices', () => {
    const text = receiptText(kitchenSlip('Table 4', [{ productId: 'c', productName: 'Chapati', qty: 3, unitPrice: 1000, unitCost: 0, lineTotal: 3000 }], 'Amina', '12:30'));
    expect(text).toContain('Table 4');
    expect(text).toContain('3 x Chapati');
    expect(text).not.toContain('1000');
  });
});
