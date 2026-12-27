import { describe, expect, it } from 'vitest';
import { withGeneralSpend } from './cashflow';

const rooms = [{ name: 'Drinks', room: 1000 }, { name: 'Eatery', room: 7500 }];

describe('withGeneralSpend', () => {
  it('takes general spending from the department with the most cash', () => {
    expect(withGeneralSpend({ 'Stock Purchase': 5000 }, rooms)).toEqual({ Eatery: 5000 });
  });
  it('keeps every shilling, even more than the drawers hold', () => {
    const out = withGeneralSpend({ Rent: 10000, Drinks: 400 }, rooms);
    expect(out.Drinks + out.Eatery).toBe(10400);
  });
});
