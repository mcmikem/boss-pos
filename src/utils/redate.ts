import { localDayKey } from './dates';

/** The same clock time on another day, so the order of the day is kept. */
export function moveToDay(timestamp: string, day: string): string {
  const from = new Date(timestamp);
  const [y, m, d] = day.split('-').map(Number);
  const to = new Date(from);
  to.setFullYear(y, m - 1, d);
  return to.toISOString();
}

/** Days that have entries, newest first, with how many each holds. */
export function entryDays(rows: { timestamp: string }[]): { day: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(localDayKey(r.timestamp), (counts.get(localDayKey(r.timestamp)) || 0) + 1);
  return [...counts].map(([day, count]) => ({ day, count })).sort((a, b) => b.day.localeCompare(a.day));
}
