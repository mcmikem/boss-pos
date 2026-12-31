import { useEffect, useMemo, useRef, useState } from 'react';
import { flatMap } from '../utils/arrays';
import {
  Users, PackageX, Plus, Trash2, X,
  Check, Wallet, AlertTriangle, Coins, LayoutGrid, Smartphone, CalendarDays, ArrowRightLeft, FileText, ChevronDown, ChefHat, Crown, Landmark, Search
} from 'lucide-react';
import StatementModal from './StatementModal';
import BeginnerTip from './BeginnerTip';
import { pick, t } from '../utils/i18n';
import type { CreditEat, CreditPayment, ProductionRegister, WastageLog, Product, MomoTransfer, Sale, Expense, StaffMember, ProductionPlanRecord } from '../types';
import { localDayKey, localMonthKey, todayLocalKey, middayStamp, shiftDayKey, formatTime, formatDate } from '../utils/dates';
import { daysOverdue, ageingBucket } from '../utils/creditAge';
import { openCreditSales, type DebtPaymentMethod } from '../utils/creditSales';
import { DebtMethodPicker } from './DebtMethodPicker';
import DebtsSheet from './DebtsSheet';
import { capFor, saveCap } from '../utils/debts';
import { isDailyMakeCategory, CATEGORY_WORKFLOW_HINT } from '../utils/dailyMake';
import {
  computeDayCash, getOpeningCapital, getClosingCapital, setClosingCapital,
  collectedByCategory, collectionsByCategory, moneyOutByCategory, drawerExpensesByCategory, withGeneralSpend, buildTheftFlags, voidsOnDay,
  prevDayKey, openingForDay, tenderByCategory, momoExpensesByCategory, openingPhoneFor,
  type TheftFlag, type DayCashResult,
} from '../utils/cashflow';
import { pushNotice } from '../utils/notifications';
import { isLiveSale } from '../utils/saleStatus';
import { supplierWhatsAppUrl } from '../utils/suppliers';
import SimpleClose from './SimpleClose';
import { closeOptions, type CloseOption } from '../utils/closeOptions';
import { allocateMoves, splitClose, type Move, type MoneyPlace } from '../utils/closeSplit';
import CloseDayFloor from './CloseDayFloor';
import { buildProductionPlan, plannableProducts } from '../utils/productionPlan';
import { productionPlanApi } from '../api';
import type { CloseSummaryDepartment } from '../utils/closeSummary';
import { confirmDialog, promptDialog } from './Dialog';

type CapitalSaveResult =
  | 'saved'
  | 'queued'
  | 'failed'
  | void
  | { status: 'saved' | 'queued' | 'failed'; error?: string };

interface CategoryRegisterProps {
  phoneFor?: (name: string) => string | undefined;
  segments: string[];
  /** Whether this person can open Sales, where debts live. */
  salesOpen?: boolean;
  products: Product[];
  sales: Sale[];
  expenses?: Expense[];
  creditEats: CreditEat[];
  creditPayments?: CreditPayment[];
  productionRegisters: ProductionRegister[];
  wastageLogs: WastageLog[];
  momoTransfers: MomoTransfer[];
  // Both credit writes resolve the server's answer. A refused save must not
  // cost the cashier the name, item and amount they just typed — the till
  // clears the form only once the entry is actually on the books.
  onAddCreditEat: (e: CreditEat) => void | boolean | Promise<void | boolean>;
  onPayCreditEat: (id: string, amount: number, method?: DebtPaymentMethod) => void | boolean | Promise<void | boolean>;
  /** Collect against a sale rung as Credit / Book at the till. */
  onPayCredit?: (saleId: string, amount: number, method?: DebtPaymentMethod) => void | boolean | Promise<void | boolean>;
  // Wastage writes report the server's answer: a loss or tray count that was
  // refused must not be announced as logged, and a refused delete must not be
  // followed by the replacement row that was meant to replace it.
  onAddWastage: (w: WastageLog) => void | boolean | Promise<void | boolean>;
  onDeleteWastage: (id: string) => void | boolean | Promise<void | boolean>;
  onAddMomoTransfer: (t: MomoTransfer) => void | boolean | Promise<void | boolean>;
  onDeleteMomoTransfer: (id: string) => void | boolean | Promise<void | boolean>;
  // Money out decides what the drawer, the float and the owner get, so it is a
  // manager action. Without a manager session the form never opens, and a
  // refused save keeps the amounts instead of losing them.
  canManageMoneyOut?: boolean;
  /** Settings: a seller may claim money was handed to a named manager, who
   *  confirms it. Off by default, read by the server as well as this form. */
  cashierHandover?: boolean;
  onRequestManagerSignIn?: () => void;
  // The money-out list itself is manager-only: when it could not be loaded the
  // screen says so rather than showing an empty day as if nothing moved.
  moneyOutBlocked?: boolean;
  // Set when the close summary was refused for good. "Will send on the next
  // sync" is a promise a permanent 400/409 never keeps.
  closeSummaryError?: string;
  staffName?: string;
  shopName?: string;
  ownerName?: string;
  // The shop's own name for its credit book. Defaults to something neutral so
  // no screen hardcodes one business's name.
  creditBookName?: string;
  staff?: StaffMember[];
  eodCapital?: Record<string, number>;
  /** Close-day options this shop uses. */
  closeOn?: Record<CloseOption, boolean>;
  onSetEodCapital?: (category: string, value: number) => CapitalSaveResult | Promise<CapitalSaveResult>;
  formatCurrency: (val: number) => string;
  triggerToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  onBack?: () => void;
  lang?: unknown;
  onPrintClose?: (category?: string) => void;
  onReopenDay?: () => void | Promise<void>;
  // Fired after the local close record lands. Resolves with the filed
  // summary (same text the owner sees in-app), or null when it could not
  // be filed.
  onCloseDayFinished?: (close: {
    businessDate: string;
    branch: string;
    /** Physical shop/branch location, separate from the department in branch. */
    location?: string;
    /** Whole-shop closes list every affected department separately. */
    departments?: CloseSummaryDepartment[];
    cash: DayCashResult;
    closedByName: string;
  }) => Promise<{ id: string; body: string } | null>;
  // Commit tomorrow's production plan. Resolves with the saved server record
  // (priced from live recipes); the App turns its total into the ingredient
  // money so the kitchen never works from a stale typed guess.
  onCommitProductionPlan?: (plan: {
    businessDate: string;
    category: string;
    lines: Array<{ productId: string; batchQty: number }>;
    overrideTotal?: number | null;
    note?: string;
  }) => Promise<ProductionPlanRecord>;
  // Records that the cashier tapped "Send on WhatsApp" for a sent summary.
  onShareCloseSummary?: (id: string) => void | Promise<void>;
  ownerPhone?: string;
  closeSummaryAuto?: boolean;
  branch?: string;
  onSendClose?: (category?: string) => void;
  features?: Record<string, boolean>;
  // Close-time gating: unaccounted/momo flags wait for the shop's close.
  pastClose?: boolean;
  // Blind cashier close: the seller counts, moves and logs but never sees
  // totals (manager gets them on WhatsApp). Masks every money figure.
  blind?: boolean;
  /** A seller's phone has no buying prices, so nothing here may show one. */
  hideCost?: boolean;
  // Prompt a WhatsApp close summary to the owner after finishing (default on).
  notifyOwner?: boolean;
}

type TimeFilter = 'today' | 'week' | 'month' | 'all';

const HIST_FILTERS: { key: TimeFilter; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: '7 Days' },
  { key: 'month', label: 'This Month' },
  { key: 'all', label: 'All' },
];

const todayStr = () => todayLocalKey();

function formatDay(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (isNaN(d.getTime())) return iso;
  return formatDate(d);
}

// Compact money for chip sublabels: 5000 -> "5k".
function compactUGX(v: number): string {
  const n = Math.round(v || 0);
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
}

// One accountability flag card. Cash flags render inside Money, production
// flags inside Balance — each where it gets fixed. Shop-level ones stay up top.
function FlagCard({ f }: { f: TheftFlag }) {
  const crit = f.severity === 'critical';
  return (
    <div className={`rounded-2xl border p-4 flex items-start gap-3 ${crit ? 'bg-rose-950/30 border-rose-600/40' : 'bg-amber-950/25 border-amber-600/30'}`}>
      <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${crit ? 'text-rose-400' : 'text-amber-400'}`} />
      <div className="min-w-0">
        <p className={`text-xs font-black uppercase tracking-wider ${crit ? 'text-rose-300' : 'text-amber-300'}`}>
          {crit ? 'Flag — ' : 'Check — '}{f.title}
        </p>
        <p className="text-[11px] text-zinc-300 font-bold mt-1 leading-relaxed">{f.detail}</p>
      </div>
    </div>
  );
}

// Collapsible close-out section: the page used to render everything at once
// (summary, money map, balance, credit book, losses, money-out) as one
// endless scroll. Glance + balance open by default; the rest open themselves
// when the wizard jumps to them. Choice sticks per day + department.
// Which block of Close day actually holds each step. 'close-count' and
// 'close-balance' are both the stock balance section.
const STEP_SECTION: Record<string, 'glance' | 'balance' | 'credit' | 'losses' | 'money' | 'plan' | undefined> = {
  'close-count': 'balance',
  'close-balance': 'balance',
  'close-money': 'money',
  'close-glance': 'glance',
};

function CloseSection({ show = true, id, icon: Icon, title, hint, open, onToggle, action, children }: {
  show?: boolean;
  id?: string;
  icon: (props: { className?: string }) => React.ReactNode;
  title: React.ReactNode;
  hint: string;
  open: boolean;
  onToggle: () => void;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!show) return null;
  return (
    <section id={id} className="boss-card rounded-2xl overflow-hidden scroll-mt-20">
      <div className="flex items-center gap-2 px-4 py-3">
        <button onClick={onToggle} aria-expanded={open}
          className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer active:opacity-70 transition-opacity">
          <Icon className="w-4 h-4 text-gold-brand shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block text-xs font-black text-white uppercase tracking-widest">{title}</span>
            <span className="block text-[10px] text-zinc-500 font-bold truncate">{hint}</span>
          </span>
          <ChevronDown className={`w-4 h-4 text-zinc-500 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} />
        </button>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {open && <div className="px-4 pb-4 border-t border-white/5 pt-3">{children}</div>}
    </section>
  );
}

/** Two-tap delete, borrowed from Expenses: the first tap arms it, the second
 *  one acts, and it disarms itself after a few seconds. A 24px trash icon next
 *  to a figure like "UGX 200,000 → Owner" is one fat-finger tap from a hole in
 *  the day's money, and it used to say "Entry deleted" before the server was
 *  even asked. */
