import { useState } from 'react';
import { BookOpen, ChevronRight } from 'lucide-react';
import DebtsSheet, { openDebts, type DebtsProps } from './DebtsSheet';
import { debtsByPerson } from '../utils/debts';
import { pick } from '../utils/i18n';

/** Debts live on Sales: one card, which opens who owes what. */
export default function CreditsLedger(props: DebtsProps) {
  const [open, setOpen] = useState(false);
  const people = debtsByPerson(openDebts(props.sales, props.creditPayments, props.creditEats));
  const total = people.reduce((a, p) => a + p.total, 0);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="boss-card w-full p-4 flex items-center gap-3 text-left cursor-pointer hover:border-gold-brand/40">
        <BookOpen className="w-6 h-6 text-gold-brand shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-black text-white uppercase tracking-wider">{props.title}</span>
          <span className="block text-xs font-bold text-zinc-400">{people.length === 0 ? pick(props.lang, 'Nobody owes the shop', 'Tewali abanjibwa') : `${people.length} ${people.length === 1 ? pick(props.lang, 'person owes', 'abanjibwa') : pick(props.lang, 'people owe', 'babanjibwa')}`}</span>
        </span>
        {total > 0 && <span className="text-base font-black text-rose-400 tabular-nums whitespace-nowrap">{props.formatCurrency(total)}</span>}
        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
      </button>
      {open && <DebtsSheet {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
