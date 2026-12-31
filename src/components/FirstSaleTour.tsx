import { useState, useEffect, useCallback, useRef } from 'react';
import { MousePointerClick } from 'lucide-react';
import { pick, t } from '../utils/i18n';
import { signal } from '../utils/feedback';

// "Show me around": a silent-first guided tour in four short chapters (Sell,
// Money, Stock, Reports). No character, no scribbles, no robot monologue —
// a spotlight cutout, one pulsing dot on the real control, and a small card
// with one instruction. Accuracy rules keep it honest:
//   - the dot appears only after the target holds still across two checks;
//   - it never points at a fallback: a missing target means an honest
//     instruction card, and the step auto-advances the instant the real
//     control appears (or the real action happens);
//   - the overlay never eats taps — everything but the card passes through.
const TOUR_KEY = 'boss_pos_tour_done';

type TourTab = 'sales' | 'inventory' | 'registers' | 'analytics';

interface Signals {
  cartCount: number;
  hasProducts: boolean;
  salesCount: number;
  activeTab: string;
}

interface TourProps {
  lang?: string;
  onDone: () => void;
  onNavigate: (tab: TourTab) => void;
  signals: Signals;
}

interface Step {
  id: string;
  tab: TourTab;
  tabLabel: string;
  target: () => string | null;
  title: string;
  body: string;
  primaryLabel: string;
  primaryRun: 'next' | 'navigate' | 'finish';
  advance?: 'cart' | 'sale' | 'products' | 'tab';
  goTo?: { chapter: number; step: number };
  showIf?: () => boolean;
}

interface Chapter {
  id: string;
  title: string;
  steps: Step[];
}

function rectOf(sel: string): DOMRect | null {
  try {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    // Zero-area = hidden (duplicate id in a hidden nav, closed card…) — never
    // a target. This kills the "pointer in the corner at nothing" class of bug.
    if (r.width < 2 || r.height < 2) return null;
    return r;
  } catch {
    return null;
  }
}

// First selector with a VISIBLE match wins.
const firstVisible = (...sels: (string | null)[]): string | null => {
  if (typeof document === 'undefined') return null;
  for (const s of sels) {
    if (s && rectOf(s)) return s;
  }
  return null;
};

const NAV_SEL: Record<TourTab, string> = {
  sales: '#sales-nav-btn',
  inventory: '#inventory-nav-btn',
  registers: '#registers-nav-btn',
  analytics: '#analytics-nav-btn',
};

function useTarget(selector: string | null) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [stable, setStable] = useState(false);
  const prev = useRef<{ l: number; t: number; w: number; h: number } | null>(null);
  const runCount = useRef(0);
  useEffect(() => {
    prev.current = null;
    runCount.current = 0;
    setStable(false);
    if (!selector) { setRect(null); return; }
    const snap = () => {
      const r = rectOf(selector);
      if (!r) {
        prev.current = null;
        runCount.current = 0;
        setRect(null);
        setStable(false);
        return;
      }
      const p = prev.current;
      const same = !!p && Math.abs(p.l - r.left) < 4 && Math.abs(p.t - r.top) < 4 && Math.abs(p.w - r.width) < 4 && Math.abs(p.h - r.height) < 4;
      runCount.current = same ? runCount.current + 1 : 1;
      prev.current = { l: r.left, t: r.top, w: r.width, h: r.height };
      setRect(r);
      setStable(runCount.current >= 2);
    };
    // Scroll the target to the middle first, measure only after it settles —
    // measuring mid-scroll is how pointers land beside their button.
    try { document.querySelector(selector)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch {}
    const t0 = setTimeout(snap, 120);
    const t1 = setTimeout(snap, 550);
    const iv = setInterval(snap, 800);
    window.addEventListener('scroll', snap, true);
    window.addEventListener('resize', snap);
    return () => { clearTimeout(t0); clearTimeout(t1); clearInterval(iv); window.removeEventListener('scroll', snap, true); window.removeEventListener('resize', snap); };
  }, [selector]);
  return { rect, stable };
}

