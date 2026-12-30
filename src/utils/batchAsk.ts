// "No batch logged" is raised once a day for each item. Saying it on every sale
// trains sellers to ignore it.
const KEY = 'boss_pos_batch_ok';

export function batchAllowedToday(day: string): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null') as { day?: string; ids?: string[] } | null;
    return new Set(saved?.day === day && Array.isArray(saved.ids) ? saved.ids : []);
  } catch {
    return new Set();
  }
}

export function allowBatchToday(day: string, productIds: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day, ids: [...new Set([...batchAllowedToday(day), ...productIds])] }));
  } catch {}
}