function useArmedDelete(timeoutMs = 4000) {
  const [armedId, setArmedId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arm = (id: string) => {
    if (timer.current) clearTimeout(timer.current);
    setArmedId(id);
    timer.current = setTimeout(() => setArmedId(null), timeoutMs);
  };
  const disarm = () => {
    if (timer.current) clearTimeout(timer.current);
    setArmedId(null);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return { armedId, arm, disarm };
}

export default function CategoryRegister({
  segments, products, sales, expenses = [], creditEats, creditPayments = [], productionRegisters, wastageLogs,
  momoTransfers,
  salesOpen = true, onAddCreditEat, onPayCreditEat, onPayCredit, phoneFor,
  onAddWastage, onDeleteWastage, onAddMomoTransfer, onDeleteMomoTransfer,
  canManageMoneyOut = true, cashierHandover = false, onRequestManagerSignIn, moneyOutBlocked = false, closeSummaryError = '',
  closeOn = closeOptions(undefined, undefined), staffName, shopName, eodCapital, onSetEodCapital, formatCurrency, triggerToast, onBack, lang,
  onPrintClose, onSendClose, onReopenDay, onCloseDayFinished, onShareCloseSummary, onCommitProductionPlan,
  ownerPhone = '', branch = '', pastClose = true, blind = false, hideCost = false, notifyOwner = true,
  staff = [], ownerName = '', creditBookName = 'Credit book', closeSummaryAuto = true,
}: CategoryRegisterProps) {
  // Whoever owns this shop, named by the owner in Settings. Never hardcoded —
  // every other business on this software must see their own name here.
  // Managers who can receive a handover and confirm it on their own phone.
  const managerList = staff.filter(m => m.active !== false && m.role === 'manager');
  const wastageDelete = useArmedDelete();
  const moneyOutDelete = useArmedDelete();
  const [handoffRecipient, setHandoffRecipient] = useState<{ id: string; name: string } | null>(null);
  // Masked money: blind closers see ••• everywhere except the inputs they
  // operate and the credit rows they must collect.
  const fmt = (v: number): string => (blind ? '•••' : formatCurrency(v));
  const [selected, setSelected] = useState<string>(() =>
    segments.includes('Eatery') ? 'Eatery' : (segments[0] || 'Eatery')
  );
  useEffect(() => {
    if (!segments.includes(selected)) setSelected(segments[0] || 'Eatery');
  }, [segments]);
  // Closing is scoped: one department's close only ever reads and writes that
  // department's totals. A whole-shop close has its own day record, summary
  // keys and retry state, so closing one area can never mark the shop closed
  // (or vice versa).
  const [closeScope, setCloseScopeState] = useState<'department' | 'shop'>(() => {
    try { return localStorage.getItem(`boss_pos_close_scope_${todayLocalKey()}`) === 'shop' ? 'shop' : 'department'; } catch { return 'department'; }
  });
  const setCloseScope = (scope: 'department' | 'shop') => {
    setCloseScopeState(scope);
    try { localStorage.setItem(`boss_pos_close_scope_${todayLocalKey()}`, scope); } catch {}
  };
  const scopeKey = closeScope === 'shop' ? '__shop' : selected;
  const closeBranch = closeScope === 'shop' ? '' : selected;

  const catProducts = useMemo(
    () => products.filter(p => p.category === selected),
    [products, selected]
  );
  const catCreditEats = useMemo(() => creditEats.filter(e => e.category === selected), [creditEats, selected]);
  const catProduction = useMemo(() => productionRegisters.filter(p => p.category === selected), [productionRegisters, selected]);
  const catWastage = useMemo(() => wastageLogs.filter(w => w.category === selected), [wastageLogs, selected]);

  // Daily production + the made-sold-lost balance only exist for categories
  // that MAKE goods fresh each morning (Eatery). Other categories sell
  // buy-resell stock or make-to-order jobs — but keep showing legacy rows if
  // any were logged before the gate, so no history silently disappears.
  const isDailyMake = isDailyMakeCategory(selected);
  const showProduction = isDailyMake || catProduction.length > 0;
  const workflowHint = CATEGORY_WORKFLOW_HINT[selected];

  // Close-the-day ritual ticks, kept per day + department so a refresh or a
  // shared till never loses the evening's progress.
  const [, setBump] = useState(0);
  const bump = () => setBump(b => b + 1);
  // Which single job the screen is showing (see openDetails).
  const [focusSection, setFocusSection] = useState('');
  const scrollToSection = (id: string) => {
    // On a one-job screen, a jump moves the screen to that job.
    setFocusSection(now => (now && now !== id ? id : now));
    // Checklist jumps also unfold the target — a closed card would look dead.
    const key = id === 'close-balance' ? 'balance' : id === 'close-losses' ? 'losses' : id === 'close-money' ? 'money' : id === 'close-glance' ? 'glance' : null;
    if (key) {
      setSecOpen(prev => {
        if (prev[key]) return prev;
        const next = { ...prev, [key]: true };
        try { localStorage.setItem(`boss_pos_closesec_${todayStr()}::${selected}`, JSON.stringify(next)); } catch {}
        return next;
      });
      // Let the unfold render before scrolling to it.
      setTimeout(() => { try { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch {} }, 60);
      return;
    }
    try { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch {}
  };

  // Which close-out cards are unfolded. Balance starts open (it is step 1);
  // glance is reference and starts folded. Reloaded per day + department.
  const secStoreKey = `boss_pos_closesec_${todayStr()}::${selected}`;
  // money: true — recording where the money went is the main job of this page,
  // not a footnote hidden behind a collapsed card.
  const [secOpen, setSecOpen] = useState<Record<string, boolean>>({ glance: false, balance: true, credit: false, losses: true, money: true, plan: false });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(secStoreKey) || '{}');
      setSecOpen({ glance: false, balance: true, credit: false, losses: true, money: true, plan: false, ...(saved && typeof saved === 'object' ? saved : {}) });
    } catch {}
  }, [secStoreKey]);
  const toggleSec = (k: string) => setSecOpen(prev => {
    const next = { ...prev, [k]: !prev[k] };
    try { localStorage.setItem(secStoreKey, JSON.stringify(next)); } catch {}
    return next;
  });
  // Senior layout switch: big table makes you want detail, compact list lets
  // you compare quickly. No correct default for everybody — give control.
  const [balanceCompact, setBalanceCompact] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_balance_compact') === '1'; } catch { return false; }
  });
  const toggleBalanceCompact = () => setBalanceCompact(prev => {
    const next = !prev;
    try { localStorage.setItem('boss_pos_balance_compact', next ? '1' : '0'); } catch {}
    return next;
  });

  const [showCreditForm, setShowCreditForm] = useState(false);
  const [creditName, setCreditName] = useState('');
  const [creditDate, setCreditDate] = useState(todayStr());
  const [creditItem, setCreditItem] = useState('');
  const [creditCustomItem, setCreditCustomItem] = useState('');
  const [creditQty, setCreditQty] = useState('1');
  const [creditPrice, setCreditPrice] = useState('');
  const [creditCap, setCreditCap] = useState('');

  // Per-customer credit caps (per device): warn/block before the book grows.
  // Stored as {lowercasedName: cap}; empty = unlimited.
  const owesFor = (name: string): number => {
    const n = name.trim().toLowerCase();
    if (!n) return 0;
    const book = creditEats.filter(e => !e.paid && (e.customerName || '').trim().toLowerCase() === n)
      .reduce((s, e) => s + Math.max(0, e.total - (e.paidAmount || 0)), 0);
    const till = openCreditSales(sales, creditPayments)
      .filter(r => r.customerName.trim().toLowerCase() === n)
      .reduce((s, r) => s + r.due, 0);
    return book + till;
  };

  const [showWasteForm, setShowWasteForm] = useState(false);
  const [wasteDate, setWasteDate] = useState(todayStr());
  const [wasteItem, setWasteItem] = useState('');
  const [wasteCustomItem, setWasteCustomItem] = useState('');
  const [wasteProductId, setWasteProductId] = useState<string | null>(null);
  const [wasteQty, setWasteQty] = useState('');
  const [wasteCost, setWasteCost] = useState('');
  const [wasteReason, setWasteReason] = useState<'remaining' | 'expired'>('remaining');

  const [histFilter, setHistFilter] = useState<TimeFilter>('today');
  const [wasteSearch, setWasteSearch] = useState('');
  const [balanceDate, setBalanceDate] = useState(todayStr());

  const timeRange = useMemo(() => {
    switch (histFilter) {
      case 'today': {
        const today = todayLocalKey();
        return { label: 'Today', filter: (d: string) => localDayKey(d) === today };
      }
      case 'week': {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - 7);
        return { label: 'Last 7 days', filter: (d: string) => new Date(d) >= cutoff };
      }
      case 'month': {
        const month = localMonthKey(new Date().toISOString());
        return { label: 'This month', filter: (d: string) => localMonthKey(d) === month };
      }
      default:
        return { label: 'All time', filter: () => true };
    }
  }, [histFilter]);

  // Staff-level counts: what each history window holds before you tap it.
  const wastageCounts = useMemo(() => {
    const today = todayLocalKey();
    const month = localMonthKey(new Date().toISOString());
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    let t = 0, w = 0, m = 0;
    for (const x of catWastage) {
      try {
        if (localDayKey(x.date) === today) t += 1;
        if (new Date(x.date) >= cutoff) w += 1;
        if (localMonthKey(x.date) === month) m += 1;
      } catch { /* ignore bad row */ }
    }
    return { today: t, week: w, month: m, all: catWastage.length };
  }, [catWastage]);

  const filteredWastage = useMemo(() => {
    const q = wasteSearch.trim().toLowerCase();
    return catWastage.filter(w => timeRange.filter(w.date) && (!q || w.item.toLowerCase().includes(q)));
  }, [catWastage, timeRange, wasteSearch]);

  // Net sale takings per category after order discounts, plus debt collections
  // as a separate money-in bucket. Collections are not revenue.
  const todayCollectedByCategory = useMemo(
    () => collectedByCategory(sales, products, todayLocalKey()),
    [sales, products],
  );
  const todayCollectionsByCategory = useMemo(
    () => collectionsByCategory(sales, products, creditPayments, creditEats, todayLocalKey()),
    [sales, products, creditPayments, creditEats],
  );

  // Today's date key shared by the money memos below.
  const todayStrKey = todayLocalKey();

  // Daily close-out: opening (auto-carried) + produced − sold − expired.
  // Eats are NEVER stocked — no on-hand column (live stockQty is polluted by
  // placeholder figures and misleads). A positive remainder auto-carries to
  // tomorrow unless logged expired — no manual carry tap needed. The optional
  // 'remaining' log below is just a tray-count audit (expected vs counted).
  // Negative means sales ate into earlier stock (covered from the tray).
  const balanceRows = useMemo(() => {
    const daySales = sales.filter(s => isLiveSale(s) && localDayKey(s.timestamp) === balanceDate);
    let openingMap: Map<string, number>;
    try {
      openingMap = openingForDay(products, productionRegisters, sales, wastageLogs, balanceDate);
    } catch {
      openingMap = new Map();
    }
    return catProducts.map(p => {
      const opening = openingMap.get(p.id) || 0;
      const made = catProduction.filter(x => x.productId === p.id && x.date === balanceDate)
        .reduce((s, x) => s + (x.qty || 0), 0);
      const lost = catWastage.filter(x => x.productId === p.id && x.date === balanceDate && x.reason !== 'remaining')
        .reduce((s, x) => s + (x.qty || 0), 0);
      const carried = catWastage.filter(x => x.productId === p.id && x.date === balanceDate && x.reason === 'remaining')
        .reduce((s, x) => s + (x.qty || 0), 0);
      const sold = flatMap(daySales, s => s.items)
        .filter(i => i.productId === p.id)
        .reduce((s, i) => s + (i.qty || 0), 0);
      const expected = Math.max(0, opening + made - sold - lost);
      // Authoritative carry: a confirmed tray count wins over the math.
      const recon = carried > 0 ? Math.round(carried * 1000) / 1000 : expected;
      const gap = Math.round((expected - carried) * 1000) / 1000;
      return { product: p, opening, made, sold, lost, carried, recon, expected, gap };
    }).filter(r => r.opening + r.made + r.sold + r.lost + r.carried > 0);
  }, [catProducts, catProduction, catWastage, sales, balanceDate, products, productionRegisters, wastageLogs]);

  const totalAutoCarry = useMemo(() => balanceRows.reduce((s, r) => s + Math.max(0, r.recon), 0), [balanceRows]);

  // Optional tray-count audit: logs a 'remaining' row confirming the counted
  // tray. Not required — leftover auto-carries anyway (see openingForDay).
  const carryRow = async (row: { product: Product; recon: number }) => {
    const qty = Math.round(row.recon);
    if (qty <= 0) return;
    // Recount REPLACES the old tray count. The delete has to be awaited: fired
    // and forgotten, a refused delete still let the new row through and two
    // "remaining" rows stacked — which is exactly what the gap math then read
    // as double stock.
    const stale = catWastage.filter(x => x.productId === row.product.id && x.date === balanceDate && x.reason === 'remaining');
    for (const old of stale) {
      const removed = await onDeleteWastage(old.id);
      if (removed === false) {
        triggerToast(`Could not replace yesterday's count for ${row.product.name} — try again`, 'error');
        return;
      }
    }
    // Awaited: the "→ tomorrow's opening" claim used to be printed for a write
    // the server refused, and carryAll then computed tomorrow's opening stock
    // from a number the books never had.
    const added = await onAddWastage({
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: balanceDate,
      item: row.product.name,
      category: selected,
      productId: row.product.id,
      qty,
      costEach: row.product.cost || 0,
      lossAmount: Math.round(qty * (row.product.cost || 0)),
      reason: 'remaining',
    });
    if (added === false) {
      triggerToast(`${qty} × ${row.product.name} was not carried over`, 'error');
      return false;
    }
    triggerToast(`${qty} × ${row.product.name} → tomorrow's opening`, 'success');
    return true;
  };
  const carryAll = async () => {
    const rows = balanceRows.filter(r => r.recon > 0);
    if (rows.length === 0) return;
    // No confirmation that says "this happens anyway". It carried on its own;
    // the dialog was only ever a tap between her and the close.
    setCarrying(true);
    try {
      let carried = 0;
      for (const row of rows) { if (await carryRow(row)) carried += 1; }
      // "Carried 9" when 12 were confirmed is how tomorrow's stock goes wrong
      // without anyone noticing.
      if (carried < rows.length) {
        triggerToast(`Carried ${carried} of ${rows.length} tray counts — the rest were refused`, 'error');
      } else if (rows.length) {
        triggerToast(`Carried ${rows.length} tray count${rows.length === 1 ? '' : 's'} to tomorrow`, 'success');
      }
    } finally {
      setCarrying(false);
    }
  };

  const [payId, setPayId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<DebtPaymentMethod>('Cash');
  const [payAmount, setPayAmount] = useState('');
  const [statementFor, setStatementFor] = useState<string | null>(null);

  const [showMomoForm, setShowMomoForm] = useState(false);
  const [savingMoneyOut, setSavingMoneyOut] = useState(false);
  const [savingCredit, setSavingCredit] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [savingWaste, setSavingWaste] = useState(false);
  const [momoAmount, setMomoAmount] = useState('');
  const [momoComment, setMomoComment] = useState('');
  // Mobile-money confirmation code. Only phone money has one, so it is asked
  // for on phone moves and never blocks cash to a person or the drawer.
  const [momoReference, setMomoReference] = useState('');
  const [momoDest, setMomoDest] = useState<'float' | 'cash' | 'owner' | 'manager' | 'bank'>('float');
  const [momoSentBy, setMomoSentBy] = useState(staffName || '');
  // Business date for the move (default today — a 00:10 close-out attributes
  // to the day just ended instead of leaking into the new day).
  const [momoDate, setMomoDate] = useState(todayStr());

  const activeItem = (list: string[], custom: string, picked: string) =>
    picked === '__custom' ? custom.trim() : (list.find(i => i === picked) || '');

  // ---- Credit book (named in Settings, never hardcoded here) ----
  const openCredits = catCreditEats.filter(e => !e.paid);
  const outstanding = openCredits.reduce((s, e) => s + (e.total - e.paidAmount), 0);
  // Sales rung as "Credit / Book" at the till. Shown for the whole shop in every
  // area: one basket can hold goods from several, and a debt must never be
  // missing because the wrong area was open.
  const creditSales = useMemo(() => openCreditSales(sales, creditPayments), [sales, creditPayments]);
  const creditSalesDue = creditSales.reduce((s, r) => s + r.due, 0);

  // Close ticks: the genuine closing sequence — business, leftovers, money,
  // cash count. Persisted per day + department. Tapping a row jumps there.
  const [closeTicks, setCloseTicks] = useState<Record<string, boolean>>({});
  const [showAllCloseSteps, setShowAllCloseSteps] = useState(false);
  useEffect(() => {
    try { setCloseTicks(JSON.parse(localStorage.getItem(`boss_pos_closeticks_${todayStr()}::${scopeKey}`) || '{}')); } catch { setCloseTicks({}); }
  }, [scopeKey]);
  const toggleTick = (k: string) => setCloseTicks(prev => {
    const next = { ...prev, [k]: !prev[k] };
    try { localStorage.setItem(`boss_pos_closeticks_${todayStr()}::${scopeKey}`, JSON.stringify(next)); } catch {}
    return next;
  });

  // Day-closed record: tonight's books snapshotted as the closing record.
  // Re-openable — a mistaken close never strands the shop.
  const closedStoreKey = `boss_pos_dayclosed_${todayStr()}::${scopeKey}`;
  const [dayClosedAt, setDayClosedAt] = useState<string | null>(null);
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(closedStoreKey) || 'null');
      setDayClosedAt(raw?.at || null);
    } catch { setDayClosedAt(null); }
  }, [closedStoreKey]);
  const summarySentKey = `boss_pos_close_summary_${todayStr()}::${scopeKey}`;
  const [summarySentId, setSummarySentId] = useState<string | null>(() => {
    try { return localStorage.getItem(summarySentKey); } catch { return null; }
  });
  const [sentSummaryBody, setSentSummaryBody] = useState<string>(() => {
    try { return localStorage.getItem(`${summarySentKey}:body`) || ''; } catch { return ''; }
  });
  useEffect(() => {
    try {
      setSummarySentId(localStorage.getItem(summarySentKey));
      setSentSummaryBody(localStorage.getItem(`${summarySentKey}:body`) || '');
    } catch {
      setSummarySentId(null);
      setSentSummaryBody('');
    }
  }, [summarySentKey]);
  const finishCloseDay = async (confirmed = false) => {
    // Closing is LOCAL to this phone and scoped: a department close names only
    // that department, while a whole-shop close closes every department here.
    // Neither locks the server or any other phone. The question names what is
    // unfinished because a variance or unassigned money is the real risk.
    const outstanding: string[] = [];
    if (closeScope === 'shop') {
      const uncounted = segments.filter(cat => (countedByCat[cat] ?? null) == null);
      if (uncounted.length > 0) {
        outstanding.push(uncounted.length === segments.length
          ? 'no department drawer has been counted'
          : `${uncounted.length} department${uncounted.length === 1 ? '' : 's'} not counted (${uncounted.join(', ')})`);
      }
    } else if (countedSelected == null) {
      outstanding.push('the drawer has not been counted');
    }
    if (activeCash.unassigned > 0.5) {
      outstanding.push(`${fmt(activeCash.unassigned)} has not been assigned to float, owner or a manager`);
    }
    if (activeCash.variance && Math.abs(activeCash.variance) > 0.5) {
      outstanding.push(`the drawer is ${activeCash.variance > 0 ? 'over' : 'short'} by ${fmt(Math.abs(activeCash.variance))}`);
    }
    const scopeCopy = closeScope === 'shop'
      ? 'This closes the whole shop for today on this phone only. It does not lock the server or other areas.'
      : `This closes ${selected} for today on this phone only. It does not lock the server or other departments.`;
    if (!confirmed && !(await confirmDialog({
      title: 'Close the day?',
      message: `${outstanding.length ? `${outstanding.join('. ')}. ` : ''}${scopeCopy} A manager has to reopen it on this phone.`,
      confirmLabel: 'Close the day',
      danger: outstanding.length > 0,
    }))) return;
    const rec = {
      at: new Date().toISOString(),
      by: staffName || '',
      collected: activeCash.collected,
      moved: activeCash.movedOut,
      scope: closeScope,
      branch: closeBranch,
    };
    try { localStorage.setItem(closedStoreKey, JSON.stringify(rec)); } catch {}
    setDayClosedAt(rec.at);
    triggerToast(`Day closed — ${closeScope === 'shop' ? 'whole shop' : selected} finished`, 'success');
    // The owner summary goes out automatically unless the owner turned it
    // off. It is idempotent per day + department (or whole shop), so a
    // double-tap or a retry can never file it twice.
    if (onCloseDayFinished && closeSummaryAuto !== false && !blind) {
      try {
        const sent = await onCloseDayFinished({
          businessDate: todayStr(),
          branch: closeBranch,
          location: branch || undefined,
          departments: closeScope === 'shop' ? shopDepartments : undefined,
          cash: activeCash,
          closedByName: staffName || '',
        });
        if (sent) {
          try {
            localStorage.setItem(summarySentKey, sent.id);
            localStorage.setItem(`${summarySentKey}:body`, sent.body);
          } catch {}
          setSummarySentId(sent.id);
          setSentSummaryBody(sent.body);
          triggerToast('Close summary sent to the owner', 'success');
        }
      } catch {
        triggerToast('Day is closed — the owner summary will send on the next sync', 'info');
      }
    }
  };
  const shareSentSummary = async () => {
    if (!summarySentId) return;
    const url = ownerPhone && sentSummaryBody
      ? supplierWhatsAppUrl(ownerPhone, sentSummaryBody)
      : null;
    if (!url) {
      triggerToast('Add the owner number in Settings first', 'error');
      return;
    }
    window.open(url, '_blank', 'noopener');
    try { await onShareCloseSummary?.(summarySentId); } catch {}
    triggerToast('Opening WhatsApp with the close summary', 'success');
  };
  // Reopening a day is a manager decision, and the local record is only cleared
  // once the SERVER has reopened it. Clearing first left the till believing the
  // day was open while the server still refused every write to it.
  const reopenDay = async () => {
    if (!canManageMoneyOut) {
      triggerToast('Only a manager can reopen a day — sign in with your staff PIN', 'error');
      onRequestManagerSignIn?.();
      return;
    }
    setReopening(true);
    try {
      if (onReopenDay) await onReopenDay();
    } catch (err) {
      triggerToast(`Day not reopened — ${err instanceof Error ? err.message.slice(0, 80) : 'try again'}`, 'error');
      return;
    } finally {
      setReopening(false);
    }
    try { localStorage.removeItem(closedStoreKey); } catch {}
    setDayClosedAt(null);
    triggerToast('Day reopened — books are open again', 'success');
  };
  const [showCloseHelp, setShowCloseHelp] = useState(false);

  const handleSubmitCredit = async () => {
    const item = activeItem(catProducts.map(p => p.name), creditCustomItem, creditItem);
    const name = creditName.trim();
    if (!name) { triggerToast('Enter customer name', 'error'); return; }
    if (!item) { triggerToast('Select the item taken', 'error'); return; }
    const qty = Math.max(1, parseInt(creditQty, 10) || 1);
    const unitPrice = Math.max(0, parseFloat(creditPrice) || 0);
    if (unitPrice <= 0) { triggerToast('Enter the unit price', 'error'); return; }
    const newTotal = Math.round(qty * unitPrice);
    // CapGate: save/refresh this customer's cap, then block-or-override.
    const capTyped = Math.max(0, Math.round(parseFloat(creditCap) || 0));
    if (capTyped > 0) {
      saveCap(name, capTyped);
    }
    const cap = capTyped > 0 ? capTyped : capFor(name);
    const alreadyOwes = owesFor(name);
    if (cap > 0 && alreadyOwes + newTotal > cap) {
      const ok = await confirmDialog({
        title: 'Over credit cap',
        message: `${name} owes ${fmt(alreadyOwes)} of a ${fmt(cap)} cap. This adds ${fmt(newTotal)} (total ${fmt(alreadyOwes + newTotal)}).\n\nLend anyway = lend • Cancel = stop and collect first.`,
        confirmLabel: 'Lend anyway',
        danger: true,
      });
      if (!ok) { triggerToast('Stopped — collect old debt first', 'info'); return; }
    }
    setSavingCredit(true);
    let saved: void | boolean;
    try {
      saved = await onAddCreditEat({
        id: `ce-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        customerName: name,
        date: creditDate,
        item,
        category: selected,
        qty,
        unitPrice,
        total: Math.round(qty * unitPrice),
        paidAmount: 0,
        paid: false,
      });
    } finally {
      setSavingCredit(false);
    }
    // A refusal keeps everything typed: this is money the shop is owed, and
    // re-typing a name, an item and an amount is how debts get lost.
    if (saved === false) return;
    triggerToast(`Added to ${creditBookName}`, 'success');
    setCreditName(''); setCreditItem(''); setCreditCustomItem(''); setCreditQty('1'); setCreditPrice(''); setCreditCap('');
    setShowCreditForm(false);
  };

  // Both kinds of debt, in one shape, so one payment sheet serves them.
  const payable = [
    ...openCredits.map(c => ({ kind: 'book' as const, id: c.id, customerName: c.customerName, what: `${c.qty}× ${c.item}`, due: c.total - c.paidAmount })),
    ...creditSales.map(r => ({ kind: 'sale' as const, id: r.sale.id, customerName: r.customerName, what: `Sale ${r.sale.orderNumber}`, due: r.due })),
  ];
  const startPay = (id: string, due: number) => { setPayId(id); setPayMethod('Cash'); setPayAmount(String(due)); };

  const handlePay = async () => {
    if (!payId) return;
    const rec = payable.find(c => c.id === payId);
    const amt = parseFloat(payAmount);
    if (!rec) return;
    if (isNaN(amt) || amt <= 0) { triggerToast('Enter a valid amount', 'error'); return; }
    const remaining = rec.due;
    if (amt > remaining) { triggerToast(`Only ${fmt(remaining)} is outstanding`, 'error'); return; }
    setSavingCredit(true);
    let saved: void | boolean;
    try {
      saved = rec.kind === 'sale'
        ? (onPayCredit ? await onPayCredit(rec.id, amt, payMethod) : false)
        : await onPayCreditEat(rec.id, amt, payMethod);
    } finally {
      setSavingCredit(false);
    }
    // Same rule: a refused payment keeps the amount on screen.
    if (saved === false) return;
    // The handler already toasted, and only it can say "recorded" versus
    // "saved on this phone — it will sync". Toasting again here is what told
    // the cashier a queued collection had reached the server.
    setPayId(null); setPayAmount('');
  };

  // ---- Wastage: expired is a true loss; remaining carries to tomorrow ----
  const todayWastage = catWastage.filter(w => w.date === todayStr() && w.reason !== 'remaining').reduce((s, w) => s + w.lossAmount, 0);
  const todayLossCount = catWastage.filter(w => w.date === todayStr()).length;

  // ---- Money Out (Mobile Money / Owner / Float for tomorrow) ----
  const collectedToday = todayCollectedByCategory[selected] || 0;
  const todayMoneyOut = momoTransfers
    .filter(t => t.category === selected && localDayKey(t.createdAt) === todayStr());
  const sentToday = todayMoneyOut.reduce((s, t) => s + t.amount, 0);
  const floatOutToday = todayMoneyOut.filter(t => (t.to || 'float') === 'float').reduce((s, t) => s + t.amount, 0);
  const cashOutToday = todayMoneyOut.filter(t => (t.to || 'float') === 'cash').reduce((s, t) => s + t.amount, 0);
  const ownerOutToday = todayMoneyOut.filter(t => (t.to || 'float') === 'owner').reduce((s, t) => s + t.amount, 0);
  const bankOutToday = todayMoneyOut.filter(t => t.to === 'bank').reduce((s, t) => s + t.amount, 0);
  const catMomoTransfers = momoTransfers.filter(t => t.category === selected);
  const pastTransfers = catMomoTransfers
    .filter(t => localDayKey(t.createdAt) !== todayStr())
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 50);



  // Daily capital kept for this department; profit to send = collected − capital.
  const todayKey = todayLocalKey();
  const capForSelected = eodCapital && eodCapital[selected] ? Number(eodCapital[selected]) : getClosingCapital(todayKey, selected, eodCapital);

  // Smart drawer equation: opening (yesterday's capital carried forward) +
  // collected − drawer expenses − moved out − closing = unaccounted (FLAG).
  // Tender + phone-money buckets, hoisted above every equation that reads
  // them (reading earlier is a TDZ crash — seen live on the Close page).
  const tenderToday = useMemo(() => tenderByCategory(sales, products, todayStrKey), [sales, products, todayStrKey]);
  const momoExpToday = useMemo(() => momoExpensesByCategory(expenses, todayStrKey), [expenses, todayStrKey]);
  const drawerExpensesToday = useMemo(() => {
    // Close day's own moves are left out, so finishing does not reshuffle the spending.
    const earlier = moneyOutByCategory(momoTransfers.filter((m) => m.comment !== 'Close day'), todayKey);
    return withGeneralSpend(drawerExpensesByCategory(expenses, todayKey), segments.map((cat) => {
      const m = earlier[cat];
      return {
        name: cat,
        room: getOpeningCapital(todayKey, cat, eodCapital) + (tenderToday[cat]?.cash || 0)
          + (todayCollectionsByCategory[cat]?.cash || 0)
          - (m ? m.float + m.cash + m.owner + m.manager + m.bank : 0),
      };
    }));
  }, [expenses, todayKey, segments, momoTransfers, eodCapital, tenderToday, todayCollectionsByCategory]);
  const phoneOpening = useMemo(
    () => openingPhoneFor(sales, products, momoTransfers, expenses, todayKey),
    [sales, products, momoTransfers, expenses, todayKey],
  );
  // Physical drawer count per department. Counted cash is the only proof that
  // the money is really there, so it feeds the equation (and the variance) as
  // state instead of being re-read from localStorage during render.
  const [showIdleAreas, setShowIdleAreas] = useState(false);
  const [countedByCat, setCountedByCat] = useState<Record<string, number | null>>(() => {
    const out: Record<string, number | null> = {};
    const day = todayLocalKey();
    for (const cat of segments) {
      let value: number | null = null;
      try {
        const raw = localStorage.getItem(`boss_pos_counted_${day}_${cat}`);
        const parsed = raw == null || raw === '' ? null : parseFloat(raw);
        if (parsed != null && Number.isFinite(parsed) && parsed >= 0) value = Math.round(parsed);
      } catch {}
      out[cat] = value;
    }
    return out;
  });
  const [countSavedAt, setCountSavedAt] = useState<Record<string, string | null>>(() => {
    const out: Record<string, string | null> = {};
    const day = todayLocalKey();
    for (const cat of segments) {
      try { out[cat] = localStorage.getItem(`boss_pos_counted_at_${day}_${cat}`); } catch { out[cat] = null; }
    }
    return out;
  });
  const setCounted = (cat: string, value: number | null) => {
    const at = value == null ? null : new Date().toISOString();
    setCountedByCat(prev => ({ ...prev, [cat]: value }));
    setCountSavedAt(prev => ({ ...prev, [cat]: at }));
    try {
      const key = `boss_pos_counted_${todayLocalKey()}_${cat}`;
      const atKey = `boss_pos_counted_at_${todayLocalKey()}_${cat}`;
      if (value == null) {
        localStorage.removeItem(key);
        localStorage.removeItem(atKey);
      } else {
        localStorage.setItem(key, String(value));
        if (at) localStorage.setItem(atKey, at);
      }
    } catch {}
  };
  const countedSelected = countedByCat[selected] ?? null;

  const smartCash = useMemo(() => computeDayCash({
    category: selected,
    dayKey: todayKey,
    openingCapital: getOpeningCapital(todayKey, selected, eodCapital),
    closingCapital: capForSelected,
    collected: collectedToday,
    phoneCollected: (tenderToday[selected] || { cash: 0, momo: 0 }).momo,
    collectionsCash: (todayCollectionsByCategory[selected] || { cash: 0, momo: 0 }).cash,
    collectionsMomo: (todayCollectionsByCategory[selected] || { cash: 0, momo: 0 }).momo,
    drawerExpenses: drawerExpensesToday[selected] || 0,
    floatOut: floatOutToday,
    cashOut: cashOutToday,
    ownerOut: ownerOutToday,
    bankOut: bankOutToday,
    countedCash: countedSelected,
  }), [selected, todayKey, eodCapital, capForSelected, collectedToday, todayCollectionsByCategory, drawerExpensesToday, floatOutToday, cashOutToday, ownerOutToday, bankOutToday, tenderToday, countedSelected]);

  const summaryRetried = useRef('');
  // Shop-wide reconciliation on ONE basis, so the headline figures add up:
  // expectedInDrawer = assigned + unassigned, always.
  const shopCash = useMemo(() => {
    const moves = moneyOutByCategory(momoTransfers, todayKey);
    let cashSales = 0, phoneSales = 0, opening = 0, expenses = 0;
    let expected = 0, assigned = 0, unassigned = 0, counted = 0, countedCount = 0;
    let collectionsCash = 0, collectionsMomo = 0, floatOut = 0, cashOut = 0, ownerOut = 0, managerOut = 0, bankOut = 0, closingCapital = 0;
    for (const cat of segments) {
      const m = moves[cat] || { float: 0, cash: 0, owner: 0, manager: 0, bank: 0 };
      const r = computeDayCash({
        category: cat,
        dayKey: todayKey,
        openingCapital: getOpeningCapital(todayKey, cat, eodCapital),
        closingCapital: getClosingCapital(todayKey, cat, eodCapital),
        collected: todayCollectedByCategory[cat] || 0,
        phoneCollected: (tenderToday[cat] || { cash: 0, momo: 0 }).momo,
        collectionsCash: (todayCollectionsByCategory[cat] || { cash: 0, momo: 0 }).cash,
        collectionsMomo: (todayCollectionsByCategory[cat] || { cash: 0, momo: 0 }).momo,
        drawerExpenses: drawerExpensesToday[cat] || 0,
        floatOut: m.float, cashOut: m.cash, ownerOut: m.owner, managerOut: m.manager || 0, bankOut: m.bank || 0,
        countedCash: countedByCat[cat] ?? null,
      });
      cashSales += r.cashSales;
      phoneSales += r.phoneCollected || 0;
      opening += r.openingCapital;
      expenses += r.drawerExpenses;
      expected += r.expectedInDrawer;
      assigned += r.assigned;
      unassigned += r.unassigned;
      collectionsCash += r.collectionsCash || 0;
      collectionsMomo += r.collectionsMomo || 0;
      floatOut += r.floatOut || 0; cashOut += r.cashOut || 0; ownerOut += r.ownerOut || 0; managerOut += r.managerOut || 0; bankOut += r.bankOut || 0;
      closingCapital += r.closingCapital || 0;
      const c = countedByCat[cat];
      if (c != null) { counted += c; countedCount += 1; }
    }
    const allCounted = countedCount > 0 && countedCount === segments.length;
    return {
      cashSales, phoneSales, opening, expenses, expected, assigned, unassigned,
      collectionsCash, collectionsMomo, floatOut, cashOut, ownerOut, managerOut, bankOut, closingCapital,
      tookToday: cashSales + phoneSales,
      counted: allCounted ? counted : null,
      variance: allCounted ? counted - expected : null,
    };
  }, [segments, momoTransfers, todayKey, eodCapital, todayCollectedByCategory, todayCollectionsByCategory, tenderToday, drawerExpensesToday, countedByCat]);

  // Per-department lines for a whole-shop summary, computed on the same basis
  // as shopCash so the parts always add up to the whole.
  const shopDepartments: CloseSummaryDepartment[] = useMemo(() => segments.map(cat => {
    const m = moneyOutByCategory(momoTransfers, todayKey)[cat] || { float: 0, cash: 0, owner: 0, manager: 0, bank: 0 };
    const r = computeDayCash({
      category: cat, dayKey: todayKey,
      openingCapital: getOpeningCapital(todayKey, cat, eodCapital),
      closingCapital: getClosingCapital(todayKey, cat, eodCapital),
      collected: todayCollectedByCategory[cat] || 0,
      phoneCollected: (tenderToday[cat] || { cash: 0, momo: 0 }).momo,
      collectionsCash: (todayCollectionsByCategory[cat] || { cash: 0, momo: 0 }).cash,
      collectionsMomo: (todayCollectionsByCategory[cat] || { cash: 0, momo: 0 }).momo,
      drawerExpenses: drawerExpensesToday[cat] || 0,
      floatOut: m.float, cashOut: m.cash, ownerOut: m.owner, managerOut: m.manager || 0, bankOut: m.bank || 0,
      countedCash: countedByCat[cat] ?? null,
    });
    const coll = todayCollectionsByCategory[cat] || { cash: 0, momo: 0 };
    return {
      category: cat,
      tookToday: todayCollectedByCategory[cat] || 0,
      debtCollected: (coll.cash || 0) + (coll.momo || 0),
      expectedInDrawer: r.expectedInDrawer,
      unassigned: r.unassigned,
      counted: countedByCat[cat] ?? null,
      variance: r.variance,
    };
  }), [segments, momoTransfers, todayKey, eodCapital, todayCollectedByCategory, todayCollectionsByCategory, tenderToday, drawerExpensesToday, countedByCat]);

  // The cash basis the close act uses: this department, or the whole shop.
  const activeCash: DayCashResult = useMemo(() => closeScope === 'shop'
    ? computeDayCash({
        category: '__shop', dayKey: todayKey,
        openingCapital: shopCash.opening, closingCapital: shopCash.closingCapital,
        collected: segments.reduce((s, c) => s + (todayCollectedByCategory[c] || 0), 0),
        phoneCollected: shopCash.phoneSales,
        collectionsCash: shopCash.collectionsCash, collectionsMomo: shopCash.collectionsMomo,
        drawerExpenses: shopCash.expenses,
        floatOut: shopCash.floatOut, cashOut: shopCash.cashOut, ownerOut: shopCash.ownerOut, managerOut: shopCash.managerOut, bankOut: shopCash.bankOut,
        countedCash: shopCash.counted,
      })
    : smartCash,
  [closeScope, todayKey, shopCash, smartCash, segments, todayCollectedByCategory]);

  // A close that filed locally while offline leaves no server summary. The
  // card below promises "will send on the next sync" — this effect is what
  // makes that true: revisiting a closed day with no filed summary retries
  // the send once per visit, on the same scope it was closed under. Server
  // idempotency keeps it to one record.
  useEffect(() => {
    if (!dayClosedAt || summarySentId) return;
    if (!onCloseDayFinished || closeSummaryAuto === false || blind) return;
    if (summaryRetried.current === summarySentKey) return;
    summaryRetried.current = summarySentKey;
    void onCloseDayFinished({
      businessDate: todayStr(),
      branch: closeBranch,
      location: branch || undefined,
      departments: closeScope === 'shop' ? shopDepartments : undefined,
      cash: activeCash,
      closedByName: staffName || '',
    }).then(sent => {
      if (!sent) return;
      try {
        localStorage.setItem(summarySentKey, sent.id);
        localStorage.setItem(`${summarySentKey}:body`, sent.body);
      } catch {}
      setSummarySentId(sent.id);
      setSentSummaryBody(sent.body);
      triggerToast('Close summary sent to the owner', 'success');
    }).catch(() => {});
  }, [dayClosedAt, summarySentId, summarySentKey, onCloseDayFinished, closeSummaryAuto, blind, closeBranch, closeScope, activeCash, shopDepartments, branch, staffName]);

  // ---- Plan tomorrow: what the kitchen will make, priced from the recipes.
  // The derived total becomes tomorrow's ingredient money on commit — the
  // number is worked out, not typed. Only the kitchen departments plan.
  const planKitchen = selected === 'Eatery' || selected === 'Drinks';
  const tomorrowKey = shiftDayKey(todayStrKey, 1);
  const plannable = planKitchen ? plannableProducts(products, selected) : [];
  const [planQty, setPlanQty] = useState<Record<string, number>>({});
  const [planTouched, setPlanTouched] = useState(false);
  const [planOverride, setPlanOverride] = useState('');
  const [planNote, setPlanNote] = useState('');
  const [tomorrowPlan, setTomorrowPlan] = useState<ProductionPlanRecord | null>(null);
  const [planSaving, setPlanSaving] = useState(false);
  useEffect(() => {
    let live = true;
    setTomorrowPlan(null);
    setPlanQty({});
    setPlanTouched(false);
    setPlanOverride('');
    setPlanNote('');
    if (!planKitchen) return;
    productionPlanApi.get(tomorrowKey, selected, branch)
      .then(rows => { if (live) setTomorrowPlan(rows[0] || null); })
      .catch(() => {});
    return () => { live = false; };
  }, [selected, todayStrKey, tomorrowKey, planKitchen, branch]);
  const planSoldToday = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of balanceRows) map[r.product.id] = r.sold;
    return map;
  }, [balanceRows]);
  const copyTodaySalesToPlan = () => {
    const next: Record<string, number> = {};
    for (const prod of plannable) {
      const sold = Math.max(0, Math.round(planSoldToday[prod.id] || 0));
      if (sold > 0) next[prod.id] = sold;
    }
    setPlanQty(next);
    setPlanTouched(true);
  };
  const planOverrideValue = planOverride.trim() === '' ? null : Math.max(0, Math.round(parseFloat(planOverride) || 0));
  const planPreview = useMemo(() => buildProductionPlan(
    products,
    plannable.map(prod => ({ productId: prod.id, batchQty: planQty[prod.id] || 0 })).filter(e => e.batchQty > 0),
    { businessDate: tomorrowKey, category: selected, override: planOverrideValue },
  ), [products, plannable, planQty, tomorrowKey, selected, planOverrideValue]);
  const planShortfall = Math.max(0, Math.round(planPreview.totalCost - smartCash.expectedInDrawer));
  const commitPlan = async () => {
    if (!onCommitProductionPlan) return;
    if (planPreview.lines.length === 0 && planOverrideValue == null) {
      triggerToast('Add at least one batch — or type an override amount', 'error');
      return;
    }
    setPlanSaving(true);
    try {
      const saved = await onCommitProductionPlan({
        businessDate: tomorrowKey,
        category: selected,
        lines: planPreview.lines.map(l => ({ productId: l.productId, batchQty: l.batchQty })),
        overrideTotal: planOverrideValue,
        note: planNote.trim(),
      });
      setTomorrowPlan(saved);
      setPlanTouched(false);
      triggerToast(`Tomorrow's ingredient money: ${formatCurrency(saved.total)}`, 'success');
    } catch {
      triggerToast('Could not save the plan — try again', 'error');
    } finally {
      setPlanSaving(false);
    }
  };

  // Theft flags for ALL departments (once per day → bell, not spam).
  const theftFlags = useMemo(() => buildTheftFlags({
    dayKey: todayKey,
    categories: segments,
    collected: todayCollectedByCategory,
    drawerExpenses: drawerExpensesToday,
    moneyOut: moneyOutByCategory(momoTransfers, todayKey),
    eodCapital,
    sales,
    products,
    production: productionRegisters,
    wastage: wastageLogs,
    voidCount: (() => { try { return voidsOnDay(todayKey); } catch { return 0; } })(),
    pastClose,
    transfers: momoTransfers,
    momoExpenses: momoExpToday,
    collections: todayCollectionsByCategory,
  }), [todayKey, segments, todayCollectedByCategory, todayCollectionsByCategory, drawerExpensesToday, momoTransfers, eodCapital, sales, products, productionRegisters, wastageLogs, pastClose, momoExpToday]);

  useEffect(() => {
    // Blind tills never see flags — the manager gets them on WhatsApp.
    if (blind) return;
    for (const f of theftFlags.slice(0, 4)) {
      try {
        pushNotice(
          f.kind === 'unaccounted' ? 'unaccounted' : f.kind === 'no-production' ? 'no-production' : f.kind === 'momo' ? 'momo' : 'shrinkage',
          f.title,
          f.detail,
          `theft:${todayKey}:${f.kind}:${f.title}`.slice(0, 120),
          {
            action:
              f.kind === 'no-production'
                ? { label: 'Log batch', tab: 'sales' }
                : { label: 'Open Close day', tab: 'registers' },
          },
        );
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey, theftFlags.length, blind]);

  // Per-department view of today's money, for the reconciliation table.
  const todayMoneyOutByCat = useMemo(() => {
    const map: { [cat: string]: { float: number; cash: number; owner: number; bank: number } } = {};
    momoTransfers.forEach(t => {
      if (localDayKey(t.createdAt) !== todayStr()) return;
      const d = map[t.category] || (map[t.category] = { float: 0, cash: 0, owner: 0, bank: 0 });
      if (t.to === 'cash') d.cash += t.amount;
      else if (t.to === 'owner' || t.to === 'manager') d.owner += t.amount;
      else if (t.to === 'bank') d.bank += t.amount;
      else d.float += t.amount;
    });
    return map;
  }, [momoTransfers]);

  // Tender + phone-money buckets live above (see hoist note); bucket math:
  const bucketFor = (cat: string): { drawer: number; phone: number } => {
    const opening = getOpeningCapital(todayKey, cat, eodCapital);
    const t = tenderToday[cat] || { cash: 0, momo: 0 };
    const drawerExp = drawerExpensesToday[cat] || 0;
    const m = todayMoneyOutByCat[cat] || { float: 0, cash: 0, owner: 0, bank: 0 };
    const moved = m.float + m.cash + m.owner + m.bank;
    return {
      drawer: opening + t.cash - drawerExp - moved,
      phone: (phoneOpening.get(cat) || 0) + t.momo + m.float - (momoExpToday[cat] || 0),
    };
  };
  // Cumulative handoffs across loaded history: what the owner has received
  // in total, and what sits banked. Totals, not today-flows.
  // Owner AND manager: both are money handed to a person, and the per-department
  // table below already puts them in the same column. Counting only 'owner'
  // made every handover invisible in this total.
  const ownerTotal = useMemo(() => momoTransfers
    .filter(t => { const d = t.to || 'float'; return d === 'owner' || d === 'manager'; })
    .reduce((s, t) => s + (t.amount || 0), 0), [momoTransfers]);
  const managerTotal = useMemo(() => momoTransfers
    .filter(t => t.to === 'manager')
    .reduce((s, t) => s + (t.amount || 0), 0), [momoTransfers]);
  const bankTotal = useMemo(() => momoTransfers.filter(t => t.to === 'bank').reduce((s, t) => s + (t.amount || 0), 0), [momoTransfers]);
  // A seller, with the setting on, sees ONE destination instead of five. Five
  // buttons where one is permitted is how a form teaches someone to guess.
  // One icon style, one neutral color — active carries meaning via border,
  // never five competing hues/emoji on one row.
  const MONEY_DEST_ALL = [
    { key: 'float' as const, label: 'Phone float', Icon: Smartphone, hint: 'Put on the business mobile-money line (MTN/Airtel) — this is what pays expenses and utilities' },
    { key: 'cash' as const, label: 'Kept in drawer', Icon: Wallet, hint: 'Stays in the drawer as capital for tomorrow’s production — usually Eatery or Drinks' },
    { key: 'owner' as const, label: 'Cash to owner', Icon: Crown, hint: `Cash handed to the business owner${ownerName ? ` (${ownerName})` : ''} — they confirm receipt on their phone` },
    { key: 'manager' as const, label: 'Cash to manager', Icon: Users, hint: 'Cash handed to a named manager — they confirm receipt on their phone' },
    { key: 'bank' as const, label: 'Bank', Icon: Landmark, hint: 'Deposited to the bank account — out of drawer and phone' },
  ];
  const MONEY_DEST = (!canManageMoneyOut && cashierHandover)
    ? MONEY_DEST_ALL.filter(d => d.key === 'manager')
    : MONEY_DEST_ALL.filter(d => closeOn[d.key === 'cash' ? 'keep' : d.key]);

  useEffect(() => {
    if (MONEY_DEST.length && !MONEY_DEST.some(d => d.key === momoDest)) setMomoDest(MONEY_DEST[0].key);
  }, [MONEY_DEST, momoDest]);

  const handleSubmitMomo = async () => {
    const amt = Math.round(parseFloat(momoAmount) || 0);
    if (amt <= 0) { triggerToast('Enter the amount you moved', 'error'); return; }
    // One door for a seller, and only one: claiming that the money went to a
    // NAMED manager, who then confirms receipt from their own phone. That is a
    // claim, not a movement, and it is what lets a shop close with no manager in
    // the building. Float, owner and bank stay manager-only.
    const isHandoverClaim = !canManageMoneyOut && cashierHandover && momoDest === 'manager';
    if (!canManageMoneyOut && !isHandoverClaim) {
      triggerToast('Moving money out is a manager action — sign in with your manager PIN', 'error');
      onRequestManagerSignIn?.();
      return;
    }
    // Handing money to a person (not to float/cash/bank) needs a named human,
    // otherwise there is nobody to send the receipt request to.
    const handsToPerson = momoDest === 'owner' || momoDest === 'manager';
    if (momoDest === 'manager' && !handoffRecipient) {
      triggerToast('Choose which manager received the money', 'error');
      return;
    }
    const dest = MONEY_DEST.find(d => d.key === momoDest)?.label || 'recorded';
    const recipientName = momoDest === 'manager'
      ? handoffRecipient?.name || ''
      : ownerName || 'the owner';
    // The form keeps its values until the server confirms. A refused save
    // (manager sign-in, closed day, no signal) must not cost the cashier the
    // amount they just typed.
    setSavingMoneyOut(true);
    let saved: void | boolean;
    try {
      saved = await onAddMomoTransfer({
        id: `mt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category: selected,
        amount: amt,
        comment: momoComment.trim(),
        createdAt: middayStamp(momoDate),
        to: momoDest,
        ...(momoReference.trim() ? { reference: momoReference.trim().slice(0, 120) } : {}),
        sentBy: momoSentBy.trim() || staffName || '',
        ...(momoDest === 'manager' && handoffRecipient
          ? { recipientId: handoffRecipient.id, recipientName: handoffRecipient.name, recipientRole: 'manager' as const }
          : {}),
        ...(momoDest === 'owner'
          ? { recipientName: ownerName || 'Owner', recipientRole: 'owner' as const }
          : {}),
      });
    } finally {
      setSavingMoneyOut(false);
    }
    if (saved === false) return;
    const backdated = momoDate !== todayStr();
    triggerToast(
      handsToPerson
        ? `${formatCurrency(amt)} → ${recipientName}. Waiting for them to confirm receipt.`
        : `Confirmed: ${formatCurrency(amt)} ${dest}${backdated ? ` (for ${momoDate})` : ''}`,
      'success',
    );
    setMomoAmount('');
    setMomoComment('');
    setMomoReference('');
    setMomoDate(todayStr());
    setHandoffRecipient(null);
    setShowMomoForm(false);
  };

  const handleSubmitWastage = async () => {
    const item = activeItem(catProducts.map(p => p.name), wasteCustomItem, wasteItem);
    if (!item) { triggerToast('Select the item', 'error'); return; }
    const qty = parseInt(wasteQty, 10) || 0;
    if (qty <= 0) { triggerToast('Enter how many', 'error'); return; }
    const cost = parseFloat(wasteCost) || 0;
    const costFromServer = hideCost && !!wasteProductId;
    if (cost <= 0 && !costFromServer) { triggerToast('Enter the cost price each', 'error'); return; }
    setSavingWaste(true);
    let saved: void | boolean;
    try {
      saved = await onAddWastage({
        id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: wasteDate,
        item,
        category: selected,
        productId: wasteProductId || undefined,
        qty,
        costEach: cost,
        lossAmount: Math.round(qty * cost),
        reason: wasteReason,
      });
    } finally {
      setSavingWaste(false);
    }
    // "Loss logged" used to fire before the server agreed, then the entry was
    // rolled back with "Failed to save loss" — the classic reported-it-and-it-
    // vanished. The form keeps what was typed until the loss is really on the
    // books, and the reason is named.
    if (saved === false) return;
    triggerToast(wasteReason === 'remaining' ? `Carried to tomorrow — not a loss` : 'Loss logged', 'success');
    setWasteItem(''); setWasteCustomItem(''); setWasteProductId(null); setWasteQty(''); setWasteCost('');
    setShowWasteForm(false);
  };

  const selectOnChange = (value: string, custom: (v: string) => void, picked: (v: string) => void, price: (v: string) => void, setProductId: (v: string | null) => void, atCost = false) => {
    picked(value);
    if (value === '__custom') {
      custom('');
      price('');
      setProductId(null);
    } else {
      const prod = catProducts.find(p => p.name === value);
      setProductId(prod ? prod.id : null);
      if (prod) price(String((atCost && prod.cost) || prod.price || prod.cost || ''));
    }
  };

  // The close is four things in order. Listing them as four ticks with a bar
  // made her read a status display to find out what to do, so the steps are
  // computed here and the screen leads with the one that is next.
  const closeSteps = useMemo(() => {
    const cashDone = countedSelected != null;
    const moneyDone = shopCash.unassigned <= 0.5;
    return [
      { key: 'cash', label: 'Count the drawer', hint: cashDone
        ? `Counted ${fmt(countedSelected as number)}${smartCash.variance ? ` · ${smartCash.variance > 0 ? '+' : '−'}${fmt(Math.abs(smartCash.variance))}` : ' · matches'}`
        : `Expected ${fmt(smartCash.expectedInDrawer)}`, target: 'close-count', auto: cashDone },
      { key: 'money', label: 'Decide tonight’s money', hint: moneyDone
        ? 'All assigned'
        : `${fmt(shopCash.unassigned)} not yet assigned`, target: 'close-money', auto: moneyDone },
      ...(showProduction ? [{ key: 'leftovers', label: 'Check leftovers & losses', hint: `${balanceRows.length} lines • ${totalAutoCarry} auto-carry`, target: 'close-balance', auto: false }] : []),
      { key: 'business', label: 'Check today’s business', hint: `${fmt(collectedToday)} sold • ${openCredits.length} debt${openCredits.length !== 1 ? 's' : ''} open`, target: 'close-glance', auto: false },
    ] as Array<{ key: string; label: string; hint: string; target: string; auto: boolean }>;
  }, [countedSelected, shopCash.unassigned, smartCash, showProduction, balanceRows.length, totalAutoCarry, collectedToday, openCredits.length, fmt]);
  const stepDone = (k: string, auto?: boolean) => (auto ? true : !!closeTicks[k]);
  const nextStep = useMemo(() => closeSteps.find(s => !stepDone(s.key, s.auto)) || null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [closeSteps, closeTicks]);

  // Item 9: only the current step's block is open. Four full screens of close
  // is four chances to lose your place; the rest stay one line each, tappable.
  useEffect(() => {
    const target = nextStep?.target;
    if (!target) return;
    const key = STEP_SECTION[target];
    if (!key) return;
    setSecOpen(prev => {
      // Everything else folds away. She reads one thing at a time and cannot
      // lose her place four screens down.
      const next = { ...prev };
      let changed = false;
      (Object.keys(next) as Array<keyof typeof next>).forEach(k => {
        if (k !== key && next[k]) { next[k] = false; changed = true; }
      });
      if (!next[key]) { next[key] = true; changed = true; }
      if (!changed) return prev;
      try { localStorage.setItem(secStoreKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }, [nextStep?.target, secStoreKey]);

  // The simple close: record the count, the float and where the rest went,
  // then close the whole shop once those figures have reached this screen.
  const [showDetails, setShowDetails] = useState(false);
  const [finishing, setFinishing] = useState(false);
  useEffect(() => {
    if (!finishing) return;
    setFinishing(false);
    void finishCloseDay(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishing]);
  const movedToday = (name: string) => {
    const m = moneyOutByCategory(momoTransfers, todayKey)[name];
    return m ? m.float + m.cash + m.owner + m.manager + m.bank : 0;
  };
  // The whole shop, or one department when the owner picked it.
  const [simpleArea, setSimpleArea] = useState('');
  const areaNames = closeOn.areas ? shopDepartments.filter((d) => d.expectedInDrawer > 0 || d.tookToday > 0).map((d) => d.category) : [];
  const inArea = shopDepartments.filter((d) => !simpleArea || d.category === simpleArea);
  const drawerLines = inArea.map((d) => ({ name: d.category, drawer: Math.max(0, d.expectedInDrawer - movedToday(d.category)) }));
  const total = (pick: (name: string) => number) => inArea.reduce((a, d) => a + pick(d.category), 0);
  const phoneIn = total((c) => (tenderToday[c] || { momo: 0 }).momo);
  const soldIn = total((c) => todayCollectedByCategory[c] || 0);
  const places: MoneyPlace[] = canManageMoneyOut
    ? (['owner', 'float', 'bank', 'manager'] as const).filter((p) => closeOn[p])
    : cashierHandover && closeOn.manager ? ['manager'] : [];
  const finishSimple = async (counted: number, keep: number, moves: Move[], managerId: string) => {
    const parts = splitClose(drawerLines, counted, keep);
    for (const part of parts) {
      // The count is taken before money leaves, so what already left is added back.
      setCounted(part.name, part.counted + movedToday(part.name));
      // Pin what this morning started with: tonight's float must not replace it.
      try {
        setClosingCapital(prevDayKey(todayKey), part.name, getOpeningCapital(todayKey, part.name, eodCapital));
        setClosingCapital(todayKey, part.name, part.keep);
      } catch {}
      onSetEodCapital?.(part.name, part.keep);
    }
    const manager = (staff || []).find((p) => p.id === managerId);
    for (const move of allocateMoves(parts, moves)) {
      const saved = await onAddMomoTransfer({
        id: `mt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category: move.name, amount: move.amount, comment: 'Close day', createdAt: middayStamp(todayStr()), to: move.to, sentBy: staffName || '',
        ...(move.to === 'owner' ? { recipientName: ownerName || 'Owner', recipientRole: 'owner' as const } : {}),
        ...(move.to === 'manager' && manager ? { recipientId: manager.id, recipientName: manager.name, recipientRole: 'manager' as const } : {}),
      });
      if (saved === false) return false;
    }
    setCloseScope(simpleArea ? 'department' : 'shop');
    if (simpleArea) setSelected(simpleArea);
    setFinishing(true);
    return true;
  };
  // A job button shows just its own section, not the whole long page.
  const [showDebts, setShowDebts] = useState(false);
  const openDetails = (section: string) => {
    setFocusSection(section);
    setShowDetails(true);
    if (section === 'close-plan') setSecOpen(prev => ({ ...prev, plan: true }));
    if (section === 'close-summary') setSecOpen(prev => ({ ...prev, glance: true }));
    setTimeout(() => scrollToSection(section), 50);
  };

  if (!showDetails) {
    return (
      <SimpleClose
        lang={lang}
        soldToday={soldIn} onPhone={phoneIn}
        shouldHave={drawerLines.reduce((a, l) => a + l.drawer, 0)}
        startOfDay={total((c) => getOpeningCapital(todayKey, c, eodCapital))} cashSales={Math.max(0, soldIn - phoneIn)}
        debtsPaid={total((c) => todayCollectionsByCategory[c]?.cash || 0)}
        spent={total((c) => drawerExpensesToday[c] || 0)}
        debtsPaidPhone={total((c) => todayCollectionsByCategory[c]?.momo || 0)}
        difference={inArea.length > 0 && inArea.every((d) => d.variance != null) ? inArea.reduce((a, d) => a + (d.variance || 0), 0) : null}
        movedEarlier={total(movedToday)}
        canKeep={closeOn.keep}
        areas={areaNames} area={simpleArea}
        onArea={(name) => { setSimpleArea(name); setCloseScope(name ? 'department' : 'shop'); if (name) setSelected(name); }}
        places={places} ownerName={ownerName || ''}
        managers={(staff || []).filter((p) => p.role === 'manager' && p.active !== false && p.name !== staffName)}
        blind={blind} closedAt={dayClosedAt}
        formatCurrency={formatCurrency} onFinish={finishSimple} onDetails={() => openDetails('close-summary')}
        jobs={[
          ...(closeOn.losses ? [{ label: pick(lang, 'Leftovers & spoilt', 'Ebisigadde n’ebyonoonese'), open: () => openDetails('close-losses') }] : []),
          ...(closeOn.stock && showProduction ? [{ label: pick(lang, 'Check stock', 'Kebera sitoko'), open: () => openDetails('close-balance') }] : []),
          ...(closeOn.plan ? [{ label: pick(lang, 'Plan tomorrow', 'Teekateeka enkya'), open: () => openDetails('close-plan') }] : []),
          ...(closeOn.credit && !salesOpen ? [{ label: pick(lang, 'Debts', 'Amabanja'), open: () => setShowDebts(true) }] : []),
          { label: pick(lang, 'Money moved', 'Ssente eziggiddwamu'), open: () => openDetails('close-money') },
          { label: pick(lang, 'Money summary', 'Ebya ssente'), open: () => openDetails('close-summary') },
          ...(onPrintClose ? [{ label: pick(lang, 'Print', 'Kuba ku lupapula'), open: () => onPrintClose(simpleArea || undefined) }] : []),
        ]}
        onShare={summarySentId ? () => void shareSentSummary() : notifyOwner && onSendClose ? () => onSendClose(simpleArea || undefined) : undefined}
        onReopen={() => void reopenDay()}>
        <CloseDayFloor sales={sales} dayKey={todayKey} branch={branch} fmt={fmt} />
        {showDebts && (
          <DebtsSheet
            lang={lang} title={creditBookName} hideTotal={blind} formatCurrency={fmt} phoneFor={phoneFor} triggerToast={triggerToast}
            sales={sales} creditPayments={creditPayments} creditEats={creditEats}
            onAddCreditEat={onAddCreditEat} onPayCreditEat={onPayCreditEat} onPayCredit={onPayCredit}
            areas={segments} area={simpleArea || selected} onClose={() => setShowDebts(false)}
          />
        )}
      </SimpleClose>
    );
  }

  return (
    <div id="close-details" className="space-y-6 max-w-5xl mx-auto">
      {focusSection && (
        <style>{`#close-details > :not(#${focusSection}):not([data-keep]):not(.fixed):not(style)${focusSection === 'close-summary' ? ':not(#close-glance)' : ''} { display: none; }`}</style>
      )}
      <div data-keep className="flex flex-wrap gap-2">
        <button onClick={() => { setShowDetails(false); setFocusSection(''); }} className="h-10 px-4 rounded-xl border border-white/10 text-sm font-bold text-zinc-200 cursor-pointer">← Back</button>
        {onBack && (
          <button onClick={onBack} aria-label="Back to reports" className="h-10 px-4 rounded-xl border border-white/10 text-sm font-bold text-zinc-200 cursor-pointer flex items-center gap-1.5">
            <ArrowRightLeft className="w-4 h-4" aria-hidden="true" /> Reports
          </button>
        )}
      </div>
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-amber-950/40 border border-amber-800/40 flex items-center justify-center">
          <LayoutGrid className="w-5 h-5 text-amber-400" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-black text-white uppercase tracking-tight font-display">{t(lang, 'closeDayCta')}</h2>
          <p className="text-xs text-zinc-500 font-bold tabular-nums truncate">
            {segments.length} area{segments.length === 1 ? '' : 's'} • {shopCash.unassigned > 0.5 ? `${fmt(shopCash.unassigned)} to assign` : 'all assigned'}{shopCash.variance != null && Math.abs(shopCash.variance) > 0.5 ? ` • ${shopCash.variance > 0 ? '+' : '−'}${fmt(Math.abs(shopCash.variance))} diff` : shopCash.variance == null ? ' • not counted yet' : ' • counted ✓'}
          </p>
        </div>
      </div>
      <BeginnerTip tipKey="close-day" text="Close day = count the drawer, decide where tonight's money goes, then finish. Do it every evening." />
      {/* One row to pick the part of the business: busy ones first, quiet ones
          behind a count. */}
      {(() => {
        const ordered = [...segments].sort((a, b) => (todayCollectedByCategory[b] || 0) - (todayCollectedByCategory[a] || 0));
        const active = ordered.filter(cat => (todayCollectedByCategory[cat] || 0) > 0);
        const idle = ordered.filter(cat => (todayCollectedByCategory[cat] || 0) <= 0);
        const shown = active.length === 0 ? ordered : showIdleAreas ? [...active, ...idle] : ordered.filter(cat => active.includes(cat) || cat === selected);
        const hidden = ordered.length - shown.length;
        return (
          <div data-keep>
            <p className="text-[11px] font-black text-zinc-400 uppercase tracking-widest mb-2">Part of the business</p>
            <div className="flex flex-wrap gap-2">
              {shown.map(cat => {
                const sold = todayCollectedByCategory[cat] || 0;
                return (
                  <button key={cat} onClick={() => setSelected(cat)} aria-pressed={selected === cat}
                    className={`h-11 px-4 rounded-2xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                      selected === cat
                        ? 'bg-gold-brand border-gold-brand text-black'
                        : 'bg-[#141414] border-white/5 text-zinc-400 hover:text-zinc-200'
                    }`}>
                    {cat}{sold > 0 && <span className="opacity-60"> • {compactUGX(sold)}</span>}
                  </button>
                );
              })}
              {hidden > 0 && (
                <button onClick={() => setShowIdleAreas(true)}
                  className="h-11 px-4 rounded-2xl text-xs font-black uppercase tracking-wider border border-dashed border-white/10 text-zinc-500 hover:text-zinc-300 cursor-pointer whitespace-nowrap">
                  + {hidden} quiet today
                </button>
              )}
            </div>
          </div>
        );
      })()}
      {!isDailyMake && workflowHint && (
        <p className="text-[11px] text-zinc-500 font-bold -mt-3">{workflowHint}</p>
      )}

      {/* The closing sequence, in the order the work actually happens:
          count → decide the money → check stock → review the day.
          Count and money tick themselves from real state, so the counter
          rewards progress instead of nagging. */}
      {(() => {
        const steps = closeSteps;
        const isDone = (s: { key: string; auto?: boolean }) => (s.auto ? true : !!closeTicks[s.key]);
        const done = steps.filter(isDone).length;
        return (
          <section id="close-steps" className="boss-card p-4 rounded-2xl border border-gold-brand/20 scroll-mt-20">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-black text-white uppercase tracking-widest font-display">Close the day — {closeScope === 'shop' ? 'whole shop' : selected}</h3>
              <button onClick={() => setShowAllCloseSteps(v => !v)} aria-expanded={showAllCloseSteps}
                className="text-[10px] font-black uppercase tracking-wider text-zinc-500 hover:text-gold-brand cursor-pointer shrink-0">
                {showAllCloseSteps ? 'Just the next one' : `All ${steps.length} steps`}
              </button>
            </div>
            {segments.length > 1 && (
              <div className="flex gap-1.5 mb-3" role="group" aria-label="Close scope">
                <button onClick={() => setCloseScope('department')} aria-pressed={closeScope === 'department'}
                  className={`flex-1 h-10 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer ${closeScope === 'department' ? 'bg-gold-brand border-gold-brand text-black' : 'bg-[#0A0A0A] border-white/10 text-zinc-400'}`}>
                  This department
                </button>
                <button onClick={() => setCloseScope('shop')} aria-pressed={closeScope === 'shop'}
                  className={`flex-1 h-10 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer ${closeScope === 'shop' ? 'bg-gold-brand border-gold-brand text-black' : 'bg-[#0A0A0A] border-white/10 text-zinc-400'}`}>
                  Whole shop
                </button>
              </div>
            )}
            {/* One instruction, not four ticks and a bar. A status display does
                not tell her what to do; this does. */}
            {nextStep ? (
              <button onClick={() => scrollToSection(nextStep.target)} data-testid="close-next"
                className="w-full text-left bg-gold-brand/10 border border-gold-brand/40 rounded-xl px-3 py-2.5 active:scale-[0.99] transition-all cursor-pointer">
                <span className="block text-[10px] font-black text-gold-brand uppercase tracking-widest">Do this next</span>
                <span className="block text-sm font-black text-white uppercase tracking-wide mt-0.5">{nextStep.label}</span>
                <span className="block text-[11px] text-zinc-400 font-semibold mt-0.5">{nextStep.hint}</span>
              </button>
            ) : (
              <div className="rounded-xl border border-emerald-600/40 bg-emerald-950/25 px-3 py-2.5">
                <span className="block text-[10px] font-black text-emerald-300 uppercase tracking-widest">All done</span>
                <span className="block text-xs text-emerald-200/90 font-semibold mt-0.5">Every step is finished. Send the summary below.</span>
              </div>
            )}
            {showAllCloseSteps && (
            <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden mt-3 mb-3">
              <div className="h-full bg-gold-brand transition-all" style={{ width: `${Math.round((done / steps.length) * 100)}%` }} />
            </div>
            )}
            {showAllCloseSteps && <div className="space-y-1.5 mt-3">
              {steps.map((s, i) => (
                <div key={s.key} className="flex items-center gap-2">
                  {s.auto ? (
                    <span aria-hidden="true"
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${isDone(s) ? 'bg-gold-brand border-gold-brand text-black' : 'bg-[#0A0A0A] border-white/10 text-transparent'}`}>
                      <Check className="w-4 h-4" />
                    </span>
                  ) : (
                    <button onClick={() => toggleTick(s.key)} aria-label={`Mark ${s.label} done`}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-all active:scale-90 cursor-pointer ${
                        closeTicks[s.key] ? 'bg-gold-brand border-gold-brand text-black' : 'bg-[#0A0A0A] border-white/10 text-transparent'
                      }`}>
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                  <button onClick={() => scrollToSection(s.target)}
                    className="flex-1 min-w-0 text-left bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 rounded-xl px-3 py-2 transition-all cursor-pointer">
                    <span className="text-xs font-black text-zinc-100 uppercase tracking-wider">{i + 1}. {s.label}</span>
                    <span className="block text-[10px] text-zinc-500 font-bold mt-0.5">{s.hint} — tap to jump</span>
                  </button>
                </div>
              ))}
            </div>}
            <div className="mt-3">
              {dayClosedAt ? (
                <div className="rounded-xl border border-emerald-600/40 bg-emerald-950/25 px-3 py-2.5">
                  <p className="text-xs font-black text-emerald-300 uppercase tracking-wider">
                    Day closed ✓ {formatTime(dayClosedAt)} — tonight's records are locked as the closing record.
                  </p>
                  {summarySentId ? (
                    <div className="mt-2 flex items-center gap-2">
                      <p className="text-[10px] font-black text-emerald-300 uppercase tracking-wider flex-1">
                        ✓ Owner summary sent
                      </p>
                      <button onClick={shareSentSummary}
                        className="h-9 px-3 bg-emerald-600/20 border border-emerald-600/40 text-emerald-300 rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-emerald-600/30 active:scale-95 transition-all cursor-pointer">
                        WhatsApp it
                      </button>
                    </div>
                  ) : (
                    <p className={`mt-1.5 text-[10px] font-bold uppercase ${closeSummaryError ? 'text-rose-300' : 'text-zinc-500'}`}>
                      {closeSummaryError
                        ? `Owner summary NOT sent — ${closeSummaryError}. The counted drawer is still on this phone: send it by hand or reopen the day.`
                        : 'Owner summary not sent yet — it goes out on the next sync.'}
                    </p>
                  )}
                  <button onClick={reopenDay} disabled={reopening}
                    className="mt-1.5 text-[10px] font-black text-zinc-500 uppercase tracking-wider hover:text-zinc-300 cursor-pointer disabled:opacity-60">
                    {reopening ? 'Reopening\u2026' : 'Reopen day'}
                  </button>
                </div>
              ) : (
                <>
                  <button onClick={() => void finishCloseDay()}
                    className="w-full h-12 bg-gold-brand text-black rounded-xl text-sm font-black uppercase tracking-widest hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer font-display">
                    Close day
                  </button>
                  <div className="flex gap-2 mt-2">
                    {onPrintClose && (
                      <button onClick={() => onPrintClose(closeScope === 'shop' ? undefined : selected)}
                        className="flex-1 h-11 bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-xl text-xs font-black uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                        Print close (PDF)
                      </button>
                    )}
                    {notifyOwner && onSendClose && (
                      <button onClick={() => onSendClose(closeScope === 'shop' ? undefined : selected)}
                        className={`flex-1 h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 hover:bg-emerald-950/60 ${collectedToday > sentToday ? 'animate-pulse' : ''}`}>
                        WhatsApp owner
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>
        );
      })()}


      {/* One reconciliation, one basis. Every figure below adds up:
          expected in drawer = assigned + not yet assigned. Nothing here is
          called "unaccounted" — money in the drawer is where it belongs. */}
      {(() => {
        const { tookToday, cashSales, phoneSales, opening, expenses, expected, assigned, unassigned, counted, variance } = shopCash;
        const hasVariance = variance != null && Math.abs(variance) > 0.5;
        const tone = hasVariance ? 'rose' : unassigned > 0.5 ? 'amber' : 'emerald';
        const shell = tone === 'rose'
          ? 'bg-rose-950/30 border-rose-600/40'
          : tone === 'amber'
            ? 'bg-amber-950/25 border-amber-600/30'
            : 'bg-emerald-950/25 border-emerald-600/30';
        // Money type scale: the figure you act on is 20px+, supporting rows
        // 16px, labels 11px. Never all-equal — all-equal reads as noise.
        const Row = ({ label, sub, value, hero, strong, tone: rowTone }: { label: string; sub?: string; value: string; hero?: boolean; strong?: boolean; tone?: 'amber' | 'emerald' | 'rose' }) => (
          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className={`font-black uppercase tracking-wider ${hero ? 'text-[13px] text-white' : strong ? 'text-xs text-zinc-200' : 'text-[11px] text-zinc-400'}`}>{label}</p>
              {sub && <p className="text-[10px] font-bold text-zinc-500 mt-0.5">{sub}</p>}
            </div>
            <p className={`font-black tabular-nums shrink-0 ${hero ? 'text-xl sm:text-2xl' : strong ? 'text-lg' : 'text-base'} ${rowTone === 'amber' ? 'text-amber-300' : rowTone === 'rose' ? 'text-rose-300' : rowTone === 'emerald' ? 'text-emerald-300' : strong ? 'text-white' : 'text-zinc-200'}`}>
              {value}
            </p>
          </div>
        );
        return (
          <section className={`rounded-2xl border p-4 space-y-3 ${shell}`} id="close-summary" aria-label="Today's money, reconciled">
            <Row label="Expected in drawer" value={fmt(expected)} hero />
            <Row
                label="Not yet assigned"
                sub={unassigned > 0.5 ? 'decide: keep, send, or bank' : undefined}
                value={unassigned > 0.5 ? fmt(unassigned) : '✓'}
                hero
                tone={unassigned > 0.5 ? 'amber' : 'emerald'}
              />
            <Row
                label="Difference"
                value={variance == null ? '—' : variance === 0 ? '✓ 0' : `${variance > 0 ? '+' : '−'}${fmt(Math.abs(variance))}`}
                tone={hasVariance ? 'rose' : variance === 0 ? 'emerald' : undefined}
              />
            <details>
              <summary className="text-[10px] font-black text-zinc-500 uppercase tracking-wider cursor-pointer hover:text-zinc-300">How? • took {fmt(tookToday)}</summary>
              <div className="pt-2 space-y-1.5 border-t border-white/5 mt-2">
                <Row label="Took today" sub={`cash ${fmt(cashSales)} · phone ${fmt(phoneSales)}`} value={fmt(tookToday)} />
                <Row label="Opening float" value={fmt(opening)} />
                {expenses > 0 && <Row label="− Drawer expenses" value={`−${fmt(expenses)}`} />}
                <Row label="Assigned" sub="moved out + kept for tomorrow" value={fmt(assigned)} />
                <Row label="Counted" value={counted == null ? '—' : fmt(counted)} />
              </div>
            </details>
            {(unassigned > 0.5 || variance == null) && (
              <button onClick={() => scrollToSection(variance == null ? 'close-count' : 'close-money')}
                className="w-full h-11 rounded-xl bg-gold-brand text-black text-xs font-black uppercase tracking-wider hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer">
                {variance == null ? 'Count the drawer' : 'Decide tonight’s money'}
              </button>
            )}
          </section>
        );
      })()}

      {/* Flags live beneath their sections now (cash → Money, production →
          Balance); shop-level ones stay here. Managers only. */}
      <CloseDayFloor sales={sales} dayKey={todayKey} branch={branch} fmt={fmt} />

      {(() => {
        const top = theftFlags.filter(f => f.kind !== 'unaccounted' && f.kind !== 'no-production' && f.kind !== 'momo').slice(0, 4);
        if (top.length === 0 || blind) return null;
        return (
          <section className="space-y-2">
            {top.map((f, i) => <FlagCard key={`${f.kind}-${i}`} f={f} />)}
          </section>
        );
      })()}

      {/* Step 1: count the drawer. The equation is shown, not hidden — the
          arithmetic is the whole point of the page. */}
      <section id="close-count" className={`boss-card p-4 rounded-2xl border ${
        smartCash.status === 'variance' ? 'border-rose-600/50'
        : smartCash.status === 'balanced' ? 'border-emerald-800/40'
        : 'border-gold-brand/30'}`}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-xs font-black text-white uppercase tracking-widest">
            Count the drawer — {selected}
          </h3>
          <span className="text-[9px] font-black uppercase text-zinc-500">Step 1</span>
        </div>
        {(() => {
          const expected = smartCash.expectedInDrawer;
          const variance = smartCash.variance;
          const tender = tenderToday[selected] || { cash: 0, momo: 0 };
          return (
            <>
              <div className="bg-black/30 rounded-xl p-3 space-y-1.5 text-[11px] font-bold tabular-nums">
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 uppercase">Opening float (yesterday kept)</span>
                  <span className="text-zinc-200">{fmt(smartCash.openingCapital)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 uppercase">Cash sales today</span>
                  <span className="text-zinc-200">{fmt(smartCash.cashSales)}</span>
                </div>
                {smartCash.drawerExpenses > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500 uppercase">Drawer expenses</span>
                    <span className="text-zinc-200">−{fmt(smartCash.drawerExpenses)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 pt-1.5 border-t border-white/5">
                  <span className="text-zinc-300 uppercase font-black">Expected in drawer</span>
                  <span className="text-white font-black text-sm">{fmt(expected)}</span>
                </div>
              </div>
              {tender.momo > 0 && (
                <p className="text-[10px] font-bold text-zinc-500 uppercase mt-1.5">
                  Phone sales {fmt(tender.momo)} are not in the drawer — never count them here.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 text-center mt-3">
                <div className="bg-black/30 rounded-xl p-2.5">
                  <label htmlFor="tour-counted-drawer" className="text-[9px] font-bold text-zinc-500 uppercase block">
                    {t(lang, 'countedDrawer')}
                  </label>
                  <input type="number" min="0" inputMode="numeric"
                    id="tour-counted-drawer"
                    value={countedSelected == null ? '' : String(countedSelected)}
                    placeholder="—"
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') { setCounted(selected, null); return; }
                      const n = parseFloat(raw);
                      if (Number.isFinite(n) && n >= 0) setCounted(selected, Math.round(n));
                    }}
                    className="mt-1 w-full bg-zinc-900 border border-zinc-800 text-gold-brand rounded-lg h-11 px-2 text-base font-black tabular-nums focus:border-gold-brand outline-none text-center" />
                  {countSavedAt[selected] && (
                    <p className="text-[9px] text-zinc-500 font-bold mt-1">Saved {formatTime(countSavedAt[selected] as string)}</p>
                  )}
                </div>
                <div className="bg-black/30 rounded-xl p-2.5">
                  <p className="text-[9px] font-bold text-zinc-500 uppercase">Difference</p>
                  <p className={`text-base font-black tabular-nums mt-1 ${
                    variance == null ? 'text-zinc-600' : variance === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {variance == null ? '—' : variance === 0 ? '✓ 0' : `${variance > 0 ? '+' : '−'}${fmt(Math.abs(variance))}`}
                  </p>
                </div>
              </div>
              <p className={`text-[11px] font-bold uppercase mt-2 ${
                blind ? 'text-zinc-500'
                : smartCash.status === 'variance' ? 'text-rose-300'
                : smartCash.status === 'balanced' ? 'text-emerald-300'
                : 'text-amber-300'}`}>
                {blind ? 'Noted — the manager sees the rest.' : smartCash.message}
              </p>
              <button onClick={async () => {
                  const raw = await promptDialog({ title: 'Recount opening', message: `Recount opening cash for ${selected} (yesterday's capital)?`, defaultValue: String(blind ? '' : smartCash.openingCapital), inputMode: 'numeric', placeholder: '0', confirmLabel: 'Recount' });
                  if (raw === null) return;
                  const v = Math.max(0, Math.round(parseFloat(raw) || 0));
                  try { setClosingCapital(prevDayKey(todayKey), selected, v); } catch {}
                  setCounted(selected, null);
                  bump();
                  triggerToast(`Opening recounted: ${formatCurrency(v)}`, 'success');
                }}
                title="Tap to recount yesterday's closing (today's opening)"
                className="mt-2 text-[10px] font-black text-zinc-500 uppercase tracking-wider hover:text-gold-brand cursor-pointer">
                {t(lang, 'opening')} ✎ recount
              </button>
            </>
          );
        })()}
      </section>

      {/* ============ 3. MONEY OUT — mobile money / owner / float ============ */}
      <CloseSection id="close-money" icon={Smartphone} title="Money moved"
        hint="Where today's money went"
        open={secOpen.money} onToggle={() => toggleSec('money')}
        action={
          <button onClick={() => {
            // Moving money is a manager decision (it decides what the drawer
            // and the owner get). A till-only session is sent to sign in as a
            // manager instead of being allowed to start a form that will be
            // refused at save time.
            if (!canManageMoneyOut) {
              triggerToast('Moving money out is a manager action — sign in with your manager PIN', 'error');
              onRequestManagerSignIn?.();
              return;
            }
            setShowMomoForm(v => !v);
          }} id="tour-record-money"
            className={`flex items-center gap-1.5 text-[11px] rounded-xl px-3.5 h-11 font-black uppercase tracking-wider transition-all active:scale-95 touch-target ${
              showMomoForm
                ? 'bg-zinc-900 border border-zinc-800 text-zinc-300'
                : 'bg-cyan-500 hover:bg-cyan-400 text-black shadow-lg shadow-cyan-500/20'
            }`}>
            <Plus className="w-4 h-4" /> {showMomoForm ? 'Cancel' : 'Record Money Out'}
          </button>
        }>

        {!canManageMoneyOut && (
          <div className="bg-amber-950/25 border border-amber-800/40 rounded-xl px-3 py-2.5 mb-3 flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-amber-300 uppercase leading-snug min-w-0">
              Money moved is manager-only — sign in with a manager account to record it
            </p>
            <button onClick={() => onRequestManagerSignIn?.()}
              className="shrink-0 h-10 px-3 bg-amber-500 hover:bg-amber-400 text-black rounded-xl text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer">
              Sign in
            </button>
          </div>
        )}
        {moneyOutBlocked && (
          <p className="text-[11px] font-bold text-amber-300/90 bg-amber-950/20 border border-amber-800/30 rounded-xl px-3 py-2 mb-3 leading-snug">
            Today’s money-out list could not be loaded on this session, so it may be incomplete. Sign in as a manager to see and record it.
          </p>
        )}

        <p className="text-[11px] text-zinc-400 font-bold uppercase mb-3">Where did the money go?</p>
        {!blind && (() => {
          // Never hide money that still needs assigning. If there are more than
          // three, they share one line -- but every department's figure is
          // named, because the flags are built per department.
          const moneyFlags = theftFlags.filter(f => f.kind === 'unaccounted' || f.kind === 'momo');
          if (!moneyFlags.length) return null;
          return (
            <>
              {moneyFlags.slice(0, 3).map((f, i) => (
                <div key={`m-${i}`} className="mb-2"><FlagCard f={f} /></div>
              ))}
              {moneyFlags.length > 3 && (
                <details className="mb-2">
                  <summary className="text-[10px] font-black uppercase tracking-wider text-amber-300 cursor-pointer">
                    {moneyFlags.length - 3} more still to assign — tap to see every department
                  </summary>
                  <div className="mt-1">
                    {moneyFlags.slice(3).map((f, i) => (
                      <div key={`m-more-${i}`} className="mb-2"><FlagCard f={f} /></div>
                    ))}
                  </div>
                </details>
              )}
            </>
          );
        })()}
        <div className="bg-zinc-950/60 border border-white/5 rounded-xl p-3 mb-3">
          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Took today</p>
              <p className="text-[10px] font-bold text-zinc-600 uppercase mt-0.5">
                cash {fmt(tenderToday[selected]?.cash || 0)} · phone {fmt(tenderToday[selected]?.momo || 0)}
              </p>
            </div>
            <p className="text-sm font-bold text-zinc-300 tabular-nums">{fmt(collectedToday)}</p>
          </div>
          <div className="border-t border-white/5 mt-2.5 pt-2.5 space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs font-black text-white uppercase tracking-widest">Not yet assigned</p>
              <p className={`text-xl font-black font-display tabular-nums ${shopCash.unassigned > 0.5 ? 'text-amber-300' : 'text-emerald-400'}`}>
                {shopCash.unassigned > 0.5 ? fmt(shopCash.unassigned) : '✓'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <div className="bg-black/30 rounded-lg px-2 py-1.5 text-center">
                <p className="text-[9px] font-black text-zinc-500 uppercase">Opening cash</p>
                <p className="text-xs font-black text-emerald-400 tabular-nums">{fmt(floatOutToday)}</p>
              </div>
              <div className="bg-black/30 rounded-lg px-2 py-1.5 text-center">
                <p className="text-[9px] font-black text-zinc-500 uppercase">Owner / Cash</p>
                <p className="text-xs font-black text-amber-400 tabular-nums">{fmt(cashOutToday + ownerOutToday)}</p>
              </div>
              <div className="bg-black/30 rounded-lg px-2 py-1.5 text-center">
                <p className="text-[9px] font-black text-zinc-500 uppercase">Banked</p>
                <p className="text-xs font-black text-sky-300 tabular-nums">{fmt(bankOutToday)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tomorrow's opening: tonight's keep-aside is what the drawer opens with. */}
        {onSetEodCapital && (
          <div className="bg-zinc-950/60 border border-white/5 rounded-xl p-3 mb-3">
            <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">
              Tomorrow's opening — {selected}
            </label>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-zinc-500 font-bold uppercase shrink-0">Keep in business</span>
              <input type="number" min="0" step="1000" inputMode="numeric" id="tour-capital-input"
                value={capForSelected || ''}
                onBlur={(e) => {
                  // Written when she leaves the field, not per keystroke:
                  // typing 150000 used to fire eight separate settings writes,
                  // each its own queued entry, and a partial value could win.
                  const v = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                  if (v === capForSelected) return;
                  try { setClosingCapital(todayKey, selected, v); } catch {}
                  onSetEodCapital(selected, v);
                }}
                placeholder="e.g. 10000"
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-10 px-3 text-sm outline-none focus:border-gold-brand font-bold" />
            </div>
            <p className="text-[10px] text-zinc-500 font-bold uppercase mt-1.5">
              Tomorrow opens {selected} with {fmt(capForSelected)}.
            </p>
            {smartCash.unassigned > 0.5 && (
              <p className="text-[10px] text-amber-300 font-bold uppercase mt-1.5">
                {fmt(smartCash.unassigned)} still to assign in {selected}
              </p>
            )}
            {smartCash.unassigned <= 0.5 && collectedToday > 0 && (
              <p className="text-[10px] text-emerald-300 font-bold uppercase mt-1.5">
                ✓ All of {selected}’s money has a home tonight
              </p>
            )}
          </div>
        )}

        {showMomoForm && (
          <div className="bg-zinc-950/60 border border-cyan-600/20 rounded-xl p-4 space-y-3 mb-4">
            <p className="text-[11px] font-bold text-zinc-400 uppercase">
              Record money from <span className="text-cyan-400">{selected}</span>; it leaves the drawer and goes somewhere — every shilling gets a home.
            </p>
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Where did it go?</label>
              <div className={`grid gap-1.5 ${MONEY_DEST.length === 1 ? 'grid-cols-1' : 'grid-cols-5'}`}>
                {MONEY_DEST.map(d => (
                  <button key={d.key} onClick={() => { setMomoDest(d.key); setHandoffRecipient(null); }}
                    aria-pressed={momoDest === d.key}
                    aria-label={`${d.label}`}
                    className={`h-16 rounded-xl border flex flex-col items-center justify-center gap-1 px-1 cursor-pointer transition-all ${
                      momoDest === d.key ? 'border-cyan-400 bg-cyan-600/15 text-cyan-300' : 'border-zinc-800 bg-zinc-900/40 text-zinc-500 hover:border-zinc-700'
                    }`}>
                    <d.Icon className="w-5 h-5 shrink-0" />
                    <span className="text-[9px] font-black uppercase tracking-wide leading-tight block">{d.label}</span>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-zinc-600 mt-1">{MONEY_DEST.find(d => d.key === momoDest)?.hint}</p>
            </div>
            {momoDest === 'manager' && (
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Which manager?</label>
                {managerList.length === 0 ? (
                  <p className="text-[11px] text-amber-300 font-bold bg-amber-950/25 border border-amber-800/40 rounded-xl px-3 py-2">
                    No managers set up yet. Add one in Settings → Staff, or give it to the owner instead.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {managerList.map(m => (
                      <button key={m.id} onClick={() => setHandoffRecipient({ id: m.id, name: m.name })}
                        className={`h-12 rounded-xl border px-2 text-left cursor-pointer transition-all ${
                          handoffRecipient?.id === m.id ? 'border-cyan-400 bg-cyan-600/15 text-cyan-300' : 'border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700'
                        }`}>
                        <span className="block text-xs font-black truncate">{m.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-[10px] text-zinc-600 mt-1">They will get a notification on their phone to confirm they received it.</p>
              </div>
            )}
            {(momoDest === 'owner' || momoDest === 'manager') && (
              <p className="text-[11px] font-bold text-cyan-300 bg-cyan-950/25 border border-cyan-800/40 rounded-xl px-3 py-2">
                {momoDest === 'owner'
                  ? `${ownerName || 'The owner'} will be asked to confirm receipt on their phone.`
                  : `${handoffRecipient?.name || 'The manager'} will be asked to confirm receipt on their phone.`}
              </p>
            )}
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Amount (UGX)</label>
              <input type="number" min="0" value={momoAmount}
                onChange={(e) => setMomoAmount(e.target.value)}
                placeholder={String(collectedToday)}
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-cyan-500 font-bold" />
              {collectedToday > 0 && (
                <button onClick={() => setMomoAmount(String(collectedToday))}
                  className="mt-1 text-[10px] text-cyan-400 font-bold uppercase tracking-wider cursor-pointer">
                  Use today's takings {fmt(collectedToday)}
                </button>
              )}
            </div>
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Who did it? *</label>
              <input type="text" value={momoSentBy} onChange={e => setMomoSentBy(e.target.value)}
                placeholder="Staff member who sent/moved the money"
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-cyan-500" />
            </div>
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">For day</label>
              <input type="date" value={momoDate} max={todayStr()} onChange={(e) => setMomoDate(e.target.value || todayStr())}
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-cyan-500 font-bold" />
            </div>
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">
                Mobile money reference (optional)
              </label>
              <input type="text" value={momoReference} onChange={e => setMomoReference(e.target.value)}
                placeholder="MTN/Airtel confirmation code — skip if you have none"
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-cyan-500" />
              <p className="text-[10px] text-zinc-600 mt-1 leading-snug">
                The code MTN/Airtel gave you for the transfer. Add it whenever you have one &mdash; it is the proof the money reached the business line. Never required, so a cash move is never blocked.
              </p>
            </div>
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Comment (optional)</label>
              <input type="text" value={momoComment} onChange={e => setMomoComment(e.target.value)}
                placeholder="e.g. Sent by MTN MoMo to 0700 000 000 / Kept 50k capital for tomorrow"
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-cyan-500" />
            </div>
            {(() => {
              // Staff-level preview: what Record costs before you tap it.
              // Same Show-41-homes rule — never a blind "Record".
              const amt = Math.max(0, Math.round(parseFloat(momoAmount) || 0));
              const destLabel = MONEY_DEST.find(d => d.key === momoDest)?.label || 'recorded';
              if (amt <= 0) return null;
              const left = Math.max(0, shopCash.unassigned - amt);
              return (
                <p className="text-[11px] font-bold uppercase tabular-nums text-cyan-200/90 bg-cyan-950/25 border border-cyan-800/40 rounded-xl px-3 py-2" aria-live="polite">
                  {fmt(amt)} → {destLabel} • {fmt(left)} left unassigned
                </p>
              );
            })()}
            <button onClick={handleSubmitMomo} disabled={savingMoneyOut}
              aria-label={(() => {
                const amt = Math.max(0, Math.round(parseFloat(momoAmount) || 0));
                const destLabel = MONEY_DEST.find(d => d.key === momoDest)?.label || 'recorded';
                return amt > 0 ? `Record ${fmt(amt)} to ${destLabel}` : 'Record money out';
              })()}
              className="w-full h-11 bg-cyan-600 hover:bg-cyan-500 text-black font-black uppercase tracking-widest text-xs rounded-xl cursor-pointer active:scale-95 transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 tabular-nums">
              <Check className="w-4 h-4" /> {savingMoneyOut ? 'Saving…' : (() => {
                const amt = Math.max(0, Math.round(parseFloat(momoAmount) || 0));
                const destLabel = MONEY_DEST.find(d => d.key === momoDest)?.label || 'recorded';
                return amt > 0 ? `Record ${fmt(amt)} → ${destLabel}` : 'Record';
              })()}
            </button>
          </div>
        )}

        {catMomoTransfers.length === 0 ? (
          <div className="text-center py-6">
            <Smartphone className="w-10 h-10 text-cyan-500 mx-auto mb-2 opacity-40" />
            <p className="text-xs text-zinc-500 font-bold uppercase">No money moved for {selected} yet</p>
          </div>
        ) : (
          <>
            <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-2">Moved today</p>
            {todayMoneyOut.length === 0 ? (
              <p className="text-[11px] font-bold text-zinc-500 uppercase bg-black/20 rounded-xl px-3 py-3 mb-3">
                Nothing moved yet today
              </p>
            ) : (
              <div className="space-y-2 mb-3">
                {todayMoneyOut.map(t => {
                  const d = MONEY_DEST_ALL.find(x => x.key === (t.to || 'float'));
                  return (
                    <div key={t.id} className="bg-zinc-900/50 border border-zinc-800/60 rounded-xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-black text-emerald-400 font-display">
                          {fmt(t.amount)}
                          <span className="ml-2 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 whitespace-nowrap">{d?.label}</span>
                        </p>
                        <p className="text-[10px] text-zinc-500 font-bold uppercase">
                          {formatDay(t.createdAt)}{t.sentBy ? ` • by ${t.sentBy}` : ''}
                        </p>
                        {t.comment && <p className="text-[11px] text-zinc-400 mt-0.5">{t.comment}</p>}
                      </div>
                      <button
                        onClick={async () => {
                          if (moneyOutDelete.armedId !== t.id) {
                            moneyOutDelete.arm(t.id);
                            triggerToast('Tap delete again within 4 seconds to confirm', 'info');
                            return;
                          }
                          moneyOutDelete.disarm();
                          if ((await onDeleteMomoTransfer(t.id)) === false) return;
                          triggerToast('Entry deleted', 'info');
                        }}
                        aria-label={moneyOutDelete.armedId === t.id ? `Tap again to delete ${fmt(t.amount)}` : `Delete ${fmt(t.amount)} ${d?.label || 'move'}`}
                        title={moneyOutDelete.armedId === t.id ? 'Tap again within 4 seconds to confirm' : 'Delete move'}
                        className={`p-2 rounded-lg cursor-pointer shrink-0 flex items-center gap-1.5 ${moneyOutDelete.armedId === t.id ? 'bg-rose-950/50 text-rose-300' : 'text-zinc-600 hover:text-rose-400 hover:bg-rose-950/30'}`}>
                        {moneyOutDelete.armedId === t.id
                          ? <><Check className="w-3.5 h-3.5" /><span className="text-[9px] font-black uppercase">Tap again</span></>
                          : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            {pastTransfers.length > 0 && (
              <details className="bg-black/20 rounded-xl px-3 py-2">
                <summary className="text-[10px] font-black text-zinc-500 uppercase tracking-wider cursor-pointer hover:text-zinc-300">
                  Past moves ({pastTransfers.length}) — not today
                </summary>
                <div className="space-y-2 mt-2 max-h-72 overflow-y-auto">
                  {pastTransfers.map(t => {
                    const d = MONEY_DEST_ALL.find(x => x.key === (t.to || 'float'));
                    return (
                      <div key={t.id} className="bg-zinc-900/40 border border-zinc-800/60 rounded-xl p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-black text-zinc-300 font-display">
                            {fmt(t.amount)}
                            <span className="ml-2 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500 whitespace-nowrap">{d?.label}</span>
                          </p>
                          <p className="text-[10px] text-zinc-500 font-bold uppercase">
                            {formatDay(t.createdAt)}{t.sentBy ? ` • by ${t.sentBy}` : ''}
                          </p>
                          {t.comment && <p className="text-[11px] text-zinc-400 mt-0.5">{t.comment}</p>}
                        </div>
                        <button
                          onClick={async () => {
                            if (moneyOutDelete.armedId !== t.id) {
                              moneyOutDelete.arm(t.id);
                              triggerToast('Tap delete again within 4 seconds to confirm', 'info');
                              return;
                            }
                            moneyOutDelete.disarm();
                            if ((await onDeleteMomoTransfer(t.id)) === false) return;
                            triggerToast('Entry deleted', 'info');
                          }}
                          aria-label={moneyOutDelete.armedId === t.id ? `Tap again to delete ${fmt(t.amount)}` : `Delete ${fmt(t.amount)} ${d?.label || 'move'}`}
                          title={moneyOutDelete.armedId === t.id ? 'Tap again within 4 seconds to confirm' : 'Delete move'}
                          className={`p-2 rounded-lg cursor-pointer shrink-0 flex items-center gap-1.5 ${moneyOutDelete.armedId === t.id ? 'bg-rose-950/50 text-rose-300' : 'text-zinc-600 hover:text-rose-400 hover:bg-rose-950/30'}`}>
                          {moneyOutDelete.armedId === t.id
                            ? <><Check className="w-3.5 h-3.5" /><span className="text-[9px] font-black uppercase">Tap again</span></>
                            : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
          </>
        )}
      </CloseSection>

      {/* ============ DAILY BALANCE / CLOSE-OUT (daily-make only: made-sold-lost means nothing without production) ============ */}
      {showProduction && (
      <CloseSection show={closeOn.stock} id="close-balance" icon={CalendarDays} title={t(lang, 'closeBalance')}
        hint={`${balanceRows.length} lines • ${totalAutoCarry} auto-carry`}
        open={secOpen.balance} onToggle={() => toggleSec('balance')}
        action={
          <div className="flex items-center gap-1.5">
            <button onClick={toggleBalanceCompact} aria-pressed={balanceCompact}
              aria-label={balanceCompact ? 'Show full table' : 'Show compact list'}
              title={balanceCompact ? 'Full table' : 'Compact list — compare quickly'}
              className={`h-9 px-2.5 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${balanceCompact ? 'bg-gold-brand border-gold-brand text-black' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
              {balanceCompact ? 'Full' : 'Compact'}
            </button>
            <input type="date" value={balanceDate} max={todayStr()} onChange={e => setBalanceDate(e.target.value || todayStr())}
              className="bg-zinc-900 border border-zinc-800 text-white rounded-lg h-9 px-2 text-xs outline-none focus:border-gold-brand" />
          </div>
        }>
        {!blind && theftFlags.filter(f => f.kind === 'no-production').slice(0, 3).map((f, i) => (
          <div key={`b-${i}`} className="mb-2"><FlagCard f={f} /></div>
        ))}
        {balanceRows.length === 0 ? (
          <div className="text-center py-6">
            <CalendarDays className="w-9 h-9 text-gold-brand/40 mx-auto mb-2" />
            <p className="text-xs text-zinc-500 font-bold uppercase">No {selected} items made, sold, lost or carried on this day</p>
          </div>
        ) : (
          <>
            {totalAutoCarry > 0 && (
              <div className="mb-3 bg-emerald-950/25 border border-emerald-600/30 rounded-xl px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <p className="text-[11px] font-bold text-emerald-300 uppercase flex-1">
                    {totalAutoCarry} item{totalAutoCarry !== 1 ? 's' : ''} auto-carry → tomorrow (unless logged expired)
                  </p>
                </div>
                {balanceRows.some(r => r.recon > 0 && (r.carried <= 0 || r.gap !== 0)) && (
                  <>
                    <button onClick={carryAll} disabled={carrying}
                      className="mt-2 w-full h-10 bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 rounded-xl text-[11px] font-black uppercase tracking-wider hover:bg-emerald-500/20 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60">
                      {carrying ? 'Saving\u2026' : 'Confirm tray count (optional)'}
                    </button>
                    <p className="text-[10px] text-zinc-500 font-bold uppercase mt-1.5">…or log spoiled food as expired below — only expired is a loss</p>
                  </>
                )}
              </div>
            )}
            {balanceCompact ? (
              <div className="space-y-1.5">
                {balanceRows.map(({ product, sold, recon, carried, gap }) => {
                  const ok = recon <= 0 || (carried > 0 && gap === 0);
                  return (
                    <div key={product.id} className="flex items-center justify-between gap-2 bg-black/30 rounded-xl px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">{product.name}</p>
                        <p className="text-[10px] text-zinc-500 font-bold uppercase tabular-nums">sold {sold} • {recon > 0 ? `→${recon} left` : recon < 0 ? `${recon} from stock` : 'clear'}</p>
                      </div>
                      {ok ? (
                        <span className="text-emerald-400 font-black shrink-0">✓</span>
                      ) : recon > 0 ? (
                        <button onClick={() => carryRow({ product, recon })}
                          className="shrink-0 text-[10px] font-black uppercase tracking-wider text-zinc-300 border border-white/10 rounded-lg px-2 py-1 hover:border-emerald-500/40 hover:text-emerald-300 active:scale-95 transition-all cursor-pointer tabular-nums">
                          {carried > 0 ? 'Recount' : 'Confirm'}
                        </button>
                      ) : (
                        <span className="text-zinc-500 font-bold text-xs shrink-0">−{Math.abs(recon)}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[9px] uppercase tracking-widest text-zinc-500">
                    <th className="text-left py-1.5 pr-2 font-bold">{t(lang, 'itemK')}</th>
                    <th className="text-right py-1.5 px-2 font-bold text-amber-400">{t(lang, 'madeK')}</th>
                    <th className="text-right py-1.5 px-2 font-bold text-emerald-400">{t(lang, 'soldK')}</th>
                    <th className="text-right py-1.5 px-2 font-bold text-rose-400">{t(lang, 'lostK')}</th>
                    {/* Spelled out. "Exp", "Left" and "Check" only ever explained
                        themselves through a title= tooltip, which a finger on a
                        cheap Android can never reach — so three of the columns a
                        close is judged on were a guess. The tooltip stays as a
                        redundant extra. */}
                    <th className="text-right py-1.5 px-2 font-bold text-zinc-400 whitespace-nowrap" title="Opening + made − sold − lost">Expected</th>
                    <th className="text-right py-1.5 px-2 font-bold text-emerald-300 whitespace-nowrap">On hand</th>
                    <th className="text-right py-1.5 pl-2 font-bold whitespace-nowrap">{t(lang, 'checkK')}</th>
                  </tr>
                </thead>
                <tbody>
                  {balanceRows.map(({ product, opening, made, sold, lost, carried, recon, expected, gap }) => {
                    const status = recon > 0 ? 'tray' : recon < 0 ? 'fromStock' : 'ok';
                    return (
                    <tr key={product.id} className="border-t border-white/5">
                      <td className="py-2 pr-2 font-bold text-white truncate max-w-[120px]">
                        {product.name}
                        {opening > 0 && <span className="block text-[9px] text-zinc-500 font-bold uppercase">open {opening}</span>}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-amber-400">{made || '—'}</td>
                      <td className="py-2 px-2 text-right font-mono text-emerald-400">{sold || '—'}</td>
                      <td className="py-2 px-2 text-right font-mono text-rose-400">{lost || '—'}</td>
                      <td className="py-2 px-2 text-right font-mono text-zinc-400" title="Opening + made − sold − lost">
                        {expected || '—'}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-emerald-300"
                        title={recon > 0 ? `${recon} left — carries to tomorrow unless logged expired` : undefined}>
                        {recon > 0 ? `→${recon}` : recon < 0 ? `−${Math.abs(recon)}` : '—'}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        {status === 'ok' || (status === 'tray' && carried > 0 && gap === 0) ? (
                          <span className="text-emerald-400 font-black" title={status === 'tray' ? 'Tray count confirmed' : undefined}>✓</span>
                        ) : status === 'tray' ? (
                          <button onClick={() => carryRow({ product, recon })}
                            title={`${recon} left according to BOSS — tap to confirm the actual count`}
                            className="text-[10px] font-black uppercase tracking-wider text-zinc-300 border border-white/10 rounded-lg px-1.5 py-0.5 hover:border-emerald-500/40 hover:text-emerald-300 active:scale-95 transition-all cursor-pointer tabular-nums">
                            {carried > 0 ? 'Recount' : 'Confirm'}
                          </button>
                        ) : (
                          <span className="text-zinc-500 font-bold" title="Sold more than opening + made — covered from earlier stock">−{Math.abs(recon)}</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </>
        )}
      </CloseSection>
      )}


      {/* ============ 2. REMAINING / EXPIRED (LOSES) ============ */}
      <CloseSection show={closeOn.losses} id="close-losses" icon={PackageX} title="Leftovers & losses"
        hint={hideCost ? `${todayLossCount} logged` : `${todayLossCount} logged • lost ${fmt(todayWastage)}`}
        open={secOpen.losses} onToggle={() => toggleSec('losses')}
        action={
          <button onClick={() => setShowWasteForm(v => !v)}
            className="flex items-center gap-1 text-[10px] bg-rose-600/20 text-rose-400 border border-rose-600/40 rounded-lg px-2.5 py-1.5 font-black uppercase tracking-wider cursor-pointer touch-target">
            <Plus className="w-3.5 h-3.5" /> {showWasteForm ? t(lang, 'closeBtn') : '+ Add entry'}
          </button>
        }>
        {/* History range lives here now — it filters the loss list below. */}
        <div className="flex flex-col gap-2 mb-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest shrink-0">History • {filteredWastage.length} shown</p>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none" role="group" aria-label="Loss history range">
              {HIST_FILTERS.map(f => (
                <button key={f.key} onClick={() => setHistFilter(f.key)}
                  aria-pressed={histFilter === f.key}
                  aria-label={`${f.label}, ${wastageCounts[f.key]} entries`}
                  className={`py-1.5 px-3 rounded-lg text-[10px] font-black uppercase tracking-wider border whitespace-nowrap transition-all cursor-pointer active:scale-95 min-h-[36px] tabular-nums ${
                    histFilter === f.key
                      ? 'bg-gold-brand border-gold-brand text-black'
                      : 'bg-[#141414]/60 border-white/5 text-zinc-500 hover:text-zinc-300'
                  }`}>
                  {f.label} • {wastageCounts[f.key]}
                </button>
              ))}
            </div>
          </div>
          <div className="relative">
            <input type="text" value={wasteSearch} onChange={e => setWasteSearch(e.target.value)}
              placeholder="Search loss by item name…"
              aria-label="Search losses by item name"
              className="w-full bg-[#0A0A0A] border border-white/5 text-zinc-200 rounded-xl h-10 pl-9 pr-3 text-xs outline-none focus:border-gold-brand/50" />
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600" />
          </div>
        </div>

        {showWasteForm && (
          <div className="bg-zinc-950/60 border border-rose-600/20 rounded-xl p-4 space-y-3 mb-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Item</label>
                <select value={wasteItem} onChange={e => selectOnChange(e.target.value, setWasteCustomItem, setWasteItem, setWasteCost, setWasteProductId, true)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none font-bold" autoFocus>
                  <option value="">Select item...</option>
                  {catProducts.map(p => <option key={p.id} value={p.name}>{blind || hideCost ? p.name : `${p.name} — cost ${fmt(p.cost)}`}</option>)}
                  <option value="__custom">Other / custom item...</option>
                </select>
                {wasteItem === '__custom' && (
                  <input type="text" value={wasteCustomItem} onChange={e => setWasteCustomItem(e.target.value)}
                    placeholder="Type the item name..." autoFocus
                    className="mt-2 w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-rose-500" />
                )}
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">{t(lang, 'dateK')}</label>
                <input type="date" value={wasteDate} onChange={e => setWasteDate(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-rose-500" />
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">How Many</label>
                <input type="number" min="1" value={wasteQty} onChange={(e) => setWasteQty(e.target.value)}
                  placeholder="e.g. 12" className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-rose-500" />
              </div>
              {!(hideCost && wasteProductId) && <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Cost Price Each</label>
                <input type="number" min="0" value={wasteCost} onChange={e => setWasteCost(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-rose-500" />
              </div>}
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">What happened?</label>
                <div className="flex gap-2">
                  <button onClick={() => setWasteReason('remaining')}
                    className={`flex-1 h-11 rounded-xl text-xs font-black uppercase tracking-wider border cursor-pointer transition-all ${wasteReason === 'remaining' ? 'bg-amber-600/20 border-amber-500/50 text-amber-400' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}>
                    Left over
                  </button>
                  <button onClick={() => setWasteReason('expired')}
                    className={`flex-1 h-11 rounded-xl text-xs font-black uppercase tracking-wider border cursor-pointer transition-all ${wasteReason === 'expired' ? 'bg-rose-600/20 border-rose-500/50 text-rose-400' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}>
                    Expired
                  </button>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              {hideCost ? <span /> : <p className="text-xs font-bold text-zinc-400 uppercase">
                {wasteReason === 'remaining' ? 'Left-over value: ' : 'Loss value: '}
                <span className={`${wasteReason === 'remaining' ? 'text-amber-300' : 'text-rose-400'} font-black text-base`}>{fmt((parseInt(wasteQty, 10) || 0) * (parseFloat(wasteCost) || 0))}</span>
              </p>}
              <button onClick={handleSubmitWastage} disabled={savingWaste}
                className="h-11 px-5 bg-rose-600 hover:bg-rose-500 text-white font-black uppercase tracking-widest text-xs rounded-xl cursor-pointer active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-60">
                <Check className="w-4 h-4" /> {savingWaste ? 'Saving\u2026' : (wasteReason === 'remaining' ? 'Carry over' : 'Log Loss')}
              </button>
            </div>
          </div>
        )}

        {catWastage.length === 0 ? (
          <div className="text-center py-8">
            <Coins className="w-10 h-10 text-rose-500 mx-auto mb-2 opacity-40" />
            <p className="text-xs text-zinc-500 font-bold uppercase">No losses recorded in {selected}</p>
          </div>
        ) : filteredWastage.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-xs text-zinc-500 font-bold uppercase">No losses match{wasteSearch.trim() ? ` “${wasteSearch.trim().slice(0, 20)}”` : ''} in this range</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredWastage.map(w => (
              <div key={w.id} className="bg-zinc-900/50 border border-zinc-800/60 rounded-xl p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${w.reason === 'expired' ? 'bg-rose-950/40 text-rose-400' : 'bg-amber-950/40 text-amber-400'}`}>
                    {w.reason === 'expired' ? <AlertTriangle className="w-4 h-4" /> : <PackageX className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white truncate">{w.item}
                      <span className={`ml-2 text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${w.reason === 'expired' ? 'bg-rose-600/20 text-rose-400' : 'bg-amber-600/20 text-amber-400'}`}>{w.reason}</span>
                    </p>
                    <p className="text-[10px] text-zinc-500 font-bold uppercase">{formatDay(w.date)} • {w.qty}{hideCost ? '' : ` × ${fmt(w.costEach)}`}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {hideCost ? null : w.reason === 'remaining' ? (
                    <p className="text-sm font-black text-amber-300 font-display" title="Carried to tomorrow — not a loss">{fmt(w.lossAmount)} →</p>
                  ) : (
                    <p className="text-sm font-black text-rose-400 font-display">-{fmt(w.lossAmount)}</p>
                  )}
                  <button
                    onClick={async () => {
                      if (wastageDelete.armedId !== w.id) { wastageDelete.arm(w.id); return; }
                      wastageDelete.disarm();
                      if ((await onDeleteWastage(w.id)) === false) return;
                      triggerToast('Entry deleted', 'info');
                    }}
                    aria-label={wastageDelete.armedId === w.id ? 'Tap again to delete this loss' : 'Delete this loss'}
                    className={`p-2 rounded-lg cursor-pointer ${wastageDelete.armedId === w.id ? 'bg-rose-950/50 text-rose-300' : 'text-zinc-600 hover:text-rose-400 hover:bg-rose-950/30'}`}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CloseSection>

      {/* ============ 1. ABABANJIBWA SENTE ============ */}
      <CloseSection show={closeOn.credit} id="close-credit" icon={Users} title={creditBookName}
        hint={openCredits.length + creditSales.length > 0
          ? (blind ? `${openCredits.length + creditSales.length} to collect` : `${formatCurrency(outstanding + creditSalesDue)} still owed`)
          : 'Nobody owes the shop'}
        open={secOpen.credit} onToggle={() => toggleSec('credit')}
        action={
          <button onClick={() => setShowCreditForm(v => !v)}
            className="flex items-center gap-1 text-[10px] bg-emerald-600/20 text-emerald-400 border border-emerald-600/40 rounded-lg px-2.5 py-1.5 font-black uppercase tracking-wider cursor-pointer touch-target">
            <Plus className="w-3.5 h-3.5" /> {showCreditForm ? t(lang, 'closeBtn') : t(lang, 'addCreditK')}
          </button>
        }>
        {showCreditForm && (
          <div className="bg-zinc-950/60 border border-emerald-600/20 rounded-xl p-4 space-y-3 mb-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">{t(lang, 'customerName')}</label>
                <input type="text" value={creditName} onChange={e => setCreditName(e.target.value)}
                  placeholder="e.g. Nakato Sarah" autoFocus
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-emerald-500" />
                {creditName.trim() && (() => {
                  const owes = owesFor(creditName);
                  const typed = Math.max(0, Math.round(parseFloat(creditCap) || 0));
                  const cap = typed > 0 ? typed : capFor(creditName);
                  if (owes <= 0 && cap <= 0) return null;
                  // Include what she is adding RIGHT NOW, or the line says
                  // "fine" and the save refuses her a second later.
                  const adding = Math.max(0, Math.round(parseFloat(creditPrice) || 0)) * Math.max(0, parseFloat(creditQty) || 0);
                  const after = owes + adding;
                  const over = cap > 0 && after > cap;
                  return (
                    <p className={`text-[10px] font-black uppercase mt-1 ${over ? 'text-rose-400' : 'text-zinc-500'}`}>
                      Owes {formatCurrency(owes)}{cap > 0 ? ` / cap ${formatCurrency(cap)}` : ' • no cap set'}
                      {adding > 0 ? ` → ${formatCurrency(after)} after this` : ''}
                      {over ? ` • OVER BY ${formatCurrency(after - cap)}` : ''}
                    </p>
                  );
                })()}
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Cap (optional)</label>
                <input type="number" min="0" value={creditCap} onChange={e => setCreditCap(e.target.value)}
                  placeholder={(() => { const c = capFor(creditName); return c > 0 ? String(c) : 'e.g. 50000'; })()}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">{t(lang, 'dateK')}</label>
                <input type="date" value={creditDate} onChange={e => setCreditDate(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-emerald-500" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">{t(lang, 'itemTakenK')}</label>
                <select value={creditItem} onChange={e => selectOnChange(e.target.value, setCreditCustomItem, setCreditItem, setCreditPrice, () => {})}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none font-bold">
                  <option value="">Select item...</option>
                  {catProducts.map(p => <option key={p.id} value={p.name}>{p.name} — {formatCurrency(p.price)}</option>)}
                  <option value="__custom">Other / custom item...</option>
                </select>
                {creditItem === '__custom' && (
                  <input type="text" value={creditCustomItem} onChange={e => setCreditCustomItem(e.target.value)}
                    placeholder="Type the item name..." autoFocus
                    className="mt-2 w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-emerald-500" />
                )}
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">{t(lang, 'qtyK')}</label>
                <input type="number" min="1" value={creditQty} onChange={e => setCreditQty(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">{t(lang, 'unitPriceK')}</label>
                <input type="number" min="0" value={creditPrice} onChange={e => setCreditPrice(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-11 px-3 text-sm outline-none focus:border-emerald-500" />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-zinc-400 uppercase">
                Total demanded: <span className="text-emerald-400 font-black text-base">
                  {formatCurrency((parseInt(creditQty, 10) || 0) * (parseFloat(creditPrice) || 0))}
                </span>
              </p>
              <button onClick={handleSubmitCredit} disabled={savingCredit}
                className="h-11 px-5 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-widest text-xs rounded-xl cursor-pointer active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-60">
                <Check className="w-4 h-4" /> {savingCredit ? 'Saving\u2026' : t(lang, 'saveCredit')}
              </button>
            </div>
          </div>
        )}

        {creditSales.length > 0 && (
          <div className="space-y-2 mb-3">
            <p className="text-[11px] text-zinc-400 font-bold">Sold on credit at the till (whole shop)</p>
            {creditSales.map(({ sale, customerName, due }) => (
              <div key={sale.id} className="bg-zinc-900/50 border border-zinc-800/60 rounded-xl p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white break-words">{customerName}</p>
                    <p className="text-[11px] text-zinc-500 font-bold">{formatDay(localDayKey(sale.timestamp))} • {sale.orderNumber}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black text-emerald-400 font-display tabular-nums">{formatCurrency(due)}</p>
                    <p className="text-[11px] text-zinc-500 font-bold">of {formatCurrency(sale.total)}</p>
                  </div>
                </div>
                {onPayCredit && (
                  <button onClick={() => startPay(sale.id, due)}
                    className="mt-2 w-full h-11 bg-emerald-600/15 text-emerald-400 border border-emerald-600/30 rounded-lg text-xs font-black cursor-pointer">
                    {t(lang, 'recordPayment')}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {openCredits.length === 0 ? (creditSales.length > 0 ? null :
          <div className="text-center py-8">
            <Check className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-40" />
            <p className="text-xs text-zinc-500 font-bold uppercase">No outstanding credit in {selected}</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {openCredits.map(c => {
              const d = daysOverdue(c.date);
              const buck = ageingBucket(d);
              return (
              <div key={c.id} className="bg-zinc-900/50 border border-zinc-800/60 rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white truncate flex items-center gap-1.5">{c.customerName} {d>7 && <span className={`text-[8px] px-1.5 py-0.5 rounded font-black uppercase ${buck==='overdue' ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-amber-950 text-amber-300 border border-amber-800'}`}>{d}d overdue</span>}</p>
                    <p className="text-[10px] text-zinc-500 font-bold uppercase truncate">
                      {formatDay(c.date)} • {c.qty}× {c.item} • {d}d ago
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black text-emerald-400 font-display">{formatCurrency(c.total - c.paidAmount)}</p>
                    <p className="text-[10px] text-zinc-500 font-bold">due of {formatCurrency(c.total)}</p>
                  </div>
                </div>
                <div className="flex gap-2 mt-2">
                <button onClick={() => startPay(c.id, c.total - c.paidAmount)}
                  className="flex-1 h-9 bg-emerald-600/15 text-emerald-400 border border-emerald-600/30 rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-emerald-600/25 cursor-pointer">
                  {t(lang, 'recordPayment')}
                </button>
                <button onClick={() => setStatementFor(c.customerName)} title={`Print ${c.customerName}'s statement`}
                  className="h-9 px-3 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-lg text-[10px] font-black uppercase tracking-widest hover:border-gold-brand/40 hover:text-gold-brand cursor-pointer flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> Bill
                </button>
                <button
                  onClick={() => {
                    const due = c.total - c.paidAmount;
                    const msg = `Hello ${c.customerName}, reminder from ${shopName || 'our shop'}: ${c.qty}× ${c.item} (${formatDay(c.date)}) — balance ${formatCurrency(due)} of ${formatCurrency(c.total)}. Please clear it when you can. Thank you!`;
                    // wa.me share link needs no saved number: WhatsApp opens with
                    // the text prefilled and the cashier just picks the customer.
                    const url = supplierWhatsAppUrl(phoneFor?.(c.customerName), msg) || `https://wa.me/?text=${encodeURIComponent(msg)}`;
                    const w = window.open(url, '_blank', 'noopener');
                    if (w) triggerToast(phoneFor?.(c.customerName) ? 'Check the message, then send it' : 'Pick the customer in WhatsApp to send', 'success');
                    else triggerToast('Could not open WhatsApp — copy manually', 'error');
                  }}
                  title={`Remind ${c.customerName}`}
                  className="h-9 px-3 bg-emerald-950/30 border border-emerald-800/40 text-emerald-300 rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-emerald-950/50 cursor-pointer"
                >
                  WhatsApp
                </button>
                </div>
              </div>
            )})}
          </div>
        )}
      </CloseSection>

      {planKitchen && (
      <CloseSection show={closeOn.plan} id="close-plan" icon={ChefHat} title="Plan tomorrow"
        hint={tomorrowPlan ? `Committed: ${fmt(tomorrowPlan.total)} for ${tomorrowKey}` : `Work out ${tomorrowKey} from the recipes`}
        open={secOpen.plan} onToggle={() => toggleSec('plan')}
        action={
          <button onClick={copyTodaySalesToPlan}
            className="flex items-center gap-1 text-[10px] bg-amber-600/20 text-amber-300 border border-amber-600/40 rounded-lg px-2.5 py-1.5 font-black uppercase tracking-wider cursor-pointer touch-target">
            Same as today
          </button>
        }>
        <p className="text-[11px] text-zinc-400 font-bold uppercase mb-3">
          What will the kitchen make {tomorrowKey}? The ingredients price themselves — type a count per dish.
        </p>
        {tomorrowPlan && !planTouched && (
          <div className="mb-3 bg-emerald-950/25 border border-emerald-600/30 rounded-xl px-3 py-2.5">
            <p className="text-[11px] font-black text-emerald-300 uppercase">
              Committed: {fmt(tomorrowPlan.total)} · {tomorrowPlan.itemCount} items
              {tomorrowPlan.overrideTotal != null ? ' · you typed over the recipe figure' : ''}
            </p>
            <p className="text-[10px] text-zinc-500 font-bold uppercase mt-0.5">
              {tomorrowPlan.lines.slice(0, 4).map(l => `${l.batchQty}× ${l.productName}`).join(' · ')}
              {tomorrowPlan.lines.length > 4 ? ` +${tomorrowPlan.lines.length - 4} more` : ''}
            </p>
            <p className="text-[10px] text-zinc-500 font-bold uppercase mt-1">Adjust below and recommit to replace it.</p>
          </div>
        )}
        <div className="space-y-2 mb-3">
          {plannable.map(prod => {
            const qty = planQty[prod.id] || 0;
            const sold = planSoldToday[prod.id] || 0;
            return (
              <div key={prod.id} className="flex items-center gap-2 bg-zinc-950/60 border border-white/5 rounded-xl px-3 py-2">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-black text-white truncate">{prod.name}</p>
                  <p className="text-[10px] text-zinc-500 font-bold uppercase">
                    sold {sold} today
                  </p>
                </div>
                <input type="number" min="0" inputMode="numeric" value={qty === 0 ? '' : String(qty)}
                  aria-label={`${prod.name} batches for tomorrow`}
                  placeholder="0"
                  onChange={e => {
                    const v = Math.max(0, Math.round(parseFloat(e.target.value) || 0));
                    setPlanQty(prev => ({ ...prev, [prod.id]: v }));
                    setPlanTouched(true);
                  }}
                  className="w-20 h-10 bg-zinc-900 border border-zinc-800 text-white rounded-lg px-2 text-right text-sm font-black tabular-nums focus:border-amber-500 outline-none" />
              </div>
            );
          })}
          {plannable.length === 0 && (
            <p className="text-[11px] text-zinc-500 font-bold uppercase bg-black/20 rounded-xl px-3 py-3">
              No plannable dishes here — add recipes to {selected} products in Stock first.
            </p>
          )}
        </div>
        <div className="bg-zinc-950/60 border border-white/5 rounded-xl p-3 mb-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[11px] font-black text-zinc-400 uppercase tracking-wider">Ingredient money needed</p>
            <p className="text-xl font-black text-amber-300 font-display tabular-nums">{fmt(planPreview.totalCost)}</p>
          </div>
          <p className="text-[10px] text-zinc-500 font-bold uppercase mt-0.5">
            {planPreview.itemCount} items · worked out from today's recipe prices
          </p>
          {planShortfall > 0.5 && (
            <p className="text-[11px] font-black text-amber-300 uppercase mt-2">
              {fmt(planShortfall)} more than the {fmt(smartCash.expectedInDrawer)} in the drawer — say below where it comes from.
            </p>
          )}
          <div className="mt-2.5 space-y-2">
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Use a different amount (optional override)</label>
              <input type="number" min="0" inputMode="numeric" value={planOverride}
                placeholder={String(Math.round(planPreview.totalCost))}
                onChange={e => { setPlanOverride(e.target.value); setPlanTouched(true); }}
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-10 px-3 text-sm outline-none focus:border-amber-500 font-bold tabular-nums" />
            </div>
            <div>
              <label className="text-[10px] text-zinc-400 font-bold uppercase mb-1 block">Note (optional — e.g. where extra money comes from)</label>
              <input type="text" value={planNote} onChange={e => setPlanNote(e.target.value)}
                placeholder="e.g. extra 6,000 topped up from owner float"
                className="w-full bg-zinc-900 border border-zinc-800 text-white rounded-xl h-10 px-3 text-sm outline-none focus:border-amber-500" />
            </div>
          </div>
        </div>
        <button onClick={commitPlan} disabled={planSaving || (!planTouched && !!tomorrowPlan)}
          className="w-full h-12 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-[0.99] cursor-pointer">
          {planSaving ? 'Saving…' : `Use ${fmt(planOverrideValue ?? planPreview.totalCost)} as tomorrow's ingredient money`}
        </button>
      </CloseSection>
      )}

      {/* Money across all departments: the reconciliation detail. */}
      <CloseSection show={closeOn.areas} id="close-glance" icon={LayoutGrid} title="Money across all departments"
        hint="per-department reconciliation"
        open={secOpen.glance} onToggle={() => toggleSec('glance')}>
      {/* Where the money is today — across ALL departments */}
      <section className="boss-card p-4 rounded-2xl border border-cyan-900/40 bg-cyan-950/10">
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-zinc-950/60 border border-white/5 rounded-xl p-3">
            <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">To owner or manager (total)</p>
            <p className="text-base font-black text-amber-400 font-display">{fmt(ownerTotal)}</p>
            {managerTotal > 0 && (
              <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest mt-0.5">
                of which {fmt(managerTotal)} to a named manager
              </p>
            )}
          </div>
          <div className="bg-zinc-950/60 border border-white/5 rounded-xl p-3">
            <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Banked (total)</p>
            <p className="text-base font-black text-sky-300 font-display">{fmt(bankTotal)}</p>
          </div>
        </div>

        {/* Reconciliation: opening capital + tender buckets per dept — where
            it should still be, drawer cash vs phone money */}
        <div className="mt-3 overflow-x-auto no-scrollbar">
          <table className="w-full text-[10px] font-bold uppercase">
            <thead>
              <tr className="text-zinc-500">
                <th className="text-left py-1.5 pr-2">Department</th>
                <th className="text-right px-2">Sold</th>
                <th className="text-right px-2 text-emerald-500">Float</th>
                <th className="text-right px-2 text-zinc-300">Cash</th>
                <th className="text-right px-2 text-amber-400">Owner</th>
                <th className="text-right px-2 text-sky-300">Bank</th>
                <th className="text-right px-2 text-gold-brand">Drawer</th>
                <th className="text-right pl-2 text-emerald-300">Phone</th>
              </tr>
            </thead>
            <tbody>
              {segments.map(cat => {
                const sold = todayCollectedByCategory[cat] || 0;
                const m = todayMoneyOutByCat[cat] || { float: 0, cash: 0, owner: 0, bank: 0 };
                const b = bucketFor(cat);
                return (
                  <tr key={cat} className={`border-t border-white/5 ${cat === selected ? 'text-white' : 'text-zinc-400'}`}>
                    <td className="py-1.5 pr-2">{cat}</td>
                    <td className="text-right px-2">{fmt(sold)}</td>
                    <td className="text-right px-2 text-emerald-400">{fmt(m.float)}</td>
                    <td className="text-right px-2 text-zinc-300">{fmt(m.cash)}</td>
                    <td className="text-right px-2 text-amber-400">{fmt(m.owner)}</td>
                    <td className="text-right px-2 text-sky-300">{fmt(m.bank)}</td>
                    <td className="text-right px-2 font-black text-gold-brand">{fmt(b.drawer)}</td>
                    <td className="text-right pl-2 font-black text-emerald-300">{fmt(b.phone)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      </CloseSection>

      {/* Need help? Corner coach for new closers — the 30-second how-to. */}
      <button onClick={() => setShowCloseHelp(true)} title="How do I close the day?"
        aria-label="How to close the day"
        className="fixed bottom-24 right-4 z-[70] w-12 h-12 rounded-full bg-gold-brand text-black font-black text-lg shadow-2xl active:scale-90 transition-transform cursor-pointer flex items-center justify-center border border-black/20">
        ?
      </button>
      {showCloseHelp && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-4" role="dialog" aria-label="How to close the day">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowCloseHelp(false)} />
          <div className="relative bg-[#141414] border border-gold-brand/40 rounded-3xl p-5 max-w-md w-full shadow-2xl animate-tour-card-in">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">How to close</h3>
            <ol className="mt-3 space-y-2 text-xs text-zinc-300 font-bold leading-relaxed">
              <li><span className="text-gold-brand font-black">1 · Count</span> the cash in the drawer and type it.</li>
              <li><span className="text-gold-brand font-black">2 · Say</span> how much stays for tomorrow, and where the rest goes.</li>
              <li><span className="text-gold-brand font-black">3 · Finish day,</span> then send it to the owner.</li>
            </ol>
            <button onClick={() => setShowCloseHelp(false)}
              className="mt-4 w-full h-11 bg-gold-brand text-black rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer active:scale-95 transition-all">
              Got it — back to closing
            </button>
          </div>
        </div>
      )}

      {/* Payment modal */}
      {statementFor && (
        <StatementModal customerName={statementFor}
          entries={catCreditEats.filter(e => e.customerName === statementFor)}
          shopName={shopName || 'My Shop'}
          formatCurrency={formatCurrency} onClose={() => setStatementFor(null)} />
      )}
      {payId && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#141414] border border-white/10 rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <div className="flex justify-between items-center pb-4 border-b border-white/5 mb-4">
              <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-400" /> {t(lang, 'recordPayment')}
              </h3>
              <button onClick={() => { setPayId(null); setPayAmount(''); }} className="p-1 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {(() => {
              const rec = payable.find(c => c.id === payId);
              if (!rec) return null;
              return (
                <>
                  <div className="bg-zinc-950 border border-white/5 rounded-xl p-3 mb-4 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Customer</span>
                      <span className="font-bold text-white">{rec.customerName}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Item</span>
                      <span className="font-bold text-white">{rec.what}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Outstanding</span>
                      <span className="font-black text-red-400">{formatCurrency(rec.due)}</span>
                    </div>
                  </div>
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Payment Amount</label>
                  <input type="number" value={payAmount} onChange={e => setPayAmount(e.target.value)}
                    className="w-full h-12 bg-zinc-950 border border-white/5 text-white text-sm px-4 rounded-xl focus:border-emerald-500 outline-none font-bold mt-2 mb-3" autoFocus />
                  <DebtMethodPicker value={payMethod} onChange={setPayMethod} />
                  <button onClick={handlePay} disabled={savingCredit}
                    className="mt-4 w-full h-11 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-widest rounded-xl text-xs transition-all active:scale-95 cursor-pointer disabled:opacity-60">
                    {savingCredit ? 'Saving\u2026' : 'Confirm Payment'}
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
