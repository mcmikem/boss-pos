import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allowBatchToday, batchAllowedToday } from './batchAsk';
import { findMissingProduction } from './cashflow';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});

describe('sell beyond batch', () => {
  it('remembers an allowed item for that day only', () => {
    allowBatchToday('2026-12-29', ['chapati']);
    expect(batchAllowedToday('2026-12-29').has('chapati')).toBe(true);
    expect(batchAllowedToday('2026-12-30').has('chapati')).toBe(false);
  });

  it('does not ask once today\u2019s batch is logged', () => {
    const products = [{ id: 'chapati', name: 'Chapati', category: 'Eatery', stockQty: 10 }] as never;
    const batch = [{ id: 'b', date: '2026-12-29', item: 'Chapati', productId: 'chapati', qty: 10 }] as never;
    expect(findMissingProduction([{ productId: 'chapati', productName: 'Chapati', qty: 3 }], products, batch, [], '2026-12-29')).toEqual([]);
  });
});
