import { describe, it, expect } from 'vitest';
import { statsFor } from './customers';
import type { Sale } from '../types';

const sale = (over: Partial<Sale>): Sale => ({
  id: over.id || 's1',
  orderNumber: over.id || 's1',
  timestamp: '2026-09-21T12:00:00.000',
  items: [],
  subtotal: 0,
  tax: 0,
  total: 0,
  paymentMethod: 'Credit / Book',
  customerName: 'Nakato Sarah',
  ...over,
} as Sale);

describe('statsFor outstanding', () => {
  it('sums total minus paidAmount on live credit sales', () => {
    const stats = statsFor('Nakato Sarah', [
      sale({ id: 'a', total: 10000, paidAmount: 4000 }),
      sale({ id: 'b', total: 5000, paidAmount: 5000 }),
    ]);
    expect(stats.outstanding).toBe(6000);
    expect(stats.visits).toBe(2);
  });

  it('prefers the server outstandingAmount when present', () => {
    const stats = statsFor('nakato sarah', [
      sale({ id: 'a', total: 10000, paidAmount: 0, outstandingAmount: 2500 }),
    ]);
    expect(stats.outstanding).toBe(2500);
  });

  it('ignores cash sales, other customers, and voided/refunded credit sales', () => {
    const stats = statsFor('Nakato Sarah', [
      sale({ id: 'a', total: 9000, paymentMethod: 'Cash' }),
      sale({ id: 'b', total: 9000, customerName: 'Mark' }),
      sale({ id: 'c', total: 9000, voided: true }),
      sale({ id: 'd', total: 9000, refunded: true }),
    ]);
    expect(stats.outstanding).toBe(0);
    expect(stats.visits).toBe(1);
  });
});
