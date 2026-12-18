/**
 * Not every shop closes the same way. Each option is on because of what the
 * business does, and the owner can switch any of them in Settings. Nothing is
 * deleted when one is off: it is just not asked every evening.
 */
export const CLOSE_OPTIONS = [
  { key: 'keep', group: 'money', label: 'Leave money for tomorrow', why: 'Change and buying money' },
  { key: 'owner', group: 'money', label: 'Give money to the boss', why: 'Boss confirms they got it' },
  { key: 'float', group: 'money', label: 'Keep on mobile money', why: 'Pays bills and suppliers' },
  { key: 'bank', group: 'money', label: 'Take to the bank', why: 'Money you deposit' },
  { key: 'manager', group: 'money', label: 'Give to a manager', why: 'When the boss is away' },
  { key: 'areas', group: 'jobs', label: 'Count each section apart', why: 'Kitchen, drinks, stationery' },
  { key: 'losses', group: 'jobs', label: 'Leftovers and spoilt', why: 'Food that cannot be sold' },
  { key: 'plan', group: 'jobs', label: 'Plan tomorrow', why: 'What to cook and buy' },
  { key: 'stock', group: 'jobs', label: 'Check stock', why: 'Find missing goods' },
  { key: 'credit', group: 'jobs', label: 'Debts', why: 'Customers who pay later' },
] as const;

export type CloseOption = (typeof CLOSE_OPTIONS)[number]['key'];
export type CloseChoices = Partial<Record<CloseOption, boolean>>;

/** What the shop has already used, which keeps that option on. */
export interface CloseUsage { losses?: boolean; plan?: boolean; credit?: boolean; bank?: boolean; float?: boolean; manager?: boolean }

export function closeOptions(choices: CloseChoices | undefined, trades: string[] | undefined, used: CloseUsage = {}): Record<CloseOption, boolean> {
  // A shop that never said what it does keeps everything, as before.
  const known = !!trades && trades.length > 0;
  const does = (...t: string[]) => !known || t.some((x) => trades!.includes(x));
  const start: Record<CloseOption, boolean> = {
    keep: true, owner: true, float: true, bank: true, manager: true, areas: true,
    losses: does('kitchen'), plan: does('kitchen'), stock: does('kitchen', 'sell'), credit: true,
  };
  for (const [key, value] of Object.entries(used) as [CloseOption, boolean][]) if (value) start[key] = true;
  return { ...start, ...(choices || {}) };
}
