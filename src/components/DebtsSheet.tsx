import { useMemo, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { DebtMethodPicker } from './DebtMethodPicker';
import { confirmDialog } from './Dialog';
import type { Sale, CreditPayment, CreditEat } from '../types';
import { openCreditSales, type DebtPaymentMethod } from '../utils/creditSales';
import { capFor, debtsByPerson, payOldestFirst, saveCap, type OpenDebt } from '../utils/debts';
import { todayLocalKey } from '../utils/dates';
import { pick } from '../utils/i18n';
import { supplierWhatsAppUrl } from '../utils/suppliers';

type Saved = void | boolean | Promise<void | boolean>;

export interface DebtsProps {
  lang?: unknown;
  title: string;
  sales: Sale[];
  creditPayments: CreditPayment[];
  creditEats: CreditEat[];
  onAddCreditEat?: (e: CreditEat) => Saved;
  onPayCreditEat?: (id: string, amount: number, method?: DebtPaymentMethod) => Saved;
  onPayCredit?: (saleId: string, amount: number, method?: DebtPaymentMethod) => Saved;
  /** Parts of the business a new debt can belong to. */
  areas: string[];
  area?: string;
  /** Blind close: each person's balance is needed to collect it, the total is not. */
  hideTotal?: boolean;
  formatCurrency: (n: number) => string;
  phoneFor?: (name: string) => string | undefined;
  triggerToast: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export function openDebts(sales: Sale[], creditPayments: CreditPayment[], creditEats: CreditEat[]): OpenDebt[] {
  return [
    ...creditEats.filter(e => !e.paid).map(e => ({ kind: 'book' as const, id: e.id, customerName: e.customerName, what: `${e.qty}× ${e.item}`, due: Math.max(0, e.total - (e.paidAmount || 0)), since: e.date })),
    ...openCreditSales(sales, creditPayments).map(r => ({ kind: 'sale' as const, id: r.sale.id, customerName: r.customerName, what: `Sale ${r.sale.orderNumber}`, due: r.due, since: r.sale.timestamp })),
  ];
}

const field = 'w-full h-12 bg-[#0A0A0A] border border-white/10 rounded-xl px-3 text-base text-white outline-none focus:border-gold-brand';

export default function DebtsSheet({ lang, title, sales, creditPayments, creditEats, onAddCreditEat, onPayCreditEat, onPayCredit, areas, area, hideTotal, formatCurrency, phoneFor, triggerToast, onClose }: DebtsProps & { onClose: () => void }) {
  const people = useMemo(() => debtsByPerson(openDebts(sales, creditPayments, creditEats)), [sales, creditPayments, creditEats]);
  const say = (en: string, lu: string) => pick(lang, en, lu);
  const [part, setPart] = useState(area || areas[0] || '');
  const [day, setDay] = useState(todayLocalKey());
  const [limit, setLimit] = useState('');
  const [open, setOpen] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<DebtPaymentMethod>('Cash');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [what, setWhat] = useState('');
  const [owed, setOwed] = useState('');
  const [busy, setBusy] = useState(false);
  const total = people.reduce((a, p) => a + p.total, 0);

  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await job(); } finally { setBusy(false); }
  };

  const add = async () => {
    const who = name.trim();
    const amt = Math.round(Number(owed));
    const cap = Math.round(Number(limit)) || capFor(who);
    const already = people.find(p => p.key === who.toLowerCase())?.total || 0;
    if (cap > 0 && already + amt > cap && !(await confirmDialog({ title: 'Over credit cap', message: `${who} owes ${formatCurrency(already)} of a ${formatCurrency(cap)} cap. This adds ${formatCurrency(amt)}.`, confirmLabel: 'Lend anyway', danger: true }))) return;
    if (Number(limit) > 0) saveCap(who, Math.round(Number(limit)));
    const saved = await onAddCreditEat?.({
      id: `ce-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      customerName: who, date: day || todayLocalKey(), item: what.trim(), category: part,
      qty: 1, unitPrice: amt, total: amt, paidAmount: 0, paid: false,
    });
    // What they typed stays until the debt is really saved.
    if (saved === false) return;
    triggerToast(`Added to ${title}`, 'success');
    setName(''); setWhat(''); setOwed(''); setLimit(''); setDay(todayLocalKey()); setAdding(false);
  };

  const pay = (debts: OpenDebt[], typed: number) => run(async () => {
    for (const share of payOldestFirst(debts, typed)) {
      const debt = share.debt;
      const written = debt.kind === 'sale'
        ? (onPayCredit ? await onPayCredit(debt.id, share.amount, method) : false)
        : (onPayCreditEat ? await onPayCreditEat(debt.id, share.amount, method) : false);
      // A refused payment keeps the amount on screen; the handler says why.
      if (written === false) return;
    }
    setOpen('');
  });

  return (
    <div className="fixed inset-0 z-[90] bg-black/80 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full sm:max-w-md h-[88vh] sm:h-[80vh] flex flex-col bg-[#141414] border border-white/10 rounded-t-3xl sm:rounded-3xl p-4 gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-white uppercase tracking-wider">{title}</h2>
            <p className="text-xs font-bold text-zinc-400">{people.length === 0 ? say('Nobody owes the shop', 'Tewali abanjibwa') : `${people.length} ${people.length === 1 ? say('person owes', 'abanjibwa') : say('people owe', 'babanjibwa')}${hideTotal ? '' : ` ${formatCurrency(total)}`}`}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="touch-target p-2 text-zinc-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {adding && onAddCreditEat && (
            <div className="rounded-2xl border border-gold-brand/30 p-3 space-y-2">
              <input className={field} placeholder={say('Who?', 'Ani?')} aria-label="Who owes" value={name} onChange={e => setName(e.target.value)} autoFocus />
              <input className={field} placeholder={say('What did they take?', 'Atutte ki?')} aria-label="What they took" value={what} onChange={e => setWhat(e.target.value)} />
              <input className={field} placeholder={say('How much?', 'Ssente mmeka?')} aria-label="Amount owed" type="number" min="0" inputMode="numeric" value={owed} onChange={e => setOwed(e.target.value)} />
              {areas.length > 1 && (
                <select className={field} aria-label="Part of the business" value={part} onChange={e => setPart(e.target.value)}>
                  {areas.map(x => <option key={x}>{x}</option>)}
                </select>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-bold text-zinc-500">{say('Date', 'Olunaku')}<input className={field} type="date" max={todayLocalKey()} value={day} onChange={e => setDay(e.target.value)} /></label>
                <label className="text-[11px] font-bold text-zinc-500">{say('Most they may owe', 'Ebbanja erisingayo')}<input className={field} type="number" min="0" inputMode="numeric" placeholder={capFor(name) ? String(capFor(name)) : 'No limit'} value={limit} onChange={e => setLimit(e.target.value)} /></label>
              </div>
              <button disabled={busy || !name.trim() || !what.trim() || !(Number(owed) > 0)} onClick={() => run(add)}
                className="w-full h-12 rounded-xl bg-gold-brand text-black text-sm font-black uppercase tracking-wider disabled:opacity-40 cursor-pointer">{say('Save debt', 'Tereka ebbanja')}</button>
            </div>
          )}
          {people.map(p => {
            const isOpen = open === p.key;
            const msg = `Hello ${p.name}, you have a balance of ${formatCurrency(p.total)} with us. Kindly pay when you can. Thank you.`;
            return (
              <div key={p.key} className="rounded-2xl bg-[#0A0A0A] border border-white/5">
                <button aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? '' : p.key); setAmount(String(p.total)); setMethod('Cash'); }}
                  className="w-full flex items-center gap-3 p-3 text-left cursor-pointer">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-black text-white truncate">{p.name}</span>
                    <span className="block text-[11px] font-bold text-zinc-500">{p.days > 0 ? say(`${p.days} days`, `ennaku ${p.days}`) : say('Today', 'Leero')} • {p.debts.length} {p.debts.length === 1 ? say('item', 'ekintu') : say('items', 'ebintu')}</span>
                  </span>
                  <span className="text-sm font-black text-rose-400 tabular-nums whitespace-nowrap">{formatCurrency(p.total)}</span>
                  <ChevronDown className={`w-4 h-4 text-zinc-500 shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-3 pb-3 space-y-2">
                    {p.debts.map(d => (
                      <p key={d.id} className="flex justify-between gap-2 text-xs text-zinc-400 font-bold"><span className="truncate">{d.what}</span><span className="whitespace-nowrap">{formatCurrency(d.due)}</span></p>
                    ))}
                    <input className={field} type="number" min="0" inputMode="numeric" aria-label={`Amount ${p.name} paid`} value={amount} onChange={e => setAmount(e.target.value)} />
                    <DebtMethodPicker value={method} onChange={setMethod} />
                    <button disabled={busy || !(Number(amount) > 0) || Number(amount) > p.total}
                      onClick={() => pay(p.debts, Math.round(Number(amount)))}
                      className="w-full h-12 rounded-xl bg-gold-brand text-black text-sm font-black uppercase tracking-wider disabled:opacity-40 cursor-pointer">{say('Paid', 'Asasudde')}</button>
                    <a href={supplierWhatsAppUrl(phoneFor?.(p.name), msg) || `https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
                      className="block text-center text-sm font-bold text-emerald-400 py-2">{say('Remind on WhatsApp', 'Mujjukize ku WhatsApp')}</a>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {onAddCreditEat && <button onClick={() => setAdding(a => !a)} className="h-12 rounded-xl border border-white/10 text-sm font-black text-white uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2">
          {!adding && <Plus className="w-4 h-4" />} {adding ? say('Cancel', 'Sazaamu') : say('New debt', 'Ebbanja eppya')}
        </button>}
      </div>
    </div>
  );
}
