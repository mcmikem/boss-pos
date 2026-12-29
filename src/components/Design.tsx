import type { ButtonHTMLAttributes, ReactNode } from 'react';

// ---------------------------------------------------------------------------
// Design system: the rules every screen follows, as code.
// 1. ONE hero number per screen (28–32px). Supporting figures are 16px,
//    labels 11px uppercase. Never all-equal — all-equal reads as noise.
// 2. ONE primary action per screen: gold, full-width, h-12 minimum, always
//    visible — never buried in a collapsed card.
// 3. ONE source per number, one basis. If a figure appears twice it must be
//    identical and labelled identically.
// 4. Canonical words below. Same concept, same label, every screen.
// ---------------------------------------------------------------------------

export type MoneyTone =
  | 'gold' | 'white' | 'rose' | 'emerald' | 'amber' | 'sky' | 'cyan' | 'zinc';

const TONE_TEXT: Record<MoneyTone, string> = {
  gold: 'text-gold-brand',
  white: 'text-white',
  rose: 'text-rose-400',
  emerald: 'text-emerald-400',
  amber: 'text-amber-300',
  sky: 'text-sky-300',
  cyan: 'text-cyan-400',
  zinc: 'text-zinc-400',
};

// Canonical words. New UI must take its labels from here instead of
// inventing synonyms ("collected", "accounted for", "still out",
// "unaccounted", "missing"). Old screens adopt them as they are touched.
export const LABELS = {
  tookToday: 'Took today',
  expectedInDrawer: 'Expected in drawer',
  counted: 'Counted',
  difference: 'Difference',
  assigned: 'Assigned',
  notYetAssigned: 'Not yet assigned',
  awaitingConfirmation: 'Awaiting confirmation',
  committedToProduction: 'Committed to production',
  moneyOnShelves: 'Money on shelves',
  lowStock: 'Low stock',
  notSelling: 'Not selling',
  totalSpent: 'Total spent',
  moneyIn: 'Money in',
  profit: 'Profit',
  onFloat: 'On float',
  toOwner: 'To owner',
  toManager: 'To managers',
  banked: 'Banked',
  givenOut: 'Given out',
  collectedBack: 'Collected back',
} as const;

interface MoneyFigureProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: MoneyTone;
  title?: string;
}

// The one number a screen exists to answer. 28–32px, always tabular.
export function MoneyHero({ label, value, sub, tone = 'white', title }: MoneyFigureProps) {
  return (
    <div className="min-w-0 w-full" style={{ containerType: 'inline-size' }}>
      <p className="text-[11px] font-black text-zinc-400 uppercase tracking-widest">{label}</p>
      {/* Never truncate the money. It steps down a size, and whatever would
          have been cut off is repeated in full underneath. A tooltip is not
          reachable with a thumb, and this is the figure a seller reads first. */}
      <p
        className={`${String(value).length > 13 ? 'text-[15px] sm:text-[24px]' : String(value).length > 10 ? 'text-[19px] sm:text-[28px]' : 'text-[28px] sm:text-[32px]'} leading-tight font-black font-display tabular-nums whitespace-nowrap ${TONE_TEXT[tone]}`}
        // Size to the card so a figure never splits across two lines. Phones
        // too old for cqi ignore this and keep the stepped sizes above.
        style={{ fontSize: `min(2rem, ${(100 / (Math.max(1, String(value).length) * 0.7)).toFixed(1)}cqi)` }}
        title={title}
      >
        {value}
      </p>
      {sub != null && sub !== '' && (
        <p className="text-[10px] font-bold text-zinc-500 uppercase mt-0.5 break-words">{sub}</p>
      )}
    </div>
  );
}

// A supporting figure. 16px — visibly smaller than any hero on the page.
export function MoneyStat({ label, value, sub, tone = 'zinc', title }: MoneyFigureProps) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">{label}</p>
      <p className={`text-base font-black font-display tabular-nums break-words mt-0.5 ${TONE_TEXT[tone]}`} title={title}>
        {value}
      </p>
      {sub != null && sub !== '' && (
        <p className="text-[10px] font-bold text-zinc-500 uppercase mt-0.5 break-words">{sub}</p>
      )}
    </div>
  );
}

export const PRIMARY_ACTION_CLASS =
  'w-full h-12 bg-gold-brand text-black rounded-xl text-sm font-black uppercase tracking-widest hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer font-display disabled:opacity-50 disabled:cursor-not-allowed';

// The screen's one primary action. Full-width gold, h-12 minimum, always
// visible. Extra classes (e.g. a shadow, a taller till button) go in
// className — the gold/height/uppercase contract stays intact.
export function PrimaryAction({
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`${PRIMARY_ACTION_CLASS} ${className}`} {...rest}>
      {children}
    </button>
  );
}

// The heading every main screen opens with, so they read as one app.
export function ScreenHeader({ icon, title, sub, children }: { icon: ReactNode; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="w-11 h-11 shrink-0 rounded-xl bg-amber-950/40 border border-amber-800/40 flex items-center justify-center text-amber-400" aria-hidden="true">
        {icon}
      </div>
      <div className="min-w-[10rem] flex-1">
        <h2 className="text-lg font-black text-white uppercase tracking-tight font-display">{title}</h2>
        {sub && <p className="text-xs text-zinc-500 font-bold truncate">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
