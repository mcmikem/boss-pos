/**
 * A shopkeeper counts one drawer and keeps one float. The books are kept per
 * department, so this shares those two figures out: each department gets what
 * it should hold, and the last one carries any shortage or extra.
 */
export interface DrawerLine { name: string; drawer: number }
export interface ClosePart { name: string; counted: number; keep: number; send: number }

export function splitClose(lines: DrawerLine[], counted: number, keep: number): ClosePart[] {
  let money = Math.max(0, Math.round(counted));
  let toKeep = Math.min(Math.max(0, Math.round(keep)), money);
  return lines.map((line, i) => {
    const share = i === lines.length - 1 ? money : Math.min(money, Math.max(0, Math.round(line.drawer)));
    money -= share;
    const kept = Math.min(toKeep, share);
    toKeep -= kept;
    return { name: line.name, counted: share, keep: kept, send: share - kept };
  });
}

export type MoneyPlace = 'float' | 'owner' | 'manager' | 'bank';
export interface Move { to: MoneyPlace; amount: number }

/** Shares the money leaving the drawer across the departments it came from. */
export function allocateMoves(parts: ClosePart[], moves: Move[]): { name: string; to: MoneyPlace; amount: number }[] {
  const left = parts.map((p) => ({ name: p.name, amount: p.send }));
  const out: { name: string; to: MoneyPlace; amount: number }[] = [];
  for (const move of moves) {
    let wanted = Math.max(0, Math.round(move.amount));
    for (const part of left) {
      const amount = Math.min(wanted, part.amount);
      if (amount <= 0) continue;
      out.push({ name: part.name, to: move.to, amount });
      part.amount -= amount;
      wanted -= amount;
    }
  }
  return out;
}
