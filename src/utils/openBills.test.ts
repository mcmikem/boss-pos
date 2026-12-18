import { describe, expect, it } from 'vitest';
import { billTotal, mergeBillLines, splitBillLines } from './openBills';
import type { SaleItem } from '../types';

const soda = (over: Partial<SaleItem> = {}): SaleItem => ({
  productId: 'soda', productName: 'Soda', qty: 1, unitPrice: 2000, unitCost: 1200, lineTotal: 2000, ...over,
});

describe('table bills', () => {
  it('adds rounds of the same item together', () => {
    const merged = mergeBillLines([soda(), soda({ qty: 2, lineTotal: 4000 })]);
    expect(merged).toHaveLength(1);
    expect(merged[0].qty).toBe(3);
    expect(billTotal(merged)).toBe(6000);
  });
  it('keeps lines apart when the price differs', () => {
    expect(mergeBillLines([soda(), soda({ unitPrice: 2500, lineTotal: 2500 })])).toHaveLength(2);
  });
  it('does not change the lines it was given', () => {
    const first = soda();
    mergeBillLines([first, soda()]);
    expect(first.qty).toBe(1);
  });
});

describe('paying part of a bill', () => {
  it('splits a line so both halves add up', () => {
    const { payNow, rest } = splitBillLines([soda({ qty: 3, lineTotal: 5000 })], [1]);
    expect(payNow[0].qty).toBe(1);
    expect(rest[0].qty).toBe(2);
    expect(billTotal(payNow) + billTotal(rest)).toBe(5000);
  });
  it('leaves untouched lines on the bill', () => {
    const { payNow, rest } = splitBillLines([soda(), soda({ productId: 'chips' })], [1, 0]);
    expect(payNow).toHaveLength(1);
    expect(rest.map(l => l.productId)).toEqual(['chips']);
  });
});
