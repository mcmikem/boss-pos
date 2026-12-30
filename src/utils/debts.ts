export interface OpenDebt {
  kind: 'book' | 'sale';
  id: string;
  customerName: string;
  what: string;
  due: number;
  /** When it was taken, for oldest-first. */
  since: string;
}

export interface Debtor { key: string; name: string; total: number; days: number; debts: OpenDebt[] }

/** One row per person, the longest-owing first; their debts oldest first. */
export function debtsByPerson(debts: OpenDebt[], now = Date.now()): Debtor[] {
  const by = new Map<string, OpenDebt[]>();
  for (const d of debts) {
    if (!(d.due > 0)) continue;
    const key = (d.customerName || 'Unknown').trim().toLowerCase();
    by.set(key, [...(by.get(key) || []), d]);
  }
  return [...by].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => a.since.localeCompare(b.since));
    const first = Date.parse(sorted[0].since);
    return {
      key,
      name: sorted[0].customerName.trim() || 'Unknown',
      total: sorted.reduce((a, d) => a + d.due, 0),
      days: Number.isFinite(first) ? Math.max(0, Math.floor((now - first) / 86400000)) : 0,
      debts: sorted,
    };
  }).sort((a, b) => b.days - a.days);
}

/** Splits one payment across a person's debts, clearing the oldest first. */
export function payOldestFirst(debts: OpenDebt[], amount: number): { debt: OpenDebt; amount: number }[] {
  const parts: { debt: OpenDebt; amount: number }[] = [];
  let left = amount;
  for (const debt of debts) {
    if (left <= 0) break;
    const take = Math.min(left, debt.due);
    parts.push({ debt, amount: take });
    left -= take;
  }
  return parts;
}

/** The most each person may owe, kept on this phone. */
const CAPS = 'boss_pos_credit_caps';
export function readCaps(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(CAPS) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch { return {}; }
}
export function capFor(name: string): number {
  const v = readCaps()[name.trim().toLowerCase()];
  return typeof v === 'number' && v > 0 ? v : 0;
}
export function saveCap(name: string, cap: number): void {
  try { localStorage.setItem(CAPS, JSON.stringify({ ...readCaps(), [name.trim().toLowerCase()]: cap })); } catch { /* storage full or blocked */ }
}
