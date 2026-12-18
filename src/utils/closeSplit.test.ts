import { describe, expect, it } from 'vitest';
import { allocateMoves, splitClose } from './closeSplit';

const lines = [{ name: 'Eatery', drawer: 5000 }, { name: 'Drinks', drawer: 3000 }];
const total = (rows: { counted: number; keep: number; send: number }[], key: 'counted' | 'keep' | 'send') => rows.reduce((a, r) => a + r[key], 0);

describe('splitClose', () => {
  it('adds up to what was counted and kept', () => {
    const parts = splitClose(lines, 8000, 6000);
    expect(total(parts, 'counted')).toBe(8000);
    expect(total(parts, 'keep')).toBe(6000);
    expect(total(parts, 'send')).toBe(2000);
  });
  it('puts a shortage on the last department', () => {
    expect(splitClose(lines, 7000, 0).map((p) => p.counted)).toEqual([5000, 2000]);
  });
  it('puts extra money on the last department', () => {
    expect(splitClose(lines, 9000, 0).map((p) => p.counted)).toEqual([5000, 4000]);
  });
  it('never keeps more than there is', () => {
    expect(total(splitClose(lines, 2000, 9000), 'keep')).toBe(2000);
  });
});

describe('allocateMoves', () => {
  it('splits the money leaving between places and departments', () => {
    const rows = allocateMoves(splitClose(lines, 8000, 1000), [{ to: 'owner', amount: 5000 }, { to: 'float', amount: 2000 }]);
    expect(rows).toEqual([
      { name: 'Eatery', to: 'owner', amount: 4000 },
      { name: 'Drinks', to: 'owner', amount: 1000 },
      { name: 'Drinks', to: 'float', amount: 2000 },
    ]);
  });
});
