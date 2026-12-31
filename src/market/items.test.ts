import { describe, it, expect } from 'vitest';
import { areasIn, categoryOf, EVERYTHING, look, mixed, posted, shopsIn, askLink, type BuyItem } from './items';

const item = (over: Partial<BuyItem>): BuyItem => ({
  kind: 'person', id: '1', name: 'Used fridge', price: 350000, from: false, photo: '', photos: [], place: 'Ntinda', seller: 'Sam', phone: '',
  call: true, details: '', shop: '', category: 'electronics', condition: '', negotiable: false, posted: '', ...over,
});
const pen = item({ id: 'mama:2', kind: 'shop', name: 'Blue Pen', price: 500, place: 'Kikoni', seller: 'Mama Joy', shop: '/s/mama', category: '', group: 'Stationery' });
const items = [item({}), pen];
const ids = (list: BuyItem[]) => list.map((i) => i.id);

describe('BOSS Buy items', () => {
  it('matches every word across item, place and seller', () => {
    expect(ids(look(items, { ...EVERYTHING, q: 'fridge ntinda' }))).toEqual(['1']);
    expect(look(items, { ...EVERYTHING, q: 'fridge kikoni' })).toEqual([]);
  });
  it('filters by seller and category, and sorts by price', () => {
    expect(ids(look(items, { ...EVERYTHING, kind: 'shop' }))).toEqual(['mama:2']);
    expect(ids(look(items, { ...EVERYTHING, cat: 'school' }))).toEqual(['mama:2']);
    expect(ids(look(items, { ...EVERYTHING, sort: 'cheap' }))).toEqual(['mama:2', '1']);
  });
  it('filters by area and price together', () => {
    const more = [...items, item({ id: '2', place: 'ntinda , Kampala', price: 90000 }), item({ id: '3', place: '' })];
    expect(areasIn(more)).toEqual([{ id: 'ntinda', name: 'Ntinda', n: 2 }, { id: 'kikoni', name: 'Kikoni', n: 1 }]);
    expect(ids(look(more, { ...EVERYTHING, area: 'ntinda' }))).toEqual(['1', '2']);
    expect(ids(look(more, { ...EVERYTHING, area: 'ntinda', max: 100000 }))).toEqual(['2']);
    expect(ids(look(more, { ...EVERYTHING, min: 350000 }))).toEqual(['1', '3']);
  });
  it('keeps work priced on asking out of price filters and last by price', () => {
    const ask = item({ id: 'ask', name: 'Tailoring', price: 0, category: 'services' });
    expect(ids(look([ask, ...items], { ...EVERYTHING, sort: 'cheap' }))).toEqual(['mama:2', '1', 'ask']);
    expect(ids(look([ask, ...items], { ...EVERYTHING, max: 1000 }))).toEqual(['mama:2']);
    expect(decodeURIComponent(askLink('256700000000', ask, 'en', 'https://x.test'))).toContain('How much is it?');
  });
  it('reads a shop category from its words', () => {
    expect(categoryOf(pen)).toBe('school');
    expect(categoryOf({ category: '', name: 'Zzz' })).toBe('other');
    expect(categoryOf({ category: '', name: 'Carpet' })).toBe('other');
  });
  it('mixes shops in and loses nothing', () => {
    expect(ids(mixed([{ ...pen, id: 'plain' }, { ...pen, photo: 'x' }, item({ id: 'a' }), item({ id: 'b' }), item({ id: 'c' })]))).toEqual(['a', 'b', 'mama:2', 'c', 'plain']);
    expect(shopsIn(items)).toHaveLength(1);
  });
  it('counts days in Kampala', () => {
    const now = Date.parse('2026-12-31T22:00:00Z'); // 1am on 1 January there
    expect(posted('2026-12-31T21:30:00Z', 'en', now)).toBe('Today');
    expect(posted('2026-12-31T20:00:00Z', 'en', now)).toBe('Yesterday');
  });
  it('puts the item link in the WhatsApp message', () => {
    expect(decodeURIComponent(askLink('256700000000', pen, 'en', 'https://x.test'))).toContain('https://x.test/buy/item/mama%3A2');
  });
});
