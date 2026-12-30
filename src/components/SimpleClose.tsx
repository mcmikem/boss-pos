// Close day in three questions: what should be there, what is there, and what
// stays for tomorrow. Everything else is behind "Details".
import { useState, type ReactNode } from 'react';
import { Check, Smartphone, Crown, Users, Landmark, LayoutGrid } from 'lucide-react';
import { MoneyHero, ScreenHeader, PRIMARY_ACTION_CLASS } from './Design';
import type { Move, MoneyPlace } from '../utils/closeSplit';
import { pick } from '../utils/i18n';

interface Props {
  lang?: unknown;
  soldToday: number;
  onPhone: number;
  /** What should be in the drawer right now. */
  shouldHave: number;
  /** A cashier in a blind-close shop counts without being told the answer. */
  blind: boolean;
  /** Where this person may send money; empty for a cashier who may not. */
  places: MoneyPlace[];
  managers: { id: string; name: string }[];
  /** Whether this shop leaves money in the drawer overnight. */
  canKeep: boolean;
  ownerName: string;
  /** Departments, when the shop has more than one; '' is the whole shop. */
  areas: string[];
  area: string;
  onArea: (name: string) => void;
  /** How the figure that should be there is made up. */
  startOfDay: number;
  cashSales: number;
  debtsPaid?: number;
  /** Debts paid today by mobile money: not in the drawer. */
  debtsPaidPhone?: number;
  /** Counted minus expected, once the day is closed on this phone. */
  difference?: number | null;
  spent: number;
  movedEarlier: number;
  closedAt: string | null;
  formatCurrency: (n: number) => string;
  /** False when something was not saved, so the day stays open. */
  onFinish: (counted: number, keep: number, moves: Move[], managerId: string) => Promise<boolean>;
  /** The rest of the evening's jobs. */
  jobs: { label: string; open: () => void }[];
  onDetails: () => void;
  onShare?: () => void;
  onReopen: () => void;
  /** Warnings and per-person totals. */
  children?: ReactNode;
}

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 10);
// Same card, label and button styles as Stock, Spend and Sales.
const card = 'rounded-3xl border border-white/5 bg-[#141414] p-5';
const step = 'block text-[11px] font-black text-zinc-400 uppercase tracking-widest';
const secondary = 'h-12 rounded-2xl bg-[#141414] border border-white/5 hover:border-gold-brand/40 text-xs font-black uppercase tracking-wider text-zinc-300 cursor-pointer';
const money = 'w-full h-14 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 text-2xl font-black text-white text-center tabular-nums outline-none focus:border-gold-brand';

const PLACES: Record<MoneyPlace, { en: string; lu: string; Icon: typeof Crown }> = {
  owner: { en: 'Boss / owner', lu: 'Nannyini', Icon: Crown },
  float: { en: 'Mobile money', lu: 'Ssente z’oku ssimu', Icon: Smartphone },
  bank: { en: 'Bank', lu: 'Banka', Icon: Landmark },
  manager: { en: 'Manager', lu: 'Maneja', Icon: Users },
};

