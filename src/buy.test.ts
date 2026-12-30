import { describe, it, expect } from 'vitest';
import { searchItems, type BuyItem } from './buy';

const item = (over: Partial<BuyItem>): BuyItem => ({ kind: 'person', id: '1', name: 'Used fridge', price: 1, from: false, photo: '', place: 'Ntinda', seller: 'Sam', phone: '', call: true, details: '', shop: '', ...over });
const items = [item({}), item({ id: '2', kind: 'shop', name: 'Blue Pen', place: 'Kikoni', seller: 'Mama Joy' })];

describe('BOSS Buy search', () => {
  it('matches every word across item, place and seller', () => {
    expect(searchItems(items, 'fridge ntinda', 'all').map((i) => i.id)).toEqual(['1']);
    expect(searchItems(items, 'fridge kikoni', 'all')).toEqual([]);
  });
  it('filters by who is selling', () => {
    expect(searchItems(items, '', 'shop').map((i) => i.id)).toEqual(['2']);
    expect(searchItems(items, '', 'all')).toHaveLength(2);
  });
});
