import { describe, expect, it } from 'vitest';
import { debtsByPerson, payOldestFirst, type OpenDebt } from './debts';

const debt = (id: string, customerName: string, due: number, since: string): OpenDebt => ({ kind: 'book', id, customerName, what: 'x', due, since });

describe('debts', () => {
  const list = [debt('b', 'Yawe', 2000, '2026-10-02'), debt('a', 'yawe ', 500, '2026-09-01'), debt('c', 'Sandra', 1000, '2026-11-01')];
  it('groups a person once, longest-owing first', () => {
    const people = debtsByPerson(list, Date.parse('2026-12-01'));
    expect(people.map(p => [p.total, p.days])).toEqual([[2500, 91], [1000, 30]]);
  });
  it('clears the oldest debt first', () => {
    const [yawe] = debtsByPerson(list);
    expect(payOldestFirst(yawe.debts, 900).map(p => [p.debt.id, p.amount])).toEqual([['a', 500], ['b', 400]]);
  });
});
