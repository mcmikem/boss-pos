import { describe, expect, it } from 'vitest';
import { closeOptions } from './closeOptions';

describe('closeOptions', () => {
  it('keeps everything for a shop that never said what it does', () => {
    expect(Object.values(closeOptions(undefined, undefined)).every(Boolean)).toBe(true);
  });
  it('does not ask a tailor about spoilt food', () => {
    const o = closeOptions(undefined, ['orders', 'sell']);
    expect([o.losses, o.plan, o.stock]).toEqual([false, false, true]);
  });
  it('keeps what the shop already used', () => {
    expect(closeOptions(undefined, ['sell'], { losses: true }).losses).toBe(true);
  });
  it('lets the owner decide', () => {
    expect(closeOptions({ bank: false, plan: true }, ['sell'])).toMatchObject({ bank: false, plan: true });
  });
});
