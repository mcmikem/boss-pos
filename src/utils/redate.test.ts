import { describe, expect, it } from 'vitest';
import { entryDays, moveToDay } from './redate';
import { localDayKey } from './dates';

describe('moving entries to another day', () => {
  it('changes the day and keeps the time', () => {
    const was = new Date(2026, 11, 29, 18, 55).toISOString();
    const now = new Date(moveToDay(was, '2026-11-03'));
    expect(localDayKey(now.toISOString())).toBe('2026-11-03');
    expect([now.getHours(), now.getMinutes()]).toEqual([18, 55]);
  });
  it('lists the days that have entries, newest first', () => {
    const at = (d: number) => ({ timestamp: new Date(2026, 11, d, 12).toISOString() });
    expect(entryDays([at(1), at(29), at(29)])).toEqual([{ day: '2026-12-29', count: 2 }, { day: '2026-12-01', count: 1 }]);
  });
});