export default function FirstSaleTour({ lang, onDone, onNavigate, signals }: TourProps) {
  const say = (en: string, lu: string) => pick(lang, en, lu);
  const { cartCount, hasProducts, salesCount, activeTab } = signals;
  const [chapterIdx, setChapterIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const prevSales = useRef(salesCount);
  const vibrated = useRef('');
  // The screen behind may still be drawing when a step opens: look again until
  // its control is there.
  const [, setBeat] = useState(0);
  useEffect(() => {
    const beat = setInterval(() => setBeat((n) => n + 1), 600);
    return () => clearInterval(beat);
  }, []);

  const goTo = useCallback((chapter: number, step: number) => {
    setChapterIdx(chapter);
    setStepIdx(step);
  }, []);

  const finish = useCallback(() => {
    try { localStorage.setItem(TOUR_KEY, '1'); } catch {}
    onDone();
  }, [onDone]);


  // ---- live DOM reads (recomputed every render, so the guide tracks reality)
  const catalogTarget = firstVisible('#catalog-scroll-container [data-goods] > .contents > *:first-child');
  const completeTarget = firstVisible('.tour-complete-sale');
  const confirmTarget = firstVisible('#tour-confirm-btn');
  const cartTarget = firstVisible('#mobile-cart-fab', '#desktop-cart');
  const cashVisible = firstVisible('.tour-cash-btn');
  let cashPicked = true;
  try {
    const el = cashVisible ? document.querySelector(cashVisible) : null;
    cashPicked = !el || /bg-gold-brand\/1[05]/.test(el.className);
  } catch { cashPicked = true; }
  const countedTarget = firstVisible('#close-counted', '#tour-counted-drawer');
  const recordTarget = firstVisible('#tour-record-money');
  const capitalTarget = firstVisible('#close-keep', '#tour-capital-input');

  // Charge phase inside the sell flow: confirm > cash > complete > open cart.
  // Null means the cart is closed — an honest instruction, never a wrong pointer.
  const chargePhase: 'confirm' | 'cash' | 'complete' | 'open' =
    confirmTarget ? 'confirm'
    : cashVisible && !cashPicked ? 'cash'
    : completeTarget ? 'complete' : 'open';
  const chargeTarget =
    chargePhase === 'confirm' ? confirmTarget
    : chargePhase === 'cash' ? cashVisible
    : chargePhase === 'complete' ? completeTarget
    : cartTarget;

  const chapters: Chapter[] = [
    {
      id: 'sell', title: t(lang, 'sell'),
      steps: [
        ...(!hasProducts ? [{
          id: 's-stock', tab: 'sales' as TourTab, tabLabel: t(lang, 'sell'),
          target: () => (activeTab === 'inventory' ? firstVisible('#tour-add-product') : firstVisible('#inventory-nav-btn', '#more-nav-btn')),
          title: say('Add what you sell', 'Gattako by’otunda'),
          body: activeTab === 'inventory' ? say('Tap the yellow + and save one item.', 'Koona + eya kyenvu oterekeko ekintu kimu.') : say('You have no items yet. Open Stock and add one.', 'Tolina bintu. Ggulawo Sitooka ogatteko kimu.'),
          primaryLabel: activeTab === 'inventory' ? say('Back to Sell', 'Ddayo ku Tunda') : say('Open Stock', 'Ggulawo Sitooka'),
          primaryRun: 'navigate' as const,
          advance: 'products' as const,
        }] : []),
        ...(hasProducts ? [{
          id: 's-tap', tab: 'sales' as TourTab, tabLabel: t(lang, 'sell'),
          target: () => catalogTarget,
          title: say('Tap an item', 'Koona ku kintu'),
          body: say('Tap what the customer is buying.', 'Koona ku kintu omuguzi ky’agula.'),
          primaryLabel: say('Next', 'Weeyongereyo'),
          primaryRun: 'next' as const,
          advance: 'cart' as const,
        }] : []),
        ...(hasProducts ? [{
          id: 's-charge', tab: 'sales' as TourTab, tabLabel: t(lang, 'sell'),
          target: () => chargeTarget,
          title: chargePhase === 'confirm' ? say('Confirm', 'Kakasa') : chargePhase === 'cash' ? say('Tap Cash', 'Koona Ssente enkalu') : chargePhase === 'complete' ? say('Finish the sale', 'Maliriza okutunda') : say('Open the cart', 'Ggulawo ebigulibwa'),
          body: chargePhase === 'confirm' ? say('Check the total, then tap Confirm.', 'Kebera omuwendo gwonna, olwo okoone Kakasa.')
            : chargePhase === 'cash' ? say('Choose how the customer paid.', 'Londa engeri omuguzi gy’asasuddemu.')
            : chargePhase === 'complete' ? say('Tap the big yellow button.', 'Koona eppeesa eddene erya kyenvu.')
            : say('Tap the yellow cart button.', 'Koona eppeesa erya kyenvu ery’ebigulibwa.'),
          primaryLabel: say('Next', 'Weeyongereyo'),
          primaryRun: 'next' as const,
          advance: 'sale' as const,
          goTo: { chapter: 1, step: 1 },
        }] : []),
      ],
    },
    {
      id: 'money', title: t(lang, 'money'),
      steps: [
        {
          id: 'm-open', tab: 'registers' as TourTab, tabLabel: t(lang, 'closeDay'),
          target: () => null,
          title: say('At the end of the day', 'Olunaku nga luwedde'),
          body: say('Count your money every evening. Open Close day.', 'Bala ssente zo buli kawungeezi. Ggulawo Ggalawo olunaku.'),
          primaryLabel: say('Open Close day', 'Ggulawo Ggalawo olunaku'),
          primaryRun: 'navigate' as const,
          advance: 'tab' as const,
        },
        {
          id: 'm-count', tab: 'registers' as TourTab, tabLabel: t(lang, 'closeDay'),
          target: () => countedTarget,
          title: say('Count the cash', 'Bala ssente enkalu'),
          body: say('Type the cash you counted. The app shows if any is missing.', 'Wandiika ssente z’obaze. App ekulaga oba waliwo ezibula.'),
          primaryLabel: say('Next', 'Weeyongereyo'),
          primaryRun: 'next' as const,
        },
        {
          id: 'm-move', tab: 'registers' as TourTab, tabLabel: t(lang, 'closeDay'),
          target: () => recordTarget || firstVisible('#close-money button'),
          title: say('Money you took out', 'Ssente z’oggyeemu'),
          body: say('Write down money given to the owner or the bank.', 'Wandiika ssente eziweereddwa nnannyini oba bbanka.'),
          primaryLabel: say('Next', 'Weeyongereyo'),
          primaryRun: 'next' as const,
        },
        {
          id: 'm-capital', tab: 'registers' as TourTab, tabLabel: t(lang, 'closeDay'),
          target: () => capitalTarget,
          title: say('Money for tomorrow', 'Ssente z’enkya'),
          body: say('Type the cash you leave in the drawer.', 'Wandiika ssente z’oleka mu ddulowa.'),
          primaryLabel: say('Next', 'Weeyongereyo'),
          primaryRun: 'next' as const,
        },
      ],
    },
    {
      id: 'stock', title: t(lang, 'stock'),
      steps: [
        {
          id: 'k-open', tab: 'inventory' as TourTab, tabLabel: t(lang, 'stock'),
          target: () => null,
          title: say('Your items', 'Ebintu byo'),
          body: say('Everything you sell is in Stock. Open it.', 'By’otunda byonna biri mu Sitooka. Ggulawo.'),
          primaryLabel: say('Open Stock', 'Ggulawo Sitooka'),
          primaryRun: 'navigate' as const,
          advance: 'tab' as const,
        },
        {
          id: 'k-add', tab: 'inventory' as TourTab, tabLabel: t(lang, 'stock'),
          target: () => firstVisible('#tour-add-product'),
          title: say('Add an item', 'Gattako ekintu'),
          body: say('Type its name, price and how many you have.', 'Wandiika erinnya, bbeeyi n’omuwendo gw’olina.'),
          primaryLabel: say('Next', 'Weeyongereyo'),
          primaryRun: 'next' as const,
        },
        {
          id: 'k-low', tab: 'inventory' as TourTab, tabLabel: t(lang, 'stock'),
          target: () => firstVisible('#tour-stock-alert'),
          title: say('Items running out', 'Ebinaatera okuggwaawo'),
          body: say('This turns red when an item is almost finished.', 'Wano wafuuka wamyufu ng’ekintu kinaatera okuggwaawo.'),
          primaryLabel: say('Next', 'Weeyongereyo'),
          primaryRun: 'next' as const,
        },
      ],
    },
    {
      id: 'reports', title: t(lang, 'salesTab'),
      steps: [
        {
          id: 'r-open', tab: 'analytics' as TourTab, tabLabel: t(lang, 'salesTab'),
          target: () => null,
          title: say('Did you make money?', 'Wafunye amagoba?'),
          body: say('Sales shows what you sold, your profit and who owes you.', 'Wano olaba by’otunze, amagoba n’abakubanja.'),
          primaryLabel: say('Open Sales', 'Ggulawo'),
          primaryRun: 'navigate' as const,
          advance: 'tab' as const,
        },
        {
          id: 'r-profit', tab: 'analytics' as TourTab, tabLabel: t(lang, 'salesTab'),
          target: () => firstVisible('#tour-stats-grid'),
          title: say('Your day at a glance', 'Olunaku lwo mu bufunze'),
          body: say('Money that came in and the profit you kept.', 'Ssente ezaayingidde n’amagoba ge wafunye.'),
          primaryLabel: 'Finish',
          primaryRun: 'finish' as const,
        },
      ],
    },
  ];

  // Visible steps only (empty-shelf branch swaps automatically).
  const visible: { chapter: number; step: number; s: Step }[] = [];
  chapters.forEach((ch, ci) => ch.steps.forEach((s, si) => {
    if (s.id === 's-stock' || s.id === 's-tap' || s.id === 's-charge') {
      if (s.id === 's-stock' && hasProducts) return;
      if ((s.id === 's-tap' || s.id === 's-charge') && !hasProducts) return;
    }
    visible.push({ chapter: ci, step: si, s });
  }));
  const pos = Math.max(0, visible.findIndex(v => v.chapter === chapterIdx && v.step === stepIdx));
  const cur = visible[Math.min(pos < 0 ? 0 : pos, visible.length - 1)];

  const goNext = useCallback(() => {
    const i = visible.findIndex(v => v.chapter === chapterIdx && v.step === stepIdx);
    const nxt = visible[i < 0 ? 0 : i + 1];
    if (!nxt) finish();
    else goTo(nxt.chapter, nxt.step);
  }, [visible, chapterIdx, stepIdx, goTo, finish]);

  // Auto-advance on the real world: cart fills, sale lands, stock appears,
  // tab opens. Never on a timer, never on a guess.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; prevSales.current = salesCount; return; }
    const adv = cur?.s.advance;
    if (!adv) { prevSales.current = salesCount; return; }
    let fire = false;
    if (adv === 'cart' && cartCount > 0) fire = true;
    else if (adv === 'sale' && salesCount > prevSales.current) fire = true;
    else if (adv === 'products' && hasProducts) fire = true;
    else if (adv === 'tab' && activeTab === cur.s.tab) fire = true;
    prevSales.current = salesCount;
    if (!fire) return;
    const t = setTimeout(() => {
      if (cur.s.goTo) goTo(cur.s.goTo.chapter, cur.s.goTo.step);
      else goNext();
    }, 600);
    return () => clearTimeout(t);
  }, [cartCount, salesCount, hasProducts, activeTab, cur, goNext, goTo]);

  // Wrong tab: point at the tab button with an honest instruction instead of
  // a fallback control. Taps pass through, so the seller just goes there.
  const onTab = activeTab === cur.s.tab;
  const navSel = firstVisible(NAV_SEL[cur.s.tab]);
  const rawSel = cur.s.target();
  const selector = onTab ? rawSel : navSel;
  const { rect, stable } = useTarget(selector);
  const stepKey = `${cur.chapter}:${cur.step}:${selector || 'none'}`;

  // Tiny haptic tick the first time the dot locks on (Android feel, free).
  useEffect(() => {
    if (stable && selector && vibrated.current !== stepKey) {
      vibrated.current = stepKey;
      signal('key');
    }
  }, [stable, selector, stepKey]);

  const ch = chapters[cur.chapter];
  const inCh = ch.steps.filter(s => {
    if (s.id === 's-stock') return !hasProducts;
    if (s.id === 's-tap' || s.id === 's-charge') return hasProducts;
    return true;
  });
  const inPos = inCh.findIndex(s => s.id === cur.s.id);

  const runPrimary = () => {
    const p = cur.s.primaryRun;
    if (p === 'finish') finish();
    else if (p === 'navigate') onNavigate(cur.s.tab);
    else goNext();
  };

  // Rounded ints: sub-pixel style churn would re-trigger the glide nonstop.
  const cx = rect ? Math.round(rect.left + rect.width / 2) : 0;
  const cy = rect ? Math.round(rect.top + rect.height / 2) : 0;
  // Card placement with viewport clamping: below the target when it fits,
  // otherwise above. Never parked half off-screen on small phones.
  const CARD_H = 300;
  const GAP = 72;
  const fitsBelow = !rect || (window.innerHeight - rect.bottom - GAP >= Math.min(CARD_H, window.innerHeight - 120));
  const placeAbove = !!rect && !fitsBelow;
  const cardStyle: React.CSSProperties = !rect
    ? { left: 16, right: 16, bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }
    : placeAbove
      ? { left: 16, right: 16, bottom: Math.max(8, window.innerHeight - rect.top + 16) }
      : { left: 16, right: 16, top: rect.bottom + GAP };
  const arrowLeft = `min(max(28px, ${cx - 24}px), calc(100% - 28px))`;

  const shownBody = !onTab
    ? navSel ? say(`Tap ${cur.s.tabLabel} at the bottom.`, `Koona ${cur.s.tabLabel} wansi.`) : say('Tap the yellow button.', 'Koona eppeesa erya kyenvu.')
    : cur.s.body;

  return (
    <div className="fixed inset-0 z-[110] pointer-events-none" role="dialog" aria-label="Guided tour">
      {rect ? (
        <>
          <div className="absolute inset-x-0 top-0 bg-black/70 transition-all duration-300 ease-out" style={{ height: Math.max(0, rect.top - 8) }} />
          <div className="absolute inset-x-0 bottom-0 bg-black/70 transition-all duration-300 ease-out" style={{ top: rect.bottom + 8 }} />
          <div className="absolute top-0 bottom-0 bg-black/70 transition-all duration-300 ease-out" style={{ left: 0, width: Math.max(0, rect.left - 8), top: rect.top - 8, height: rect.height + 16 }} />
          <div className="absolute top-0 bottom-0 bg-black/70 transition-all duration-300 ease-out" style={{ right: 0, width: Math.max(0, window.innerWidth - rect.right - 8), top: rect.top - 8, height: rect.height + 16 }} />
          {stable && (
            <div className="absolute transition-all duration-300 ease-out" style={{ left: cx, top: cy }}>
              <div className="relative -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <span className="absolute top-1 inline-flex h-12 w-12 rounded-full bg-gold-brand/60 animate-ping" />
                <MousePointerClick className="relative w-8 h-8 text-gold-brand animate-bounce drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" />
                <span className="relative mt-1 text-[10px] font-black uppercase tracking-widest text-black bg-gold-brand rounded-md px-2 py-0.5">{say('Tap', 'Koona')}</span>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="absolute inset-0 bg-black/70" />
      )}
      <div key={stepKey} className="absolute max-w-md mx-auto pointer-events-auto animate-tour-card-in" style={cardStyle}>
        <div className="relative bg-[#141414] border border-gold-brand/40 rounded-3xl p-5 shadow-2xl">
          {rect && (
            <span aria-hidden="true"
              className={`absolute w-3.5 h-3.5 rotate-45 bg-[#141414] ${placeAbove ? '-bottom-[7px] border-b border-r border-gold-brand/40' : '-top-[7px] border-t border-l border-gold-brand/40'}`}
              style={{ left: arrowLeft }} />
          )}
          <div className="flex items-center gap-1.5 mb-2">
            <div className="flex items-center gap-1.5 flex-1">
              {chapters.map((c, i) => (
                <span key={c.id} title={c.title}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${i < cur.chapter ? 'bg-gold-brand' : i === cur.chapter ? 'bg-gold-brand/60' : 'bg-zinc-800'}`} />
              ))}
            </div>
          </div>
          <p className="text-xs font-bold text-gold-brand">{ch.title} • {inPos + 1}/{inCh.length}</p>
          <h3 className="text-lg font-black text-white mt-0.5">{!onTab ? say(`Open ${cur.s.tabLabel}`, `Ggulawo ${cur.s.tabLabel}`) : cur.s.title}</h3>
          <p className="text-base text-zinc-300 mt-1 leading-snug">{shownBody}</p>
          <div className="flex gap-2 mt-4">
            <button onClick={runPrimary}
              className="flex-1 h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer bg-gold-brand text-black">
              {!onTab ? say(`Open ${cur.s.tabLabel}`, `Ggulawo ${cur.s.tabLabel}`) : cur.s.primaryRun === 'finish' ? say('Finish', 'Maliriza') : cur.s.primaryLabel}
            </button>
            <button onClick={finish}
              className="h-11 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer border border-zinc-700 text-zinc-400">
              {say('Skip', 'Buuka')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