export default function SimpleClose({ lang, soldToday, onPhone, shouldHave, blind, places, managers, ownerName, canKeep, areas, area, onArea, startOfDay, cashSales, debtsPaid = 0, debtsPaidPhone = 0, difference: closedDifference = null, spent, movedEarlier, closedAt, formatCurrency, onFinish, jobs, onDetails, onShare, onReopen, children }: Props) {
  const say = (en: string, lu: string) => pick(lang, en, lu);
  const [counted, setCounted] = useState('');
  const [keep, setKeep] = useState('');
  const [amounts, setAmounts] = useState<Partial<Record<MoneyPlace, string>>>({});
  const [managerId, setManagerId] = useState('');
  const [busy, setBusy] = useState(false);
  const have = Number(counted);
  const difference = have - shouldHave;
  const rest = Math.max(0, have - Number(keep || 0));
  const shown = places.filter((p) => p !== 'manager' || managers.length > 0);
  const sent = shown.reduce((sum, p) => sum + Number(amounts[p] || 0), 0);
  const remaining = rest - sent;
  const needsManager = Number(amounts.manager || 0) > 0 && !managerId;
  const chips = areas.length > 1 && (
    <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Which part of the business">
      {['', ...areas].map((name) => (
        <button key={name || 'all'} type="button" aria-pressed={area === name} onClick={() => { onArea(name); setCounted(''); setKeep(''); setAmounts({}); }}
          className={`h-11 px-4 shrink-0 rounded-2xl border text-xs font-black uppercase tracking-wider cursor-pointer ${area === name ? 'border-gold-brand bg-gold-brand text-black' : 'border-white/5 bg-[#141414] text-zinc-400'}`}>
          {name || say('Whole shop', 'Edduuka lyonna')}
        </button>
      ))}
    </div>
  );
  const jobButtons = (
    <div className="grid grid-cols-2 gap-2">
      {jobs.map((job) => (
        <button key={job.label} type="button" onClick={job.open} className={secondary}>{job.label}</button>
      ))}
    </div>
  );

  if (closedAt) {
    return (
      <div className="max-w-md mx-auto space-y-3 text-center">
        <div className="mx-auto w-20 h-20 rounded-full bg-emerald-500 flex items-center justify-center"><Check className="w-10 h-10 text-black" aria-hidden="true" /></div>
        <h2 className="text-2xl font-black text-white">{say('Day closed', 'Olunaku luggaddwa')}</h2>
        {chips}
        <p className="text-base text-zinc-300">{say('You sold', 'Otunze')} {formatCurrency(soldToday)}</p>
        {!blind && closedDifference != null && closedDifference !== 0 && (
          <p className="text-lg font-black text-rose-400">{formatCurrency(Math.abs(closedDifference))} {closedDifference < 0 ? say('missing', 'ezibulako') : say('extra', 'ezisukkiridde')}</p>
        )}
        {onShare && <button onClick={onShare} className="w-full h-14 rounded-2xl bg-emerald-500 text-black text-base font-black">{say('Send to owner on WhatsApp', 'Weereza nannyini ku WhatsApp')}</button>}
        <button onClick={onDetails} className="w-full h-11 text-sm font-bold text-zinc-400">{say('Money summary', 'Ebya ssente')}</button>
        <button onClick={onReopen} className="w-full h-11 text-sm font-bold text-zinc-500">{say('Open the day again', 'Ggulawo olunaku nate')}</button>
      </div>
    );
  }

  return (
    <div className="max-w-md md:max-w-5xl mx-auto space-y-4">
      <ScreenHeader icon={<LayoutGrid className="w-5 h-5" />} title={say('Close the day', 'Ggalawo leero')} sub={say('Count the cash, then finish', 'Bala ssente, olyoke omalirize')} />
      {chips}
      {/* One column on a phone, in this order. From a tablet up the day's
          figures and jobs sit on the left and the counting on the right. */}
      <div className="grid gap-3 md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-5 md:items-start">
        <div className="space-y-3 min-w-0 md:col-start-1">
          <div className={card}>
            <MoneyHero label={say('Sold today (not on credit)', 'Otunze leero (si ku bbanja)')} value={formatCurrency(soldToday)} tone="gold" />
            {onPhone > 0 && <p className="text-sm text-zinc-400">{formatCurrency(onPhone)} {say('of it on mobile money', 'ku zo ziri ku ssimu')}</p>}
            {debtsPaidPhone > 0 && <p className="text-sm text-zinc-400">{formatCurrency(debtsPaidPhone)} {say('of old debts paid on mobile money', 'ez’amabanja amakadde zisasuddwa ku ssimu')}</p>}
          </div>
          {children}
        </div>
        <div className="space-y-3 min-w-0 md:col-start-2 md:row-start-1 md:row-span-2">
          <div className={card}>
            <label className={`${step} mb-2`} htmlFor="close-counted">1. {say('Count the cash', 'Bala ssente')}</label>
            {!blind && (
              <>
                <p className="text-sm text-zinc-400">{say('You should have', 'Olina okuba ne')} <b className="text-white">{formatCurrency(shouldHave)}</b></p>
                <p className="text-xs text-zinc-500 mb-2">
                  {say('Start of day', 'Entandikwa')} {formatCurrency(startOfDay)} + {say('cash sales', 'ebitundiddwa mu kesi')} {formatCurrency(cashSales)}
                  {debtsPaid > 0 && ` + ${say('debts paid', 'amabanja agasasuddwa')} ${formatCurrency(debtsPaid)}`}
                  {spent > 0 && ` − ${say('spending', 'ensaasaanya')} ${formatCurrency(spent)}`}
                  {movedEarlier > 0 && ` − ${say('already moved', 'eziggiddwamu edda')} ${formatCurrency(movedEarlier)}`}
                </p>
                {/* "You should have 0" hid a sum that had gone below zero. */}
                {startOfDay + cashSales + debtsPaid - spent - movedEarlier < 0 && (
                  <p role="alert" className="text-sm font-bold text-amber-300 mb-2">
                    {formatCurrency(spent + movedEarlier - startOfDay - cashSales - debtsPaid)} {say('more went out than the drawer had. Was some of it paid from somewhere else? Check Spend.', 'ezisukka ku zaali mu duloowa zafuluma. Waliwo ezaasasulwa awalala? Kebera Saasaanya.')}
                  </p>
                )}
              </>
            )}
            <input id="close-counted" className={money} inputMode="numeric" placeholder="0" value={counted} onChange={(e) => setCounted(digits(e.target.value))} />
            {!blind && (
              <button type="button" onClick={() => setCounted(String(shouldHave))} className={`mt-2 w-full ${secondary}`}>
                {say('It is all there', 'Zonna weeziri')}
              </button>
            )}
            {!blind && counted !== '' && (
              <p role="status" className={`mt-2 text-center text-lg font-black ${difference === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {difference === 0 ? say('✓ Correct', '✓ Kituufu') : `${formatCurrency(Math.abs(difference))} ${difference < 0 ? say('missing', 'ezibulako') : say('extra', 'ezisukkiridde')}`}
              </p>
            )}
          </div>
          {canKeep && (
            <div className={card}>
              <label className={`${step} mb-2`} htmlFor="close-keep">2. {say('Leave for tomorrow', 'Lekawo ez’enkya')}</label>
              <input id="close-keep" className={money} inputMode="numeric" placeholder="0" value={keep} onChange={(e) => setKeep(digits(e.target.value))} />
        </div>
          )}
          {counted !== '' && rest > 0 && (
            <div className={card}>
              <p className={step}>{canKeep ? 3 : 2}. {say('Where does the rest go?', 'Ezisigadde zigenda wa?')}</p>
              <p className="text-sm text-zinc-400 mb-3">{formatCurrency(rest)}</p>
              {shown.length === 0 && <p className="text-sm text-zinc-300">{say('Give it to the manager.', 'Ziwe maneja.')}</p>}
              <div className="space-y-2">
                {shown.map((place) => {
                  const { en, lu, Icon } = PLACES[place];
                  const label = say(en, lu);
                  return (
                    <div key={place} className="flex items-center gap-2">
                      <button type="button" aria-label={`${say('All to', 'Zonna ku')} ${label}`}
                        onClick={() => setAmounts({ [place]: String(rest) })}
                        className="flex-1 min-w-0 h-12 flex items-center gap-2 px-3 rounded-xl border border-white/10 text-sm font-bold text-white">
                        <Icon className="w-5 h-5 shrink-0 text-gold-brand" aria-hidden="true" />
                        <span className="truncate">{place === 'owner' && ownerName ? ownerName : label}</span>
                      </button>
                      <input className="w-28 h-12 rounded-xl bg-[#0A0A0A] border border-white/10 px-2 text-right text-base font-black text-white tabular-nums outline-none focus:border-gold-brand"
                        inputMode="numeric" placeholder="0" aria-label={`${say('Amount to', 'Omuwendo ku')} ${label}`} value={amounts[place] || ''}
                        onChange={(e) => setAmounts((v) => ({ ...v, [place]: digits(e.target.value) }))} />
                    </div>
                  );
                })}
                {Number(amounts.manager || 0) > 0 && (
                  <select aria-label="Which manager" value={managerId} onChange={(e) => setManagerId(e.target.value)}
                    className="w-full h-12 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 text-base text-white">
                    <option value="">{say('Which manager?', 'Maneja ki?')}</option>
                    {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                )}
              </div>
              {shown.length > 0 && remaining > 0 && <p className="mt-2 text-sm text-zinc-400">{formatCurrency(remaining)} {say('stays in the drawer', 'zisigala mu duloowa')}</p>}
              {remaining < 0 && <p role="alert" className="mt-2 text-sm font-bold text-rose-400">{formatCurrency(-remaining)} {say('too much', 'zisukkiridde')}</p>}
        </div>
          )}
          <button disabled={busy || counted === '' || remaining < 0 || needsManager} onClick={async () => {
              setBusy(true);
              try {
                // Anything already saved must not be sent a second time.
                if (!(await onFinish(have, Number(keep || 0), shown.map((to) => ({ to, amount: Number(amounts[to] || 0) })), managerId))) setAmounts({});
              } finally { setBusy(false); }
            }}
            className={`${PRIMARY_ACTION_CLASS} !h-14 !rounded-2xl`}>
            {busy ? say('Saving…', 'Kutereka…') : say('Finish day', 'Maliriza olunaku')}
          </button>
        </div>
        <div className="space-y-3 min-w-0 md:col-start-1">
          {jobButtons}
          {onShare && <button onClick={onShare} className="w-full h-11 text-sm font-bold text-emerald-400">{say('Send to owner on WhatsApp', 'Weereza nannyini ku WhatsApp')}</button>}
        </div>
          </div>
    </div>
  );
}
