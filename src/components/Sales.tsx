import { useState, useMemo, useEffect, useRef, useCallback, Suspense, type Dispatch, type SetStateAction , type ReactNode } from 'react';
import { flatMap } from '../utils/arrays';
import { lazyRetry } from '../utils/lazyRetry';
import { 
  Search, Plus, Minus, Trash2, ShoppingCart, Check, Tag,
  Coins, Smartphone, UserCheck, Percent, User,
  Barcode, Wallet, ChefHat, ArrowRightLeft, Scissors, X, Palette, Zap, RotateCcw,
  CalendarCheck, Wrench, FileText, Star, Footprints, Ellipsis, Sunrise, Printer, Split, Flame,
  PauseCircle, ReceiptText } from 'lucide-react';
import { Product, Sale, SaleItem, Expense, Quote, StoreSettings, ProductionRegister, WastageLog, SplitTender, Booking, RepairJob, SaleSaveResult, CreditEat, IngredientSource, CreditPayment } from '../types';
import { nextOrderNumber, quoteApi, bookingApi, repairJobApi, productionPlanApi } from '../api';
import { reconcileCartPrices } from '../utils/cart';
import { isLiveSale } from '../utils/saleStatus';
import ProductCard from './ProductCard';
import KeyboardShortcuts from './KeyboardShortcuts';
import { useDialogFocus } from './Sheet';
import CustomChargeModal from './CustomChargeModal';
import ServiceQtyModal from './ServiceQtyModal';
import ConfirmSaleModal, { type ConfirmSaleResult } from './ConfirmSaleModal';
import { confirmDialog, promptDialog } from './Dialog';
import { billApi } from '../api';
import { billTotal, mergeBillLines, type OpenBill } from '../utils/openBills';
import { kitchenSlip } from '../utils/floor';
import { printReceiptContent } from '../utils/receipt';
import { formatTime } from '../utils/dates';
import PayPartModal from './PayPartModal';
import type { TriggerToast } from './Toast';
import CashTransferModal from './CashTransferModal';
import Customers from './Customers';
import { findProfile, type CustomerProfile } from '../utils/customers';
import ReceiptModal from './ReceiptModal';
import QuickExpenseModal from './QuickExpenseModal';
import ProfitAnalyzerModal from './ProfitAnalyzerModal';
import Fuse from 'fuse.js';
import { unitLabel, parseQty } from '../utils/units';
import { t, pick } from '../utils/i18n';
import { isOn } from '../utils/features';
import { allowBatchToday, batchAllowedToday } from '../utils/batchAsk';
import { findMissingProduction, openingForDay, leftoverFor, prevDayKey } from '../utils/cashflow';
import { todayLocalKey } from '../utils/dates';
import { moveToDay } from '../utils/redate';
import { openDebts } from './DebtsSheet';
import { debtsByPerson } from '../utils/debts';
import { expiryStatus } from '../utils/dates';
import { pushNotice, dayKeyOf } from '../utils/notifications';
import { pastVisits, isRewardVisit, visitsToReward, clampPct, clampEveryN } from '../utils/loyalty';
import { loadParked, loadParkedAsync, parkCart, unparkCart, parkedTotal, parkedCount, type ParkedCart, type ParkedCartScope } from '../utils/parked';
import { checkoutDraftScopeKey, clearCheckoutDraft, clearActiveCheckoutDraft, loadActiveCheckoutDraft, loadCheckoutDraft, readCheckoutDraftSync, saveActiveCheckoutDraft, type CheckoutDraftScope, type CheckoutPaymentMethod } from '../utils/checkoutDraft';
import { clearPendingSale, clearPendingSaleAsync, loadPendingSale, loadPendingSaleAsync, savePendingSale, savePendingSaleAsync, type PendingSaleScope } from '../utils/pendingSale';
import { CATEGORY_VISUALS, DEFAULT_CATEGORY_VISUAL } from '../data/categoryVisuals';
// Heavy sub-managers are lazy-loaded so the initial sell screen (and the main
// bundle) stays small — important on the slow connections this app targets.
const BarcodeScanner = lazyRetry(() => import('./BarcodeScanner'));
const TailoringOrders = lazyRetry(() => import('./TailoringOrders'));
const DesignOrders = lazyRetry(() => import('./DesignOrders'));
const EateryPricing = lazyRetry(() => import('./EateryPricing'));
const MorningProduction = lazyRetry(() => import('./MorningProduction'));
const EateryHome = lazyRetry(() => import('./EateryHome'));
const AreaHome = lazyRetry(() => import('./AreaHome'));
import { tailorHomeConfig, printHomeConfig, repairHomeConfig, bookingHomeConfig } from './areaConfigs';
import { getDepartment, partitionDrinks, departmentsForShop, resolveShopProfile } from './departmentRegistry';
import DepartmentToday from './DepartmentToday';
import DepartmentActions, { buildActionCards } from './DepartmentActions';
import ShopTrades from './ShopTrades';const Bookings = lazyRetry(() => import('./Bookings'));
const RepairJobs = lazyRetry(() => import('./RepairJobs'));
const Quotes = lazyRetry(() => import('./Quotes'));
const subManagerFallback = (
  <div className="flex items-center justify-center py-16">
    <div className="w-8 h-8 border-2 border-gold-brand border-t-transparent rounded-full animate-spin" />
  </div>
);

// Short vibration + beep when a charge completes so the cashier knows it went
// through without re-reading the screen. Works on Chrome 49+. Disabled via
// Settings → Display → Sale feedback (boss_pos_charge_sound = '0').
// Three levels: tick (added to cart), fanfare (sale done), error (blocked).
function feedbackOn(): boolean {
  try { return localStorage.getItem('boss_pos_charge_sound') !== '0'; } catch { return true; }
}
function buzz(pattern: number | number[]) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch { /* ignore */ }
}
function tone(freq: number, delay: number, dur = 0.12, vol = 0.2) {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(ctx.currentTime + delay);
    o.stop(ctx.currentTime + delay + dur + 0.01);
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* audio blocked */ }
}
function playTick() {
  if (!feedbackOn()) return;
  buzz(20);
  tone(660, 0, 0.06, 0.12);
}
function playError() {
  if (!feedbackOn()) return;
  buzz([80, 60, 80]);
  tone(180, 0, 0.16, 0.22);
}
function playChargeFeedback() {
  if (!feedbackOn()) return;
  buzz(60);
  tone(880, 0);
  tone(1174, 0.14);
}

interface SalesProps {
  creditPayments?: CreditPayment[];
  products: Product[];
  onAddSale: (sale: Sale) => void | Promise<SaleSaveResult>;
  onUpdateProduct: (p: Product) => void | boolean | Promise<void | boolean>;
  formatCurrency: (val: number) => string;
  cart: SaleItem[];
  setCart: Dispatch<SetStateAction<SaleItem[]>>;
  triggerToast: TriggerToast;
  settings?: StoreSettings;
  onAddExpense?: (expense: Expense) => void | boolean | Promise<void | boolean>;
  expenseCategories?: string[];
  isQuickSale: boolean;
  setIsQuickSale: Dispatch<SetStateAction<boolean>>;
  categories: string[];
  staffName?: string;
  setStaffName?: (name: string) => void;
  // Resolves with the canonical library product so the cart line carries an id the
  // server knows (a custom sale is posted by product id).
  onSaveCustomProduct?: (p: Product) => Product | Promise<Product>;
  onUndoSale?: (saleId: string) => void;
  staffConfigured?: boolean;
  onOpenStaffSwitcher?: () => void;
  tillBranch?: string;
  draftScope?: CheckoutDraftScope;
  cartDraftReady?: boolean;
  productionRegisters?: ProductionRegister[];
  onAddProduction?: (p: ProductionRegister) => void | boolean | Promise<void | boolean>;
  onDeleteProduction?: (id: string) => void | boolean | Promise<void | boolean>;
  salesHistory?: Sale[];
  wastageLogs?: WastageLog[];
  onGoToStock?: () => void;
  onGoClose?: () => void;
  // Cashiers sell; what the shop earns is for the manager.
  hideProfit?: boolean;
  // The credit book, so the Today screen can say who owes — and take a tap to it.
  creditEats?: CreditEat[];
  // Money set aside at close for tomorrow's ingredients. The kitchen spends it
  // as batches are logged, and asks for a top-up when a day needs more.
  ingredientBudgetToday?: number;
  onRecordIngredientTopUp?: (amount: number, source: IngredientSource) => void;
  // Blind cashier close: Eatery money figures render masked.
  hideMoney?: boolean;
  simple?: boolean;
  onRequirePin?: (message: string) => Promise<boolean>;
  showTradeQuestion?: boolean;
  onSaveTrades?: (trades: string[]) => void;
  onDismissTradeQuestion?: () => void;
  availableDepartments?: string[];
  // Changing prices and recipes is a manager decision. The screen still opens
  // for a seller, but says so and offers the sign-in instead of letting them
  // fill in a form whose every save is refused.
  canEditPrices?: boolean;
  onRequestManagerSignIn?: () => void;
  customers?: CustomerProfile[];
  onSaveCustomer?: (c: CustomerProfile) => void | boolean | Promise<void | boolean>;
  onDeleteCustomer?: (id: string) => void | boolean | Promise<void | boolean>;
}

const localOrderNumber = () => {
  const key = 'boss_pos_order_counter';
  const current = parseInt(localStorage.getItem(key) || '0', 10);
  const next = current + 1;
  localStorage.setItem(key, String(next));
  // Offline temp number — server renumbers to canonical Order # on sync (api/index.js:1050)
  return `Temp #${next}`;
};

// Search synonyms (#9): Luganda/English doubles + common misspellings map
// to the catalog name before Fuse runs, so "kikaati" finds chapati.
const SEARCH_SYNONYMS: Record<string, string> = {
  chappati: 'chapati',
  chapatti: 'chapati',
  kikaati: 'chapati',
  kikati: 'chapati',
  rollex: 'rolex',
  sambusa: 'samosa',
  samusa: 'samosa',
  coke: 'coca-cola',
  cocacola: 'coca-cola',
  coca: 'coca-cola',
  fanta: 'fanta',
  mirinda: 'mirinda',
  mirindaa: 'mirinda',
  sprite: 'sprite',
  krest: 'krest',
  novida: 'novida',
  pepsi: 'pepsi',
  dew: 'mountain dew',
  rockboom: 'rock boom',
  'rock-boom': 'rock boom',
  minutemaid: 'minute maid',
  'minute-maid': 'minute maid',
  obutunda: 'obutunda',
  omunanansi: 'omunanansi',
  passion: 'obutunda',
  pineapple: 'omunanansi',
};
const applySynonyms = (q: string) => q.split(' ').map(w => SEARCH_SYNONYMS[w] || w).join(' ');

/** Sales at or above this ask for one more look before they are booked. */
const CONFIRM_FROM_UGX = 100_000;

/** The notes a Ugandan customer actually hands over, from the exact figure up. */
function cashChoices(total: number): number[] {
  if (total <= 0) return [];
  const values = new Set<number>([total]);
  [1000, 2000, 5000, 10000, 20000, 50000, 100000].forEach(n => { if (n > total) values.add(n); });
  if (total > 5000) values.add(Math.ceil(total / 5000) * 5000);
  return Array.from(values).sort((a, b) => a - b).slice(0, 6);
}

export default function Sales({
  products, onAddSale, onUpdateProduct, formatCurrency, cart, setCart, triggerToast, settings, onAddExpense, canEditPrices, onRequestManagerSignIn, expenseCategories = ['Stock Purchase', 'Utilities', 'Labor', 'Rent', 'Transport', 'Supplies'], isQuickSale, setIsQuickSale,   categories, staffName, onSaveCustomProduct, onUndoSale, tillBranch, draftScope, cartDraftReady = false,   productionRegisters = [], onAddProduction, onDeleteProduction, salesHistory = [], wastageLogs = [], onGoToStock, onGoClose, hideProfit, creditEats = [], creditPayments = [], ingredientBudgetToday, onRecordIngredientTopUp, hideMoney = false, simple = false, onRequirePin, showTradeQuestion = false, onSaveTrades, onDismissTradeQuestion, availableDepartments = [],
  customers = [], onSaveCustomer, onDeleteCustomer,
}: SalesProps) {
  const effectiveDraftScope = useMemo<CheckoutDraftScope>(() => ({
    branch: draftScope?.branch ?? tillBranch ?? '',
    tillId: draftScope?.tillId ?? 'device',
  }), [draftScope?.branch, draftScope?.tillId, tillBranch]);
  const draftScopeKey = checkoutDraftScopeKey(effectiveDraftScope);
  const parkedScope = useMemo<ParkedCartScope>(() => effectiveDraftScope, [effectiveDraftScope]);
  const pendingScope = useMemo<PendingSaleScope>(() => effectiveDraftScope, [effectiveDraftScope]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  // Hide sold-out rows on crowded tills (per device). Services always show.
  // Whether a sold-out row still sits on the grid. This used to be a chip above
  // the products, permanently in the way, whose label also lied: with nothing
  // stored it read "Show sold-out too" while sold-out items were already
  // showing. It is a per-device preference now, set once in Settings.
  const [inStockOnly, setInStockOnly] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_instock_only') === '1'; } catch { return false; }
  });
  useEffect(() => {
    const onPref = () => {
      try { setInStockOnly(localStorage.getItem('boss_pos_instock_only') === '1'); } catch {}
    };
    window.addEventListener('boss_pos_instock_pref', onPref);
    return () => window.removeEventListener('boss_pos_instock_pref', onPref);
  }, []);
  // Fast sellers: user-pinned products in a rush-hour strip (one tap to add).
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('boss_pos_pinned') || '[]'); } catch { return []; }
  });
  const togglePin = (id: string) => setPinnedIds(prev => {
    const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
    try { localStorage.setItem('boss_pos_pinned', JSON.stringify(next)); } catch {}
    return next;
  });
  const pinnedProducts = useMemo(
    () => pinnedIds.map(id => products.find(p => p.id === id)).filter((p): p is Product => !!p),
    [pinnedIds, products]
  );
  // Trade tools appear when their category actually stocks products — no
  // manual Settings toggle hunt required (toggle still forces them on).
  const hasTailoringStock = useMemo(() => products.some(p => p.category === 'Tailoring'), [products]);
  const hasDesignStock = useMemo(() => products.some(p => p.category === 'Graphics' || p.category === 'Printing'), [products]);
  // Till-control master switches (Settings → Till control). All default ON.
  const featsOn = (k: 'fastSellers' | 'quickCash' | 'autoTools') => isOn(settings?.features, k);
  // Suspended carts: park a half-built sale, recall it later. Till-local only.
  const [parked, setParked] = useState<ParkedCart[]>(() => {
    try { return loadParked(); } catch { return []; }
  });
  useEffect(() => {
    let active = true;
    void loadParkedAsync(parkedScope).then(list => { if (active) setParked(list); }).catch(() => {});
    return () => { active = false; };
  }, [parkedScope]);
  const clearPending = () => {
    clearPendingSale();
    return clearPendingSaleAsync(pendingScope).catch(() => {});
  };
  const savePending = (sale: Sale) => {
    savePendingSale(sale);
    return savePendingSaleAsync(sale, pendingScope);
  };
  // Table bills are held on the server so the waiter who took the order and the
  // cashier who takes the money see the same one. The phone-only list below is
  // the fallback for when there is no network.
  const billBranch = parkedScope?.branch ?? '';
  const [bills, setBills] = useState<OpenBill[]>([]);
  const billNameRef = useRef('');
  useEffect(() => { if (cart.length === 0) billNameRef.current = ''; }, [cart.length]);
  const loadBills = useCallback(async () => {
    try {
      const list = await billApi.list(billBranch);
      if (Array.isArray(list)) setBills(list);
    } catch { /* keep the last list; saving and opening report their own errors */ }
  }, [billBranch]);
  const newWriteId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const savingBillRef = useRef(false);

  const parkCurrent = async () => {
    if (cart.length === 0 || savingBillRef.current) return;
    const openNames = bills.map(b => b.name).join(', ');
    const name = await promptDialog({
      title: 'Park this sale?',
      message: `Save it under a table or customer name. Nothing is charged.${openNames ? ` A name already open gets these items added: ${openNames}` : ''}`,
      defaultValue: billNameRef.current || customerName || '',
      placeholder: 'e.g. Table 4',
    });
    if (name === null) return;
    const label = name.trim() || `Customer ${bills.length + parked.length + 1}`;
    const clearCart = () => { setPendingRecovery(null); clearPending(); setCart([]); setIsMobileCartOpen(false); };
    savingBillRef.current = true;
    try {
      const ordered = cart;
      await billApi.save({ name: label, items: ordered, customerName, branch: billBranch, staffName, writeId: newWriteId() });
      clearCart();
      // Only the round just ordered goes to the kitchen, not the whole bill.
      triggerToast(`${label} saved. Every phone can open it.`, 'success', {
        label: 'Kitchen slip',
        onClick: () => { printReceiptContent(kitchenSlip(label, ordered, staffName || '', formatTime(new Date().toISOString()))); },
      });
      void loadBills();
    } catch (error) {
      // Only a dead network falls back to this phone. A refusal from the server
      // keeps the cart on screen so the order is not lost.
      const status = (error as { status?: number }).status;
      // A server that cannot keep shared bills holds it here too, as before.
      if (status === 0 || status === undefined || status >= 500) {
        setParked(parkCart({ name: label, items: cart, paymentMethod, customerName }, parkedScope));
        clearCart();
        triggerToast(`${label} is kept on this phone only — tap it under Held to sell it`, 'info');
      } else {
        triggerToast(`Bill not saved: ${(error as Error).message}`, 'error');
      }
    } finally {
      savingBillRef.current = false;
    }
  };

  const [payingPart, setPayingPart] = useState(false);
  const canPayPart = () => !simpleTill && cart.reduce((n, i) => n + i.qty, 0) >= 2;
  const payPart = async (payNow: SaleItem[], rest: SaleItem[]) => {
    setPayingPart(false);
    const name = billNameRef.current || await promptDialog({ title: 'Pay part', message: 'Keep the rest of the bill under which name?', defaultValue: customerName || '', placeholder: 'e.g. Table 4' });
    if (!name?.trim() || savingBillRef.current) return;
    savingBillRef.current = true;
    try {
      // Saved first: if the server refuses, the cart is left whole.
      await billApi.save({ name: name.trim(), items: rest, customerName, branch: billBranch, staffName, writeId: newWriteId() });
      billNameRef.current = name.trim();
      setCart(payNow);
      triggerToast(`The rest is saved on ${name.trim()}`, 'success');
      void loadBills();
    } catch (error) {
      triggerToast(`Could not split the bill: ${(error as Error).message}`, 'error');
    } finally {
      savingBillRef.current = false;
    }
  };

  const openBill = async (bill: OpenBill) => {
    if (cart.length > 0 && !(await confirmDialog({ title: 'Replace cart', message: `Replace what is in the cart with ${bill.name}'s bill?`, confirmLabel: 'Replace' }))) return;
    try {
      const taken = await billApi.take(bill.id, newWriteId());
      const { cart: fresh, changed } = reconcileCartPrices(mergeBillLines(taken.items), products);
      setPendingRecovery(null);
      clearPending();
      setCart(fresh);
      billNameRef.current = taken.name;
      setCustomerName(taken.customerName || '');
      triggerToast(changed ? `${taken.name} opened — prices updated to today's` : `${taken.name} opened. Save it again if they are not paying yet.`, 'info');
    } catch (error) {
      triggerToast((error as Error).message || 'Could not open the bill', 'error');
    }
    void loadBills();
  };

  const discardBill = async (bill: OpenBill) => {
    if (!(await confirmDialog({ title: `Remove ${bill.name}?`, message: `${formatCurrency(billTotal(bill.items))} will be thrown away unpaid. This is recorded.`, confirmLabel: 'Remove' }))) return;
    try {
      await billApi.discard(bill.id, newWriteId());
    } catch (error) {
      triggerToast((error as Error).message || 'Could not remove the bill', 'error');
    }
    void loadBills();
  };
  // Parked-cart age so stale holds (yesterday's prices, forgotten names)
  // get recalled or dropped instead of lingering forever.
  const parkedAge = (iso: string): string => {
    const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (!Number.isFinite(mins)) return '';
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.round(hrs / 24)}d ago`;
  };
  const recallParked = async (id: string) => {
    const entry = parked.find(p => p.id === id);
    if (!entry) return;
    if (cart.length > 0 && !(await confirmDialog({ title: 'Replace cart', message: `Replace the current cart with ${entry.name}'s parked sale?`, confirmLabel: 'Replace' }))) return;
    // Parked prices go stale (owner repriced at lunch): reprice to the live
    // catalog on recall. Variant lines and deleted products keep their snapped
    // price — only genuine catalog changes rewrite the cart. Stock shortages
    // are still caught at charge time by the oversell guard.
    const { cart: fresh, changed } = reconcileCartPrices(entry.items, products);
    setPendingRecovery(null);
    clearPending();
    setCart(fresh);
    if (entry.paymentMethod) setPaymentMethod(entry.paymentMethod as never);
    setCustomerName(entry.customerName || '');
    setParked(unparkCart(id, parkedScope));
    triggerToast(changed ? `Recalled ${entry.name}'s sale — prices updated to today's` : `Recalled ${entry.name}'s sale`, 'info');
  };
  // Parked sales used to be reachable ONLY from inside the cart sheet, and the
  // gold FAB that opens that sheet only appears when the cart has something in
  // it. So the moment you parked a half-built sale and the cart emptied, the
  // way back to it disappeared — and the toast even said "recall it from the
  // cart". One tap here instead, on the screen she is actually looking at.
  const renderHeldStrip = () => (parked.length + bills.length > 0 && !simpleTill) ? (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none" aria-label="Held sales">
      {bills.map(b => (
        <button key={b.id} onClick={() => openBill(b)}
          className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-gold-brand/10 border border-gold-brand/40 text-zinc-200 text-xs font-black whitespace-nowrap active:scale-95 transition-all cursor-pointer shrink-0 min-h-[44px]">
          <ReceiptText className="w-3.5 h-3.5 text-gold-brand" />
          {b.name} • {formatCurrency(billTotal(b.items))}
          <span className="text-[10px] font-bold text-zinc-500">{parkedAge(b.createdAt)}</span>
        </button>
      ))}
      {parked.map(p => (
        <button key={p.id} onClick={() => recallParked(p.id)}
          className="flex items-center gap-2 pl-3 pr-3 py-2.5 rounded-xl bg-white/5 border border-white/15 text-zinc-200 text-xs font-black whitespace-nowrap active:scale-95 transition-all cursor-pointer shrink-0 min-h-[44px]">
          <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
          {p.name} • {formatCurrency(parkedTotal(p))}
          <span className="text-[10px] font-bold text-zinc-500">{parkedAge(p.createdAt)}</span>
        </button>
      ))}
    </div>
  ) : null;

  const renderParkedRows = () => (parked.length + bills.length > 0 && !simpleTill) ? (
    <div className="space-y-1.5">
      <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Open bills ({parked.length + bills.length})</p>
      {bills.map(b => (
        <div key={b.id} className="flex items-center gap-2 bg-[#0A0A0A] border border-white/5 rounded-xl px-3 py-2">
          <button onClick={() => openBill(b)} className="flex-1 min-w-0 text-left cursor-pointer min-h-10">
            <span className="block text-xs font-black text-white truncate">{b.name}</span>
            <span className="block text-[10px] text-zinc-500 font-bold">{billTotal(b.items) ? formatCurrency(billTotal(b.items)) : ''} • {b.staffName || 'Till'} • {parkedAge(b.createdAt)}</span>
          </button>
          {!hideProfit && (
            <button onClick={() => discardBill(b)} aria-label={`Remove bill ${b.name}`}
              className="shrink-0 text-zinc-600 hover:text-rose-400 font-bold text-lg leading-none px-2 min-h-10 cursor-pointer">×</button>
          )}
        </div>
      ))}
      {parked.map(p => (
        <div key={p.id} className="flex items-center gap-2 bg-[#0A0A0A] border border-white/5 rounded-xl px-3 py-2">
          <button onClick={() => recallParked(p.id)} className="flex-1 min-w-0 text-left cursor-pointer">
            <span className="block text-xs font-black text-white truncate">{p.name}</span>
            <span className="block text-[10px] text-zinc-500 font-bold">{parkedCount(p)} items • {formatCurrency(parkedTotal(p))} • {parkedAge(p.createdAt)}</span>
          </button>
           <button onClick={() => setParked(unparkCart(p.id, parkedScope))} aria-label={`Drop parked sale ${p.name}`}
            className="shrink-0 text-zinc-600 hover:text-rose-400 font-bold text-lg leading-none px-1 cursor-pointer">×</button>
        </div>
      ))}
    </div>
  ) : null;
  const [showTailoringOrders, setShowTailoringOrders] = useState<boolean>(false);
  const [showDesignOrders, setShowDesignOrders] = useState<boolean>(false);
  const [showBookings, setShowBookings] = useState<boolean>(false);
  const [showRepairs, setShowRepairs] = useState<boolean>(false);
  const [showEateryPricing, setShowEateryPricing] = useState<boolean>(false);
  const [showProduction, setShowProduction] = useState<boolean>(false);
  const [plannedToday, setPlannedToday] = useState<Array<{ productId: string; productName: string; batchQty: number; totalCost: number }>>([]);
  const [showEateryHome, setShowEateryHome] = useState<boolean>(false);
  const [showTailorHome, setShowTailorHome] = useState<boolean>(false);
  const [tailorStartNew, setTailorStartNew] = useState<boolean>(false);
  const [designStartNew, setDesignStartNew] = useState<boolean>(false);
  // Area chips open their workspace, not a product grid — a tailor's work
  // is orders, a printer's is jobs; shelf grids stay one tap away inside.
  // (Eatery keeps its fast-selling grid: chapatis ring by the second.)
  // Switching areas always resets sub-views first: otherwise yesterday's
  // tailor home stays mounted under today's Eatery chip.
  useEffect(() => {
    setShowTailoringOrders(false);
    setShowDesignOrders(false);
    setShowBookings(false);
    setShowRepairs(false);
    setShowQuotes(false);
    setShowEateryPricing(false);
    setShowProduction(false);
    setShowEateryHome(false);
    setShowTailorHome(false);
    setShowPrintHome(false);
    setShowRepairHome(false);
    setShowBookingHome(false);
    setBookingStartNew(false);
    setTailorStartNew(false);
    setDesignStartNew(false);
    // Entry rule lives in the department registry: kitchens that make food
    // open on production, order trades open on their home, shelves open on
    // the grid. Drinks opens on its split shelf — fresh and depot are
    // different businesses sharing one chip.
    const dept = getDepartment(selectedCategory);
    if (dept.ordersHome === 'tailor') setShowTailorHome(true);
    if (dept.ordersHome === 'print') setShowPrintHome(true);
    // productionFirst is only ever set by a kitchen, so it says "open on
    // production" on its own — no kind check to get wrong, and a future
    // kitchen-shaped trade just works.
    if (dept.productionFirst) {
      setShowProduction(true);
      setShowEateryHome(true);
    }
    // What last evening's close committed the kitchen to make. The morning
    // screen shows it as "planned" so the batch starts from the plan.
    if (selectedCategory === 'Eatery' || selectedCategory === 'Drinks') {
      productionPlanApi.get(todayLocalKey()).then(rows => {
        const lines = flatMap(rows.filter(r => r.category === selectedCategory), r => r.lines || []);
        setPlannedToday(lines.map(l => ({
          productId: String(l.productId || ''),
          productName: String(l.productName || ''),
          batchQty: Number(l.batchQty) || 0,
          totalCost: Number(l.totalCost) || 0,
        })).filter(l => l.productId && l.batchQty > 0));
      }).catch(() => {});
    } else {
      setPlannedToday([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory]);
  const [showPrintHome, setShowPrintHome] = useState<boolean>(false);
  const [showRepairHome, setShowRepairHome] = useState<boolean>(false);
  const [showBookingHome, setShowBookingHome] = useState<boolean>(false);
  const [bookingStartNew, setBookingStartNew] = useState<boolean>(false);
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [serviceQtyProduct, setServiceQtyProduct] = useState<Product | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const catalog = products;
  // Checkout shows what every sale needs; everything else waits behind "More".
  const [showMore, setShowMore] = useState(false);
  // A manager writing up old sales. Stays until changed, so a pile of them can
  // be entered, and says so above the pay button the whole time.
  const [saleDay, setSaleDay] = useState('');
  const pastDay = canEditPrices && saleDay && saleDay < todayLocalKey() ? saleDay : '';
  useEffect(() => { if (cart.length === 0) setShowMore(false); }, [cart.length]);

  // The departments a shop ACTUALLY trades in. Every shop is handed all nine
  // default categories on setup, so the configured list is worthless for
  // deciding who this shop is: a tailor who sells only tailoring was opening
  // onto nine chips, eight of them wrong. Stock (or a logged batch, for a
  // kitchen before its first product) is what makes a department real.
  // Resolved ONCE per screen. A screen asks this what to show; it no longer
  // decides for itself, which is exactly the decision that handed a tailor the
  // kitchen's numbers.
  const shopProfile = useMemo(() => resolveShopProfile(settings?.trades), [settings?.trades]);

  const liveDepartments = useMemo(() => {
    const stocked = new Set<string>();
    for (const p of catalog) if (p.category) stocked.add(p.category);
    if (productionRegisters.length) {
      for (const r of productionRegisters) if (r.category) stocked.add(r.category);
    }
    // Include stocked categories the configured list does not name (starter
    // services, for one). Leaving them out hid those items, search included.
    const real = [...categories.filter((c) => stocked.has(c)), ...[...stocked].filter((c) => !categories.includes(c))];
    // Nothing stocked yet: keep the configured list so a new shop can still be
    // navigated (and so the empty state has somewhere to send them).
    const available = real.length ? real : categories;
    // What the shop SAID it trades in, when it has answered. Unanswered is
    // null, and a null answer returns the list untouched — so this changes
    // nothing for a shop that has not been asked yet.
    return departmentsForShop(available, settings?.trades);
  }, [catalog, categories, productionRegisters.length, settings?.trades]);

  // A shop that trades in one department gets that department's own screen —
  // kitchen opens on making, a shelf opens on the grid — with no chips and no
  // "All" to think about. Tools keyed off the selection keep working unchanged.
  useEffect(() => {
    if (liveDepartments.length === 1) setSelectedCategory(liveDepartments[0]);
  }, [liveDepartments]);
  // Street mode: roadside-stall selling — each tap on a plain product sells
  // one unit for cash instantly (no cart, no confirm, no receipt). Products
  // with variants or per-unit pricing still open their picker.
  const [streetMode, setStreetMode] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_street_mode') === '1'; } catch { return false; }
  });
  const [streetCount, setStreetCount] = useState(0);
  const [streetTotal, setStreetTotal] = useState(0);
  const streetInFlight = useRef(new Set<string>());
  // Contractor quotations sync to the server; localStorage is the offline
  // cache. On load the server wins by id and locally-created (still-queued)
  // rows are kept, so an offline-written quote never vanishes on refresh.
  const [showQuotes, setShowQuotes] = useState(false);
  const [quotes, setQuotes] = useState<Quote[]>(() => {
    try { return JSON.parse(localStorage.getItem('boss_pos_quotes') || '[]'); } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem('boss_pos_quotes', JSON.stringify(quotes)); } catch {}
  }, [quotes]);
  useEffect(() => {
    let cancelled = false;
    quoteApi.list()
      .then(server => {
        if (cancelled) return;
        setQuotes(prev => {
          const ids = new Set(server.map(q => q.id));
          return [...server, ...prev.filter(q => !ids.has(q.id))];
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  // Quote follow-up: stale price lists (3+ days, never converted) get one
  // bell nudge per day — quotes rot silently otherwise.
  useEffect(() => {
    if (quotes.length === 0) return;
    try {
      const now = Date.now();
      const stale = quotes.filter(q => now - Date.parse(q.createdAt) >= 3 * 86400000);
      if (stale.length === 0) return;
      const first = stale.slice(0, 2).map(q => `${q.customerName || 'No name'} (${formatCurrency(q.total)})`).join(', ');
      pushNotice('info', `${stale.length} quote${stale.length !== 1 ? 's' : ''} waiting 3+ days`,
        `${first}${stale.length > 2 ? ` +${stale.length - 2} more` : ''} — open Quotes, follow up, convert to sales.`,
        `quotes-stale:${dayKeyOf()}`);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes.length]);
  // Till language for the sell screen (Luganda mid-sale, English elsewhere).
  const lang = settings?.language;
  // Known customers for autocomplete: exact-spelling names keep credit caps
  // and the book matching the same person every time.
  const knownCustomers = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of salesHistory || []) {
      const n = (s.customerName || '').trim();
      if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push(n); }
    }
    return out.slice(0, 50);
  }, [salesHistory]);
  // Every new sale starts on the shop's own default. It used to remember the
  // last tender, so one MoMo sale silently booked the next cash customers as
  // MoMo and the drawer never balanced.
  type PayMethod = CheckoutPaymentMethod;
  const defaultPaymentMethod = (): PayMethod => {
    const chosen = settings?.defaultPaymentMethod;
    return chosen === 'MTN MoMo' || chosen === 'Airtel Money' || chosen === 'Credit / Book' ? chosen : 'Cash';
  };
  const initialCheckoutDraft = useRef(readCheckoutDraftSync(effectiveDraftScope) || loadCheckoutDraft()).current;
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>(() => initialCheckoutDraft?.paymentMethod || defaultPaymentMethod());
  // Settings can arrive after the screen does.
  useEffect(() => {
    if (cart.length === 0) setPaymentMethod(defaultPaymentMethod());
  }, [settings?.defaultPaymentMethod]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingQtyValue, setEditingQtyValue] = useState<string>('');
  const [isMobileCartOpen, setIsMobileCartOpen] = useState<boolean>(false);
  const [isCustomChargeOpen, setIsCustomChargeOpen] = useState<boolean>(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>(initialCheckoutDraft?.customerName || '');
  const [customerPhone, setCustomerPhone] = useState<string>(initialCheckoutDraft?.customerPhone || '');
  const [creditDue, setCreditDue] = useState<string>(initialCheckoutDraft?.creditDue || '');
  const [paymentReference, setPaymentReference] = useState<string>(initialCheckoutDraft?.paymentReference || '');
  const [showTradeCard, setShowTradeCard] = useState(false);
  const completingRef = useRef(false);
  const [showMoreActions, setShowMoreActions] = useState(false);
  // Simple till: attendant mode hides discounts, quotes and parking so the
  // sell flow is tap → charge. Per device; toggled in Settings → Display.
  const [simpleTill, setSimpleTill] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_simple_till') === '1'; } catch { return false; }
  });
  useEffect(() => {
    if (simpleTill) return;
    const refresh = () => { if (document.visibilityState === 'visible') void loadBills(); };
    refresh();
    const timer = setInterval(refresh, 15_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [loadBills, simpleTill]);
  useEffect(() => {
    const h = () => { try { setSimpleTill(localStorage.getItem('boss_pos_simple_till') === '1'); } catch {} };
    window.addEventListener('boss_pos_simple_till', h);
    return () => window.removeEventListener('boss_pos_simple_till', h);
  }, []);
  const [discount, setDiscount] = useState<string>(initialCheckoutDraft?.discount || '');
  const [customCashReceived, setCustomCashReceived] = useState<string>(initialCheckoutDraft?.customCashReceived || '');
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>(initialCheckoutDraft?.discountType || 'fixed');
  // Split tender: leg 1 typed, leg 2 = remainder. Cash-like legs only.
  const [splitLeg1Method, setSplitLeg1Method] = useState<SplitTender['method']>(initialCheckoutDraft?.splitLeg1Method || 'Cash');
  const [splitLeg1Amount, setSplitLeg1Amount] = useState<string>(initialCheckoutDraft?.splitLeg1Amount || '');
  const [splitLeg2Method, setSplitLeg2Method] = useState<SplitTender['method']>(initialCheckoutDraft?.splitLeg2Method || 'MTN MoMo');
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState<boolean>(false);
  const confirmOpenRef = useRef(false);
  const [showConfirmSale, setShowConfirmSale] = useState<boolean>(false);
  confirmOpenRef.current = showConfirmSale;
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const [showQuickExpense, setShowQuickExpense] = useState(false);
  const [showFoodCost, setShowFoodCost] = useState(false);
  const [showTransfers, setShowTransfers] = useState(false);
  const [showCustomers, setShowCustomers] = useState(false);
  const [removeConfirmId, setRemoveConfirmId] = useState<string | null>(null);
  const [checkoutState, setCheckoutState] = useState<'idle' | 'saving' | 'queued' | 'saved' | 'error'>('idle');
  const checkoutStartedRef = useRef(false);
  const [pendingRecovery, setPendingRecovery] = useState<Sale | null>(() => loadPendingSale());
  // A batch that costs more than the set-aside ingredient money has to say
  // WHERE the extra came from. That question is now asked inside the batch form
  // itself, as three buttons, because the answer decides the source the expense
  // is written with — "drawer" and the phone line are a label, owner money is a
  // real hand-over. It used to be a free-text note here, which meant the answer
  // could be a sentence and still never reach the books.
  const requestIngredientTopUp = async (shortfall: number, source: IngredientSource) => {
    const missing = Math.max(0, Math.round(shortfall));
    if (missing <= 0) return;
    await onRecordIngredientTopUp?.(missing, source);
  };
  useEffect(() => {
    let active = true;
    void loadPendingSaleAsync(pendingScope).then((sale) => { if (active && !checkoutStartedRef.current && sale) setPendingRecovery(sale); }).catch(() => {});
    return () => { active = false; };
  }, [pendingScope]);
  const [checkoutDraftHydrated, setCheckoutDraftHydrated] = useState(false);
  const checkoutDraftTouched = useRef(false);
  const isCompleting = checkoutState === 'saving';
  useEffect(() => {
    let active = true;
    checkoutDraftTouched.current = false;
    setCheckoutDraftHydrated(false);
    setPaymentMethod(defaultPaymentMethod());
    setCustomerName('');
    setCustomerPhone('');
    setCreditDue('');
    setPaymentReference('');
    setDiscount('');
    setDiscountType('fixed');
    setCustomCashReceived('');
    setSplitLeg1Method('Cash');
    setSplitLeg1Amount('');
    setSplitLeg2Method('MTN MoMo');
    void loadActiveCheckoutDraft(effectiveDraftScope).then((record) => {
      if (!active) return;
      if (record && !checkoutStartedRef.current && !checkoutDraftTouched.current) {
        setPaymentMethod(record.paymentMethod);
        setCustomerName(record.customerName);
        setCustomerPhone(record.customerPhone || '');
        setCreditDue(record.creditDue || '');
        setPaymentReference(record.paymentReference || '');
        setDiscount(record.discount);
        setDiscountType(record.discountType);
        setCustomCashReceived(record.customCashReceived);
        setSplitLeg1Method(record.splitLeg1Method);
        setSplitLeg1Amount(record.splitLeg1Amount);
        setSplitLeg2Method(record.splitLeg2Method);
        if (!cartDraftReady && cart.length === 0 && record.cart.length > 0) setCart(record.cart);
      }
      setCheckoutDraftHydrated(true);
    }).catch(() => { if (active) setCheckoutDraftHydrated(true); });
    return () => { active = false; };
  }, [draftScopeKey]);
  useEffect(() => {
    if (checkoutDraftHydrated) checkoutDraftTouched.current = true;
  }, [checkoutDraftHydrated, paymentMethod, customerName, discount, discountType, customCashReceived, splitLeg1Method, splitLeg1Amount, splitLeg2Method]);
  useEffect(() => {
    if (!checkoutDraftHydrated || !cartDraftReady) return;
    if (cart.length > 0) {
      void saveActiveCheckoutDraft({
        cart,
        paymentMethod,
        customerName,
        customerPhone,
        creditDue,
        paymentReference,
        discount,
        discountType,
        customCashReceived,
        splitLeg1Method,
        splitLeg1Amount,
        splitLeg2Method,
      }, effectiveDraftScope).catch(() => {});
    } else {
      void clearActiveCheckoutDraft(effectiveDraftScope).catch(() => {});
      clearCheckoutDraft();
    }
  }, [cart, cartDraftReady, checkoutDraftHydrated, paymentMethod, customerName, discount, discountType, customCashReceived, splitLeg1Method, splitLeg1Amount, splitLeg2Method, effectiveDraftScope, customerPhone, creditDue, paymentReference]);
  const cartSignature = (items: SaleItem[]) => items
    .map(item => `${item.productId}::${item.variantId || ''}:${item.qty}`)
    .sort()
    .join('|');
  const pendingMatchesCart = !!pendingRecovery && cartSignature(cart) === cartSignature(pendingRecovery.items);
  useEffect(() => {
    if (!pendingRecovery || isCompleting) return;
    if (cart.length === 0) {
      setCart(pendingRecovery.items);
      return;
    }
    triggerToast('An unfinished sale was recovered — review it before confirming', 'info');
  }, [pendingRecovery, isCompleting]);
  const discardPendingRecovery = () => {
    setPendingRecovery(null);
    clearPending();
    triggerToast('Unfinished sale discarded', 'info');
  };
  // Undo window for the just-completed sale: 10s to tap Undo, then it lapses
  // (a manager can still refund from Reports).
  const [undoSaleId, setUndoSaleId] = useState<string | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (undoTimer.current) clearTimeout(undoTimer.current); }, []);
  const [lastSaleItems, setLastSaleItems] = useState<SaleItem[] | null>(null);

  // Where the grid was left, per category. A re-lock mid-trade used to drop
  // the seller at the top of a long catalogue, and the item they wanted was
  // not the item on screen.
  const catalogScrollRef = useRef<HTMLDivElement | null>(null);
  const restoredFor = useRef<string | null>(null);
  const rememberCatalogScroll = useCallback(() => {
    const el = catalogScrollRef.current;
    if (!el) return;
    try { sessionStorage.setItem('boss_pos_catalog_scroll', JSON.stringify({ cat: selectedCategory, top: el.scrollTop })); } catch {}
  }, [selectedCategory]);
  useEffect(() => {
    const el = catalogScrollRef.current;
    if (!el || restoredFor.current === selectedCategory) return;
    restoredFor.current = selectedCategory;
    let top = 0;
    try {
      const raw = JSON.parse(sessionStorage.getItem('boss_pos_catalog_scroll') || 'null');
      if (raw && raw.cat === selectedCategory && typeof raw.top === 'number') top = raw.top;
    } catch {}
    if (top > 0) el.scrollTop = top;
  }, [selectedCategory]);
  const [reprintSale, setReprintSale] = useState<Sale | null>(null);
  // Fresh receipts (a sale just completed) close by themselves after 3s so
  // the next customer never waits on an extra tap. Manual reprints stay open.
  const [receiptFresh, setReceiptFresh] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('boss_pos_last_sale');
      if (raw) setLastSaleItems(JSON.parse(raw) as SaleItem[]);
    } catch { /* ignore */ }
  }, []);
  const [visibleCount, setVisibleCount] = useState(30);
  const PAGE_SIZE = 30;

  const searchRef = useRef<HTMLInputElement>(null);
  const moreActionsRef = useRef<HTMLDivElement>(null);
  const mobileCartRef = useRef<HTMLDivElement>(null);
  const quickSaleRef = useRef<HTMLDivElement>(null);
  const customChargeRef = useRef<HTMLDivElement>(null);
  const serviceQtyRef = useRef<HTMLDivElement>(null);
  const scannerRef = useRef<HTMLDivElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const transfersRef = useRef<HTMLDivElement>(null);
  const customersRef = useRef<HTMLDivElement>(null);
  const quickExpenseRef = useRef<HTMLDivElement>(null);
  const foodCostRef = useRef<HTMLDivElement>(null);
  const variantRef = useRef<HTMLDivElement>(null);
  const clearCartRef = useRef<HTMLDivElement>(null);

  // Every tap on Sell remounted this screen and the search box took focus, so
  // the keyboard came up over the grid and the first thing she saw was a search
  // box and one row of products. A grid is what she came for. Touch devices
  // never get the keyboard unless she asks for it.
  useEffect(() => {
    let coarsePointer = false;
    try { coarsePointer = window.matchMedia('(pointer: coarse)').matches; } catch {}
    if (coarsePointer) return;
    searchRef.current?.focus();
  }, []);

  const closeQuickSale = () => {
    setIsQuickSale(false);
    setQuickSearchQuery('');
  };

  useDialogFocus(showMoreActions, moreActionsRef, () => setShowMoreActions(false));
  useDialogFocus(isMobileCartOpen, mobileCartRef, () => setIsMobileCartOpen(false));
  useDialogFocus(isQuickSale, quickSaleRef, closeQuickSale);
  useDialogFocus(isCustomChargeOpen, customChargeRef, () => setIsCustomChargeOpen(false));
  useDialogFocus(!!serviceQtyProduct, serviceQtyRef, () => setServiceQtyProduct(null));
  useDialogFocus(isScannerOpen, scannerRef, () => setIsScannerOpen(false));
  useDialogFocus(!!reprintSale, receiptRef, () => setReprintSale(null));
  useDialogFocus(showTransfers, transfersRef, () => setShowTransfers(false));
  useDialogFocus(showCustomers && !!onSaveCustomer && !!onDeleteCustomer, customersRef, () => setShowCustomers(false));
  useDialogFocus(showQuickExpense, quickExpenseRef, () => setShowQuickExpense(false));
  useDialogFocus(showFoodCost, foodCostRef, () => setShowFoodCost(false));
  useDialogFocus(!!variantProduct, variantRef, () => setVariantProduct(null));
  useDialogFocus(showClearConfirm, clearCartRef, () => setShowClearConfirm(false));

  useEffect(() => {
    setVisibleCount(30);
  }, [selectedCategory, searchQuery]);

  // Most-sold first: 30-day quantities per product and revenue per category.
  // Best sellers surface at the top of the shelf and the chip row, so rush
  // hour is tap-tap-done. Stable for never-sold items (catalog order kept).
  const salesRank = useMemo(() => {
    const cutoff = Date.now() - 30 * 86400000;
    const qty = new Map<string, number>();
    const rev: Record<string, number> = {};
    const catOf = new Map<string, string>();
    for (const p of products) catOf.set(p.id, p.category);
    for (const s of salesHistory) {
      if (!isLiveSale(s)) continue;
      const t = Date.parse(s.timestamp);
      if (!Number.isFinite(t) || t < cutoff) continue;
      for (const i of s.items) {
        qty.set(i.productId, (qty.get(i.productId) || 0) + (i.qty || 0));
        const c = catOf.get(i.productId) || '';
        if (c) rev[c] = (rev[c] || 0) + (i.lineTotal || 0);
      }
    }
    return { qty, rev };
  }, [salesHistory, products]);
  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (salesRank.rev[b] || 0) - (salesRank.rev[a] || 0)),
    [categories, salesRank]);
  const byCategory = useMemo(() => catalog
    .filter(p => selectedCategory === 'All' || p.category === selectedCategory)
    .filter(p => !inStockOnly || p.isService || p.stockQty > 0)
    .sort((a, b) => (salesRank.qty.get(b.id) || 0) - (salesRank.qty.get(a.id) || 0)),
    [catalog, selectedCategory, inStockOnly, salesRank]);
  // Staff-level counts: what choosing a chip costs before you tap it.
  // Same inStockOnly rule as the grid, so the number never lies.
  const categoryCounts = useMemo(() => {
    const byCat = new Map<string, number>();
    let total = 0;
    for (const p of catalog) {
      if (inStockOnly && !p.isService && p.stockQty <= 0) continue;
      total += 1;
      byCat.set(p.category, (byCat.get(p.category) || 0) + 1);
    }
    return { total, byCat };
  }, [catalog, inStockOnly]);
  // Forgiving search (#9): typo-tolerant (threshold 0.5, location-free) so
  // "chaptai", "ROLAX" or extra spaces still find chapati / rolex.
  const fuse = useMemo(() => new Fuse(byCategory, {
    keys: [
      { name: 'name', weight: 0.6 },
      { name: 'category', weight: 0.2 },
      { name: 'barcode', weight: 0.1 },
      { name: 'imei', weight: 0.1 },
    ],
    threshold: 0.5,
    ignoreLocation: true,
    distance: 80,
    includeScore: true,
  }), [byCategory]);
  const normQuery = (q: string) => applySynonyms(q.trim().toLowerCase().replace(/\s+/g, ' '));
  const wordMatch = (p: Product, q: string) => {
    const words = q.split(' ').filter(Boolean);
    if (words.length === 0) return true;
    const hay = `${p.name} ${p.category} ${p.barcode || ''} ${p.imei || ''}`.toLowerCase();
    return words.every(w => hay.includes(w));
  };
  const filteredProducts = useMemo(() => {
    const q = normQuery(searchQuery);
    if (!q) return byCategory;
    const res = fuse.search(normQuery(searchQuery));
    if (res.length === 0) {
      return byCategory.filter(p => wordMatch(p, q));
    }
    return res.map(r => r.item);
  }, [byCategory, fuse, searchQuery]);

  // Area workspace: yesterday's carried tray for fresh-food areas — the
  // kitchen makes less today and sells leftover first. Tap jumps to Production.
  const trayStatus = useMemo(() => {
    if (selectedCategory !== 'Eatery' && selectedCategory !== 'Drinks') return [];
    try {
      return leftoverFor(products, productionRegisters, salesHistory, wastageLogs, prevDayKey(todayLocalKey()))
        .filter(r => r.leftover > 0)
        .slice(0, 3);
    } catch { return []; }
  }, [selectedCategory, products, productionRegisters, salesHistory, wastageLogs]);
  // Feature lists: bookings and repairs live outside departments (they are
  // services, not shelves). Their Today buttons read these.
  const [areaBookings, setAreaBookings] = useState<Booking[]>([]);
  const [areaRepairs, setAreaRepairs] = useState<RepairJob[]>([]);
  useEffect(() => {
    let live = true;
    setAreaBookings([]); setAreaRepairs([]);
    if (settings?.showBookings) bookingApi.list().then(l => { if (live) setAreaBookings(Array.isArray(l) ? l : []); }).catch(() => {});
    if (settings?.showRepairs) repairJobApi.list().then(l => { if (live) setAreaRepairs(Array.isArray(l) ? l : []); }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory]);
  const todayBookingCount = useMemo(() => {
    const k = todayLocalKey();
    return areaBookings.filter(b => b.date === k && b.status === 'booked').length;
  }, [areaBookings]);
  const repairStatus = useMemo(() => {
    if (areaRepairs.length === 0) return null;
    const inShop = areaRepairs.filter(r => r.status === 'received' || r.status === 'in_progress').length;
    const ready = areaRepairs.filter(r => r.status === 'ready').length;
    return `${inShop} in shop • ${ready} ready`;
  }, [areaRepairs]);

  const handleOutOfStock = (product: Product) => {
    playError();
    triggerToast(`${product.name} is out of stock`, 'error', onGoToStock
      ? { label: 'Restock', onClick: onGoToStock }
      : { label: 'Sell custom', onClick: () => setIsCustomChargeOpen(true) });
    try {
      pushNotice('info', `${product.name} is out of stock`,
        `Tapped ${product.stockQty} left on ${dayKeyOf()}. Restock from Inventory so tomorrow's sales aren't lost.`,
        `oos:${product.id}:${dayKeyOf()}`,
        { action: { label: 'Restock', tab: 'inventory' } });
    } catch {}
  };

  const handleAddToCart = (product: Product) => {
    if (product.stockQty <= 0 && !product.isService) {
      handleOutOfStock(product);
      return;
    }
    // Expiry guard: never sell expired stock; warn when expiring soon.
    try {
      const tier = expiryStatus(product.expiryDate);
      if (tier === 'expired') {
        playError();
        triggerToast(`${product.name} is EXPIRED — remove it, do not sell`, 'error');
        try {
          pushNotice('expiry', `Blocked expired sale: ${product.name}`, 'Cashier tried to sell expired stock. Remove or write it off as a loss.', `exp-block:${product.id}:${dayKeyOf()}`, { action: { label: 'Write off', tab: 'registers' } });
        } catch {}
        return;
      }
      if (tier === 'soon' && !product.isService) {
        triggerToast(`${product.name} expires soon — sell it first (FIFO)`, 'info');
      }
    } catch {}
    if (streetMode && (!product.variants || product.variants.length === 0) && !product.saleUnit) {
      streetSell(product);
      return;
    }
    // One option is not a choice. A product with a single variant (one size,
    // one colour, the only cut they make) used to cost a tap on the card and
    // then a tap on the only option in a sheet that asked for no decision.
    if (product.variants && product.variants.length === 1) {
      handleVariantAdd(product.variants[0]);
      return;
    }
    if (product.variants && product.variants.length > 1) {
      setVariantProduct(product);
      return;
    }
    if (product.saleUnit) {
      setServiceQtyProduct(product);
      return;
    }
    addCartLine(product.id, undefined, undefined, product.name, 1, product.price, product.cost, product.stockQty, !!product.isService, product.saleUnit);
    // Plain taps used to have zero feedback, and the fix was a toast — which
    // then sat on top of the gold Cart button for four seconds after every
    // single tap, on the one screen where she does 150 of them a day. The card
    // is the better feedback and it is under her finger: it takes a gold border
    // and reads "N in cart". The tick stays, because that is felt rather than
    // read. (The fast-seller strip still toasts: those are plain buttons with
    // no count of their own.)
    playTick();
  };

  const addCartLine = (productId: string, variantId: string | undefined, variantLabel: string | undefined, productName: string, qty: number, unitPrice: number, unitCost: number, stockQty: number, isService: boolean, saleUnit?: string) => {
    const netLine = (q: number, unit: number, disc: number) =>
      Math.max(0, Math.round(q * unit - Math.min(Math.max(0, disc), q * unit)));
    setCart(prev => {
      const key = `${productId}::${variantId || ''}`;
      const existing = prev.find(i => `${i.productId}::${i.variantId || ''}` === key);
      if (existing) {
        const nextQty = existing.qty + qty;
        if (nextQty > stockQty && !isService) {
          triggerToast(`Cannot exceed remaining stock (${stockQty})!`, 'error');
          return prev;
        }
        const disc = Math.min(existing.lineDiscount || 0, nextQty * unitPrice);
        return prev.map(item =>
          `${item.productId}::${item.variantId || ''}` === key
            ? { ...item, qty: nextQty, lineDiscount: disc, lineTotal: netLine(nextQty, unitPrice, disc) }
            : item
        );
      }
      return [...prev, {
        productId, variantId: variantId || undefined, variantLabel: variantLabel || undefined,
        productName: variantLabel ? `${productName} — ${variantLabel}` : productName,
        qty, unitPrice, unitCost, lineTotal: netLine(qty, unitPrice, 0), lineDiscount: 0, saleUnit,
      } as SaleItem];
    });
  };

  const handleVariantAdd = (variant: { id: string; label: string; price: number; cost?: number }) => {
    if (!variantProduct) return;
    addCartLine(variantProduct.id, variant.id, variant.label, variantProduct.name, 1, variant.price, variant.cost ?? variantProduct.cost, variantProduct.stockQty, !!variantProduct.isService, variantProduct.saleUnit);
    playTick();
    triggerToast(`${variantProduct.name} (${variant.label}) added`, 'success');
    setVariantProduct(null);
  };

  const handleServiceQtyAdd = (qty: number) => {
    if (!serviceQtyProduct) return;
    const p = serviceQtyProduct;
    addCartLine(p.id, undefined, undefined, p.name, qty, p.price, p.cost, p.stockQty, true, p.saleUnit);
    playTick();
    triggerToast(`${p.name} (${unitLabel(qty, p.saleUnit)}) added`, 'success');
    setServiceQtyProduct(null);
  };

  const requestCompleteSaleRef = useRef<() => void>(() => {});

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') { e.preventDefault(); setIsScannerOpen(true); }
      if (e.key === 'F2') {
        e.preventDefault();
        if (confirmOpenRef.current) document.getElementById('tour-confirm-btn')?.focus();
        else requestCompleteSaleRef.current();
      }
      if (e.ctrlKey && e.key === '/') { e.preventDefault(); setShowKeyboardHelp(true); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleBarcodeScanned = (barcode: string) => {
    const product = catalog.find(p => p.barcode === barcode || p.imei === barcode || p.id === `prod-${barcode}`);
    if (product) {
      handleAddToCart(product);
      triggerToast(`Added: ${product.name}`, 'success');
      setIsScannerOpen(false);
    } else {
      playError();
      triggerToast(`Product not found (${barcode})`, 'error', {
        label: 'Custom item',
        onClick: () => setIsCustomChargeOpen(true),
      });
    }
  };

  // A USB or Bluetooth scanner is a keyboard: it types the code and presses
  // Enter. In the search box that must add the item, not just filter to it.
  const scanRef = useRef(handleBarcodeScanned);
  scanRef.current = handleBarcodeScanned;
  const handleSearchEnter = () => {
    const code = searchQuery.trim();
    const known = catalog.some(p => p.barcode === code || p.imei === code);
    if (!code || !(known || /^\d{8,}$/.test(code))) return;
    handleBarcodeScanned(code);
    setSearchQuery('');
  };

  // With no box selected, only keys arriving faster than a person types count.
  useEffect(() => {
    let code = '';
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const now = Date.now();
      if (now - last > 50) code = '';
      last = now;
      if (e.key === 'Enter') {
        if (code.length >= 6) { e.preventDefault(); scanRef.current(code); }
        code = '';
      } else if (e.key.length === 1) code += e.key;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleAdjustQty = (productId: string, variantId: string | undefined, delta: number) => {
    const product = products.find(p => p.id === productId);
    const key = `${productId}::${variantId || ''}`;
    // A minus on the LAST unit is a delete, and it happened with no question
    // asked: the card is also the add target, so the finger aimed at the middle
    // of the product lands here and the line is gone. Deletions get the same
    // two-tap confirm the x button uses.
    if (delta < 0) {
      const line = cart.find(i => `${i.productId}::${i.variantId || ''}` === key);
      if (line && line.qty + delta <= 0) {
        handleRemoveItem(productId, variantId);
        return;
      }
    }
    setCart(prev => prev.map(item => {
      if (`${item.productId}::${item.variantId || ''}` === key) {
        const nextQty = Math.round((item.qty + delta) * 1000) / 1000;
        if (nextQty <= 0) return null;
        if (product && nextQty > product.stockQty && !product.isService) {
          triggerToast(`Cannot exceed remaining stock (${product.stockQty})!`, 'error');
          return item;
        }
        const disc = Math.min(item.lineDiscount || 0, nextQty * item.unitPrice);
        return { ...item, qty: nextQty, lineDiscount: disc, lineTotal: Math.max(0, Math.round(nextQty * item.unitPrice - disc)) };
      }
      return item;
    }).filter(Boolean) as SaleItem[]);
    setRemoveConfirmId(null);
  };

  // Per-line haggle: knock UGX off one row (empty clears). Clamped to the
  // line gross so a line can never go negative. Shows as "−X off" on the row.
  const handleLineDiscount = async (productId: string, variantId: string | undefined) => {
    const key = `${productId}::${variantId || ''}`;
    const item = cart.find(i => `${i.productId}::${i.variantId || ''}` === key);
    if (!item) return;
    const gross = Math.round(item.qty * item.unitPrice);
    const raw = await promptDialog({ title: 'Line discount', message: `Discount off ${item.productName}? UGX or % (max ${gross.toLocaleString()}). Empty clears.`, defaultValue: item.lineDiscount ? String(item.lineDiscount) : '', placeholder: '0 or 10%', confirmLabel: 'Apply' });
    if (raw === null) return;
    const trimmed = raw;
    if (trimmed === '') {
      setCart(prev => prev.map(i =>
        `${i.productId}::${i.variantId || ''}` === key
          ? { ...i, lineDiscount: 0, lineTotal: gross }
          : i
      ));
      triggerToast('Line discount cleared', 'info');
      return;
    }
    // "10%" = percent of the line gross, plain number = UGX off.
    const isPct = trimmed.endsWith('%');
    const val = isPct
      ? Math.round(gross * Math.min(100, Math.max(0, parseFloat(trimmed) || 0)) / 100)
      : Math.round(parseFloat(trimmed) || 0);
    if (val < 0 || val > gross) {
      playError();
      triggerToast(`Enter 0 – ${gross.toLocaleString()} UGX`, 'error');
      return;
    }
    setCart(prev => prev.map(i =>
      `${i.productId}::${i.variantId || ''}` === key
        ? { ...i, lineDiscount: val, lineTotal: gross - val }
        : i
    ));
    triggerToast(val > 0 ? `−${formatCurrency(val)} off ${item.productName}` : `Line discount cleared`, val > 0 ? 'success' : 'info');
  };

  // Direct qty edit (tap the qty pill → type → Enter). Takes the RAW string so
  // a typo or empty field can never nuke the line: only an explicit "0"
  // removes it, anything else unparseable just closes the editor and keeps
  // the old qty. Fractions (2.5 kg) round to 3 decimals via parseQty.
  const handleDirectQtyChange = (productId: string, variantId: string | undefined, raw: string) => {
    const key = `${productId}::${variantId || ''}`;
    const trimmed = raw.trim();
    if (trimmed === '') { setEditingItemId(null); return; }
    const val = parseQty(trimmed);
    if (val <= 0) {
      if (/^0+(\.0+)?$/.test(trimmed)) handleRemoveItem(productId, variantId);
      else { playError(); triggerToast('How many? Type a number like 2 or 2.5', 'error'); }
      setEditingItemId(null);
      return;
    }
    const product = products.find(p => p.id === productId);
    if (product && val > product.stockQty && !product.isService) {
      triggerToast(`Only ${product.stockQty} remaining in stock!`, 'error');
      setEditingItemId(null);
      return;
    }
    setCart(prev => prev.map(item => {
      if (`${item.productId}::${item.variantId || ''}` === key) {
        const disc = Math.min(item.lineDiscount || 0, val * item.unitPrice);
        return { ...item, qty: val, lineDiscount: disc, lineTotal: Math.max(0, Math.round(val * item.unitPrice - disc)) };
      }
      return item;
    }));
    setEditingItemId(null);
  };

  // Two taps for EVERY line, not only lines of two or more. The mobile sheet
  // has no "Clear cart" at all, so removing one line with one tap WAS the
  // destructive path on a phone — and the x sits at the far right edge, which is
  // exactly where a thumb goes.
  const handleRemoveItem = (productId: string, variantId: string | undefined) => {
    const key = `${productId}::${variantId || ''}`;
    const item = cart.find(i => `${i.productId}::${i.variantId || ''}` === key);
    if (item && removeConfirmId !== key) {
      setRemoveConfirmId(key);
      return;
    }
    setCart(prev => prev.filter(item => `${item.productId}::${item.variantId || ''}` !== key));
    setRemoveConfirmId(null);
  };

  const roundUgx = (value: number) => Math.round((Number(value) || 0) + Number.EPSILON);
  const subtotal = roundUgx(cart.reduce((acc, item) => acc + item.lineTotal, 0));
  const discountNum = roundUgx(discountType === 'percent'
    ? Math.min(parseFloat(discount) || 0, 100) / 100 * subtotal
    : Math.min(Math.max(0, parseFloat(discount) || 0), subtotal));
  const total = Math.max(0, subtotal - discountNum);
  // Credit without a name is money given to nobody — block it everywhere
  // (buttons + F2 + confirm modal) until the collector is named.
  const creditNameless = paymentMethod === 'Credit / Book' && customerName.trim() === '';
  // Split tender: leg 1 typed, leg 2 = remainder. Both legs must be positive
  // and different methods (same-method twice is just one payment).
  const splitLeg1 = roundUgx(parseFloat(splitLeg1Amount) || 0);
  const splitLeg2 = roundUgx(total - splitLeg1);
  const splitValid = paymentMethod !== 'Split' || (
    total > 0 && splitLeg1 > 0 && splitLeg2 > 0 && splitLeg1Method !== splitLeg2Method
  );
  const changeDue = paymentMethod === 'Cash' && total > 0 ? Math.max(0, (parseFloat(customCashReceived) || 0) - total) : 0;
  const isDisabled = isCompleting || cart.length === 0 || !cartDraftReady || !checkoutDraftHydrated || creditNameless || !splitValid || (paymentMethod === 'Cash' && customCashReceived !== '' && parseFloat(customCashReceived) < total);
  const disabledReason = cart.length === 0
    ? 'Cart is empty'
    : !cartDraftReady || !checkoutDraftHydrated
    ? 'Loading the saved cart — one moment'
    : creditNameless
    ? 'Add the customer name — credit needs someone to collect from'
    : !splitValid
    ? 'Split legs must add up to the total (two methods)'
    : (paymentMethod === 'Cash' && customCashReceived !== '' && parseFloat(customCashReceived) < total)
    ? `Need ${formatCurrency(total - parseFloat(customCashReceived))} more`
    : '';
  const tax = 0;

  // Regulars reward: a named customer on a reward visit gets a one-tap
  // percent-off offer. Never auto-applies; hides once any manual discount
  // is set so it can never overwrite the cashier's own math.
  const loyaltyN = clampEveryN(settings?.loyaltyEveryN);
  const loyaltyP = clampPct(settings?.loyaltyPct);
  const loyaltyName = customerName.trim();
  const loyaltyPast = useMemo(
    () => (loyaltyName ? pastVisits(salesHistory || [], loyaltyName) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [salesHistory, loyaltyName],
  );
  const loyaltyDue = loyaltyName !== '' && isRewardVisit(loyaltyPast, loyaltyN);
  const loyaltyLeft = visitsToReward(loyaltyPast, loyaltyN);
  const manualDiscountSet = (parseFloat(discount) || 0) > 0;
  const showLoyalty = loyaltyName !== '' && cart.length > 0 && !manualDiscountSet;
  // Regulars directory (server-shared) — VIP standing discounts at the till.
  const matchedProfile = findProfile(customers, customerName);
  const showVipOffer = matchedProfile && (matchedProfile.discountPct || 0) > 0 && cart.length > 0 && !manualDiscountSet;
  const applyVip = () => {
    if (!matchedProfile) return;
    setDiscountType('percent');
    setDiscount(String(Math.min(50, matchedProfile.discountPct || 0)));
    triggerToast(`${matchedProfile.discountPct}% regular discount for ${matchedProfile.name}`, 'success');
  };
  const applyLoyalty = () => {
    setDiscountType('percent');
    setDiscount(String(loyaltyP));
    triggerToast(`Regular reward: ${loyaltyP}% off for ${loyaltyName} (visit ${loyaltyPast + 1})`, 'success');
  };

  // Money strip removed: the briefing card already shows today's takings.

  const requestCompleteSale = () => {
    if (isCompleting) return;
    if (!cartDraftReady || !checkoutDraftHydrated) {
      triggerToast('Loading the saved cart — one moment', 'info');
      return;
    }
    if (cart.length === 0) {
      playError();
      triggerToast('Add items to the cart first', 'error');
      return;
    }
    setCheckoutState('idle');
    // Cash for the listed price is the everyday sale: one tap. Ask again only
    // where a mistake costs real money or something still has to be typed.
    const usesPhoneMoney = paymentMethod === 'MTN MoMo' || paymentMethod === 'Airtel Money'
      || (paymentMethod === 'Split' && (splitLeg1Method !== 'Cash' || splitLeg2Method !== 'Cash'));
    const discounted = discountNum > 0 || cart.some(i => (i.lineDiscount || 0) > 0);
    if (paymentMethod === 'Credit / Book' || usesPhoneMoney || discounted || total >= CONFIRM_FROM_UGX) {
      setShowConfirmSale(true);
      return;
    }
    void completeOnce();
  };
  // A double tap must not ring the sale twice while the first is still saving.
  const completeOnce = async (): Promise<ConfirmSaleResult> => {
    if (completingRef.current) return false;
    completingRef.current = true;
    try {
      return await handleCompleteSale();
    } finally {
      completingRef.current = false;
    }
  };
  requestCompleteSaleRef.current = requestCompleteSale;

  const closeConfirmSale = () => {
    if (isCompleting) return;
    setShowConfirmSale(false);
    setCheckoutState('idle');
  };

  const handleCompleteSale = async (): Promise<ConfirmSaleResult> => {
    if (!cartDraftReady || !checkoutDraftHydrated) {
      triggerToast('Loading the saved cart — one moment', 'info');
      return false;
    }
    // Any async draft/pending read that resolves after this point belongs to
    // the previous checkout generation and must not repopulate the cart or
    // show an "unfinished sale" banner while this save is in progress.
    checkoutStartedRef.current = true;
    checkoutDraftTouched.current = true;
    if (isCompleting) return false;
    if (cart.length === 0) { playError(); triggerToast('Add items to the cart first', 'error'); return false; }
    // F2 / QuickSale bypass the disabled buttons, so the name gate lives here too.
    if (paymentMethod === 'Credit / Book' && customerName.trim() === '') {
      playError();
      triggerToast('Add the customer name first — credit needs someone to collect from', 'error');
      return false;
    }

    // Re-validate stock against the live catalog. The cart can go stale across
    // tab switches or stock edits, so never sell more than is actually there.
    const oversold: string[] = [];
    const clampedItems = cart.map(item => {
      const live = products.find(p => p.id === item.productId);
      if (live?.isService) return item;
      const available = live ? live.stockQty : item.qty;
      if (item.qty > available) {
        oversold.push(`${item.productName} (need ${item.qty}, have ${available})`);
        return { ...item, qty: Math.max(0, available), lineTotal: Math.max(0, available) * item.unitPrice };
      }
      return item;
    });
    const itemsToSell = clampedItems.filter(i => i.qty > 0);
    const saleSubtotal = roundUgx(itemsToSell.reduce((acc, item) => acc + item.lineTotal, 0));
    const saleDiscount = roundUgx(discountType === 'percent'
      ? Math.min(parseFloat(discount) || 0, 100) / 100 * saleSubtotal
      : Math.min(Math.max(0, parseFloat(discount) || 0), saleSubtotal));
    const saleTotal = Math.max(0, saleSubtotal - saleDiscount);
    // Big-discount gate: above the manager-set line it needs a manager PIN.
    // Counts per-line haggles + the cart discount together.
    const givenTotal = saleDiscount + itemsToSell.reduce((a, i) => a + (i.lineDiscount || 0), 0);
    const pinAbove = Math.max(0, settings?.discountPinAbove || 0);
    if (pinAbove > 0 && givenTotal > pinAbove && onRequirePin) {
      const ok = await onRequirePin(`Discount ${formatCurrency(givenTotal)} is above ${formatCurrency(pinAbove)} — a manager must sign in to allow it:`);
      if (!ok) return false;
    }
    if (oversold.length > 0) {
      setCart(clampedItems);
      if (itemsToSell.length === 0) {
        playError();
        triggerToast(`Out of stock: ${oversold.join(', ')}`, 'error');
        return false;
      }
      triggerToast(`Stock shortage — selling available only: ${oversold.join(', ')}`, 'error');
    }

    // Morning-make items (e.g. chapatis) need either today's batch or leftover
    // cover (yesterday's tray minus sold/expired). Selling beyond that is
    // reported to the boss, which keeps the theft hole visible.
    try {
      const dayKey = todayLocalKey();
      let opening: Map<string, number> | undefined;
      try {
        opening = openingForDay(products, productionRegisters, salesHistory, wastageLogs, dayKey);
      } catch {
        opening = undefined;
      }
      const missing = findMissingProduction(
        itemsToSell.map(i => ({ productId: i.productId, productName: i.productName, qty: i.qty })),
        products,
        productionRegisters,
        wastageLogs,
        dayKey,
        ['Eatery'],
        opening,
        salesHistory,
      );
      const allowed = batchAllowedToday(dayKey);
      const unasked = missing.filter(m => !allowed.has(m.productId));
      // Today's batch says nothing about a sale from an earlier day.
      if (unasked.length > 0 && !pastDay) {
        const names = unasked.map(m => `${m.productName} ×${m.qtySold}`).join(', ');
        // Never stop the sale: the boss is told, the seller is reminded, once a day.
        triggerToast(`No batch logged today for ${unasked.map(m => m.productName).join(', ')}`, 'info');
        allowBatchToday(dayKey, unasked.map(m => m.productId));
        try {
          pushNotice(
            'no-production',
            `Sold more than was made: ${names}`,
            `${staffName || 'Someone'} sold ${names}, more than today's batch and leftovers. Log the batch if it was made.`,
            `noprod:${todayLocalKey()}:${unasked.map(m => m.productId).join(',').slice(0, 80)}`,
            { action: { label: 'Log batch', tab: 'sales' } },
          );
        } catch {}
      }
    } catch {}

    setCheckoutState('saving');
    const cashPaidNum = parseFloat(customCashReceived);
    // Underpaid-Cash guard: desktop/mobile buttons disable short-pay, but
    // QuickSale + F2 bypassed them. Block here so no path can sell at a loss.
    if (paymentMethod === 'Cash' && customCashReceived !== '' && !isNaN(cashPaidNum) && cashPaidNum < saleTotal) {
      setCheckoutState('error');
      playError();
      triggerToast(`Still need ${formatCurrency(saleTotal - cashPaidNum)} — collect it or lower the total`, 'error');
      return false;
    }
    // Split guard (F2 bypasses the disabled button): legs must be positive,
    // different methods, and sum exactly to the total.
    let splitTenders: SplitTender[] | undefined;
    if (paymentMethod === 'Split') {
      const a = roundUgx(parseFloat(splitLeg1Amount) || 0);
      const b = roundUgx(saleTotal - a);
      if (!(saleTotal > 0 && a > 0 && b > 0 && splitLeg1Method !== splitLeg2Method)) {
        setCheckoutState('error');
        playError();
        triggerToast('Make both legs add up to the total', 'error');
        return false;
      }
      splitTenders = [
        { method: splitLeg1Method, amount: a },
        { method: splitLeg2Method, amount: b },
      ];
    }
    let changeMsg = '';
    if (paymentMethod === 'Cash' && !isNaN(cashPaidNum) && cashPaidNum >= saleTotal) {
      changeMsg = ` Change: ${formatCurrency(cashPaidNum - saleTotal)}`;
    }
    const recoverySale = pendingMatchesCart ? pendingRecovery : null;
    if (pendingRecovery && !recoverySale) {
      setPendingRecovery(null);
      clearPending();
    }
    // Two and a half seconds, then the local counter. The server renumbers a
    // "Temp #" when the sale lands, so the receipt is only briefly behind
    // rather than the sale being stuck behind a round-trip.
    let orderNumber: string | undefined = recoverySale?.orderNumber || (await nextOrderNumber()) || undefined;
    if (!orderNumber) orderNumber = localOrderNumber();
    const saleId = recoverySale?.id || `sale-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const newSale: Sale = {
      id: saleId,
      clientWriteId: recoverySale?.clientWriteId || `${saleId}:checkout`,
      orderNumber,
      timestamp: recoverySale?.timestamp || (pastDay ? moveToDay(new Date().toISOString(), pastDay) : new Date().toISOString()),
      backdated: recoverySale ? recoverySale.backdated : pastDay ? true : undefined,
      items: itemsToSell, subtotal: saleSubtotal, tax, total: saleTotal, paymentMethod,
      splitTenders,
      customerName: customerName.trim() || undefined,
      tenderedAmount: paymentMethod === 'Cash' && cashPaidNum >= saleTotal && saleTotal > 0 ? cashPaidNum : undefined,
      paymentReference: paymentMethod !== 'Cash' && paymentMethod !== 'Credit / Book' ? paymentReference.trim() || undefined : undefined,
      creditDue: paymentMethod === 'Credit / Book' ? creditDue || undefined : undefined,
      discount: saleDiscount > 0 ? saleDiscount : undefined,
      staffName: staffName?.trim() || undefined,
      branch: tillBranch || undefined,
    };
    setPendingRecovery(newSale);
    await savePending(newSale).catch(() => {});
    let saveResult: SaleSaveResult | void;
    try {
      saveResult = await onAddSale(newSale);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save sale — your cart is still here. Try again.';
      setCart(clampedItems);
      setCheckoutState('error');
      playError();
      triggerToast(message, 'error');
      return false;
    }
    if (saveResult?.status === 'failed') {
      setPendingRecovery(null);
      await clearPending();
      setCart(clampedItems);
      setCheckoutState('error');
      playError();
      triggerToast(saveResult.error || 'Failed to save sale — your cart is still here. Try again.', 'error');
      return false;
    }
    const saveStatus: 'saved' | 'queued' = saveResult?.status === 'queued' ? 'queued' : 'saved';
    setPendingRecovery(null);
    await clearPending();
    try {
      localStorage.setItem('boss_pos_last_sale', JSON.stringify(itemsToSell));
      setLastSaleItems(itemsToSell);
    } catch { /* ignore */ }
    setCart([]);
    setCustomCashReceived('');
    setDiscount('');
    // Whoever owes money goes into Regulars, so their number is there to chase.
    if (paymentMethod === 'Credit / Book' && newSale.customerName && onSaveCustomer) {
      const existing = findProfile(customers, newSale.customerName);
      const phone = customerPhone.trim();
      if (!existing) {
        void onSaveCustomer({ id: `cust-${Date.now()}`, name: newSale.customerName, phone: phone || undefined, createdAt: new Date().toISOString() });
      } else if (phone && phone !== existing.phone) {
        void onSaveCustomer({ ...existing, phone });
      }
    }
    setCustomerName('');
    setCustomerPhone('');
    setCreditDue('');
    setPaymentReference('');
    setPaymentMethod(defaultPaymentMethod());
    setSplitLeg1Amount('');
     setIsMobileCartOpen(false);
     clearCheckoutDraft();
     await clearActiveCheckoutDraft(effectiveDraftScope);
     setCheckoutState(saveStatus);
    const savedSale = saveResult?.sale || newSale;
    setShowConfirmSale(false);
    setReceiptFresh(true);
    setReprintSale(savedSale);
    playChargeFeedback();
    // The receipt on screen already says it saved, with the change. Only a sale
    // still waiting for the network needs words of its own.
    if (saveStatus === 'queued') triggerToast(`${orderNumber} saved on this phone — it will send when online${changeMsg}`, 'info');
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndoSaleId(newSale.id);
    undoTimer.current = setTimeout(() => setUndoSaleId(null), 10_000);
    return { status: saveStatus, sale: savedSale };
  };
  // Save the current cart as a contractor quotation (not a sale). Syncs to
  // the server (offline-safe: the api layer queues and echoes); rolls back
  // on a real failure. Converting brings items back to ring the sale later.
  const savingQuoteRef = useRef(false);
  const saveQuote = async () => {
    if (savingQuoteRef.current) return;
    if (cart.length === 0) { triggerToast('Cart is empty — nothing to quote', 'error'); return; }
    savingQuoteRef.current = true;
    const q: Quote = {
      id: `q-${Date.now()}`,
      customerName: customerName.trim(),
      customerPhone: '',
      items: cart.map(i => ({ ...i })),
      discount: discountNum,
      total,
      createdAt: new Date().toISOString(),
      clientWriteId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };
    setQuotes(prev => [q, ...prev]);
    try {
      const saved = await quoteApi.create(q);
      setQuotes(prev => prev.map(x => x.id === q.id ? { ...saved, items: Array.isArray(saved.items) && saved.items.length ? saved.items : x.items } : x));
      triggerToast('Quote saved — convert it when they agree', 'success');
    } catch {
      setQuotes(prev => prev.filter(x => x.id !== q.id));
      triggerToast('Failed to save quote — not added', 'error');
    } finally {
      savingQuoteRef.current = false;
    }
  };

  const convertQuote = (q: Quote) => {
    // Quotes go stale (price changed since) — reprice live like parked carts.
    const { cart: fresh, changed } = reconcileCartPrices(q.items.map(i => ({ ...i })), catalog);
    setPendingRecovery(null);
    clearPending();
    setCart(fresh);
    setCustomerName(q.customerName);
    setDiscountType('fixed');
    setDiscount(q.discount > 0 ? String(q.discount) : '');
    setShowQuotes(false);
    triggerToast(changed ? 'Quote loaded — prices updated to today’s' : 'Quote loaded — charge to complete the sale', changed ? 'info' : 'success');
  };

  // One-tap cash sale for street mode. Mirrors the core of handleCompleteSale
  // minus cart/discount/confirm/receipt — speed is the whole point.
  const streetSell = async (product: Product) => {
    if (streetInFlight.current.has(product.id)) return;
    streetInFlight.current.add(product.id);
    try {
    try {
      if (expiryStatus(product.expiryDate) === 'expired') {
        triggerToast(`${product.name} is EXPIRED — do not sell`, 'error');
        return;
      }
    } catch {}
    const item: SaleItem = {
      productId: product.id, productName: product.name, qty: 1,
      unitPrice: product.price, unitCost: product.cost, lineTotal: product.price,
    };
    let orderNumber = await nextOrderNumber();
    if (!orderNumber) orderNumber = localOrderNumber();
    const saleId = `sale-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const newSale: Sale = {
      id: saleId, clientWriteId: `${saleId}:street`, orderNumber, timestamp: new Date().toISOString(),
      items: [item], subtotal: product.price, tax: 0, total: product.price, paymentMethod: 'Cash',
      staffName: staffName?.trim() || undefined,
      branch: tillBranch || undefined,
    };
    await savePending(newSale).catch(() => {});
    setPendingRecovery(newSale);
    let saveResult: SaleSaveResult | void;
    try {
      saveResult = await onAddSale(newSale);
    } catch (err) {
      clearPending();
      setPendingRecovery(null);
      const message = err instanceof Error ? err.message : 'Failed to save street sale';
      triggerToast(message, 'error');
      playError();
      return;
    }
    if (saveResult?.status === 'failed') {
      clearPending();
      setPendingRecovery(null);
      triggerToast(saveResult.error || 'Failed to save street sale', 'error');
      playError();
      return;
    }
    clearPending();
    setPendingRecovery(null);
    setStreetCount(c => c + 1);
    setStreetTotal(t => t + product.price);
    setReceiptFresh(true);
    setReprintSale(saveResult?.sale || newSale);
    playChargeFeedback();
    triggerToast(`${product.name} ${saveResult?.status === 'queued' ? 'queued' : 'sold'} • ${formatCurrency(product.price)}`, 'success');
    } finally {
      streetInFlight.current.delete(product.id);
    }
  };

  const repeatLastSale = () => {
    if (!lastSaleItems || lastSaleItems.length === 0) return;
    const live = lastSaleItems.filter(item => {
      const p = catalog.find(x => x.id === item.productId);
      return !!p && (p.isService || p.stockQty >= item.qty);
    });
    if (live.length === 0) { triggerToast("Last sale cannot repeat — those items are out of stock", 'error'); return; }
    setPendingRecovery(null);
    clearPending();
    setCart(live);
    if (live.length < lastSaleItems.length) triggerToast('Some items out of stock — added what is available', 'info');
  };

  // Only the label: the category itself is stored data.
  const categoryLabel = (c: string) => lang !== 'luganda' ? c : c === 'Eatery' ? 'Emmere' : c === 'Drinks' ? 'Ebyokunywa' : c;

  const renderCartItem = (item: SaleItem) => {
    const lineKey = `${item.productId}::${item.variantId || ''}`;
    const isEditing = editingItemId === lineKey;
    const isRemoveConfirm = removeConfirmId === lineKey;
    return (
      <div key={lineKey} className="bg-[#0A0A0A] border border-white/5 p-4 rounded-2xl flex flex-col justify-between gap-3">
        <div className="flex justify-between items-start gap-2">
          <div className="min-w-0">
            <span className="text-sm font-semibold text-zinc-100 break-words block leading-snug" title={item.productName}>{item.productName}</span>
            {item.variantLabel && <span className="text-[11px] text-zinc-500 font-medium block truncate">{item.variantLabel}</span>}
            {(item.lineDiscount || 0) > 0 && <span className="text-[11px] text-purple-300 font-bold block tabular-nums">−{formatCurrency(item.lineDiscount || 0)} off</span>}
          </div>
          <p className="text-sm font-bold text-gold-brand font-display shrink-0">{formatCurrency(item.lineTotal)}</p>
        </div>
        <div className="flex justify-between items-center">
          {isEditing ? (
            <div className="flex items-center gap-2">
              <input type="number" step="any" min="0" autoFocus value={editingQtyValue}
                onChange={(e) => setEditingQtyValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleDirectQtyChange(item.productId, item.variantId, editingQtyValue);
                  if (e.key === 'Escape') setEditingItemId(null);
                }}
                className="w-16 bg-zinc-900 border border-gold-brand text-gold-light rounded text-center text-sm h-11 p-1 focus:outline-none" />
              <button onClick={() => handleDirectQtyChange(item.productId, item.variantId, editingQtyValue)}
                aria-label={`Set quantity for ${item.productName}`}
                className="p-2 bg-gold-brand text-black rounded text-sm hover:opacity-90 cursor-pointer touch-target"><Check className="w-4 h-4" /></button>
            </div>
          ) : (
            // Mistake 14: unit lives INSIDE qty selector, not in product title.
            <button onClick={() => { setEditingItemId(lineKey); setEditingQtyValue(String(item.qty)); }}
              aria-label={`Edit quantity of ${item.productName}, currently ${item.saleUnit ? unitLabel(item.qty, item.saleUnit) : item.qty}`}
              className="text-xs font-semibold text-zinc-300 bg-zinc-900 hover:text-gold-brand hover:bg-zinc-800 px-3 py-1.5 rounded-lg cursor-pointer transition-all touch-target tabular-nums">
              {item.saleUnit ? unitLabel(item.qty, item.saleUnit) : `${item.qty} × ${formatCurrency(item.unitPrice)}`}
            </button>
          )}
          <div className="flex items-center gap-1.5">
            {!simpleTill && (
            <button onClick={() => handleLineDiscount(item.productId, item.variantId)}
              title="Discount off this line only" aria-label={`Discount off ${item.productName}`}
              className={`touch-target rounded-lg flex items-center justify-center transition-all cursor-pointer text-xs font-black ${(item.lineDiscount || 0) > 0 ? 'bg-purple-950/40 text-purple-300 border border-purple-600/40' : 'bg-zinc-900 text-zinc-500 hover:text-purple-300'}`}>%</button>
            )}
            <button onClick={() => handleAdjustQty(item.productId, item.variantId, -1)}
              aria-label={`Decrease quantity of ${item.productName}`}
              className="touch-target bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg flex items-center justify-center transition-all cursor-pointer"><Minus className="w-4 h-4" /></button>
            <button onClick={() => handleAdjustQty(item.productId, item.variantId, 1)}
              aria-label={`Increase quantity of ${item.productName}`}
              className="touch-target bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg flex items-center justify-center transition-all cursor-pointer"><Plus className="w-4 h-4" /></button>
            {isRemoveConfirm ? (
              <div className="flex items-center gap-1">
                <button onClick={() => handleRemoveItem(item.productId, item.variantId)}
                  aria-label={`Confirm remove ${item.productName} from cart`}
                  className="touch-target bg-rose-600 text-white rounded-lg flex items-center justify-center text-xs font-black cursor-pointer">Yes</button>
                <button onClick={() => setRemoveConfirmId(null)}
                  aria-label={`Keep ${item.productName} in cart`}
                  className="touch-target bg-zinc-800 text-zinc-400 rounded-lg flex items-center justify-center text-xs font-bold cursor-pointer">No</button>
              </div>
            ) : (
              <button onClick={() => handleRemoveItem(item.productId, item.variantId)}
                aria-label={`Remove ${item.productName} from cart`}
                className="touch-target bg-rose-950/20 hover:bg-rose-950 hover:text-rose-400 text-rose-500 rounded-lg flex items-center justify-center transition-all cursor-pointer"><Trash2 className="w-4 h-4" /></button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Compact cart row for the mobile sheet + QuickSale footer. Same guarantees
  // as the desktop row: first tap on remove arms a Yes/No confirm (so a
  // qty>1 line can't be wiped by a stray tap), and the qty pill opens an
  // inline editor that accepts fractions (2.5 kg) via handleDirectQtyChange.
  const renderCompactCartRow = (item: SaleItem, onDark: boolean) => {
    const lineKey = `${item.productId}::${item.variantId || ''}`;
    const isEditing = editingItemId === lineKey;
    const isRemoveConfirm = removeConfirmId === lineKey;
    const qtyText = item.saleUnit ? unitLabel(item.qty, item.saleUnit) : String(item.qty);
    return (
      <div key={lineKey} className={`${onDark ? 'bg-[#141414]' : 'bg-[#0A0A0A]'} border border-white/5 p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2`}>
        <div className="flex-1 min-w-[96px]">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-zinc-100 break-words leading-snug">{item.productName}</h4>
            {item.variantLabel && <p className="text-xs text-zinc-500 font-medium break-words">{item.variantLabel}</p>}
            {(item.lineDiscount || 0) > 0 && <p className="text-xs text-purple-300 font-bold">−{formatCurrency(item.lineDiscount || 0)} off</p>}
          </div>
          <p className="text-sm text-gold-brand font-bold tabular-nums">{formatCurrency(item.lineTotal)}</p>
        </div>
        {isEditing ? (
          <div className="flex items-center justify-end gap-1.5">
            <input type="number" step="any" min="0" autoFocus value={editingQtyValue}
              onChange={(e) => setEditingQtyValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleDirectQtyChange(item.productId, item.variantId, editingQtyValue);
                if (e.key === 'Escape') setEditingItemId(null);
              }}
              aria-label={`Quantity for ${item.productName}`}
              className="w-16 bg-zinc-900 border border-gold-brand text-gold-light rounded-lg text-center text-sm h-11 p-1 focus:outline-none tabular-nums" />
            <button onClick={() => handleDirectQtyChange(item.productId, item.variantId, editingQtyValue)}
              aria-label={`Set quantity for ${item.productName}`}
              className="touch-target bg-gold-brand text-black rounded-xl flex items-center justify-center cursor-pointer"><Check className="w-4 h-4" /></button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-1 ml-auto">
            {!simpleTill && showMore && (
            <button onClick={() => handleLineDiscount(item.productId, item.variantId)}
              title="Discount off this line only" aria-label={`Discount off ${item.productName}`}
              className={`touch-target rounded-xl flex items-center justify-center text-xs font-black cursor-pointer ${((item.lineDiscount || 0) > 0) ? 'bg-purple-950/40 text-purple-300 border border-purple-600/40' : 'bg-zinc-900 text-zinc-500'}`}>%</button>
            )}
            <button onClick={() => handleAdjustQty(item.productId, item.variantId, -1)}
              aria-label={`Decrease quantity of ${item.productName}`}
              className="touch-target bg-zinc-900 hover:bg-zinc-800 text-zinc-400 rounded-xl flex items-center justify-center text-lg font-bold cursor-pointer">-</button>
            <button onClick={() => { setEditingItemId(lineKey); setEditingQtyValue(String(item.qty)); }}
              aria-label={`Edit quantity of ${item.productName}, currently ${qtyText}`}
              title="Tap to type an exact quantity (fractions allowed)"
              className="text-sm font-bold text-white min-w-[44px] min-h-[44px] px-1 text-center tabular-nums rounded-xl hover:bg-zinc-900 cursor-pointer">{qtyText}</button>
            <button onClick={() => handleAdjustQty(item.productId, item.variantId, 1)}
              aria-label={`Increase quantity of ${item.productName}`}
              className="touch-target bg-zinc-900 hover:bg-zinc-800 text-zinc-400 rounded-xl flex items-center justify-center text-lg font-bold cursor-pointer">+</button>
            {isRemoveConfirm ? (
              <>
                <button onClick={() => handleRemoveItem(item.productId, item.variantId)}
                  aria-label={`Confirm remove ${item.productName} from cart`}
                  className="touch-target bg-rose-600 text-white rounded-xl flex items-center justify-center text-xs font-black cursor-pointer px-2">Yes</button>
                <button onClick={() => setRemoveConfirmId(null)}
                  aria-label={`Keep ${item.productName} in cart`}
                  className="touch-target bg-zinc-800 text-zinc-400 rounded-xl flex items-center justify-center text-xs font-bold cursor-pointer px-2">No</button>
              </>
            ) : showMore && (
              <button onClick={() => handleRemoveItem(item.productId, item.variantId)}
                aria-label={`Remove ${item.productName} from cart`}
                className="touch-target bg-rose-950/20 hover:bg-rose-950/40 text-rose-400 rounded-xl flex items-center justify-center text-lg font-bold cursor-pointer">x</button>
            )}
          </div>
        )}
      </div>
    );
  };

  // Split-tender editor shared by desktop cart, mobile sheet and Quick Sale:
  // leg 1 typed (method + amount), leg 2 auto = remainder. Cash-like only.
  const SPLIT_METHODS: SplitTender['method'][] = ['Cash', 'MTN MoMo', 'Airtel Money'];
  const renderSplitEditor = (onDark: boolean) => (
    <div className={`${onDark ? 'bg-[#141414]' : 'bg-[#0A0A0A]'} border border-white/5 p-3 rounded-2xl space-y-2 mt-2`}>
      {([1, 2] as const).map(leg => {
        const isFirst = leg === 1;
        const method = isFirst ? splitLeg1Method : splitLeg2Method;
        const setMethod = isFirst ? setSplitLeg1Method : setSplitLeg2Method;
        return (
          <div key={leg} className="flex items-center gap-2">
            <span className="text-[10px] font-black text-zinc-500 uppercase w-8 shrink-0">Leg {leg}</span>
            <div className="flex flex-1 bg-[#141414] rounded-lg border border-white/5 overflow-hidden">
              {SPLIT_METHODS.map(m => (
                <button key={m} onClick={() => setMethod(m)}
                  className={`flex-1 py-2 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${method === m ? 'bg-gold-brand text-black' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  {m === 'MTN MoMo' ? 'MTN' : m === 'Airtel Money' ? 'Airtel' : 'Cash'}
                </button>
              ))}
            </div>
            {isFirst ? (
              <input type="number" min="0" value={splitLeg1Amount}
                onChange={(e) => setSplitLeg1Amount(e.target.value)}
                aria-label="First leg amount"
                placeholder={String(total)}
                className="w-24 bg-[#141414] border border-white/5 text-gold-brand font-black text-right rounded-lg px-2 py-2 text-xs focus:outline-none focus:border-gold-brand h-9 tabular-nums" />
            ) : (
              <span className="w-24 text-right text-xs font-black text-zinc-300 tabular-nums px-2" title="Remainder, automatic">
                {splitLeg2 >= 0 ? formatCurrency(splitLeg2) : '—'}
              </span>
            )}
          </div>
        );
      })}
      {!splitValid && total > 0 && (
        <p className="text-[10px] text-amber-400 font-bold uppercase">Legs must be positive, different methods, adding to {formatCurrency(total)}</p>
      )}
    </div>
  );

  const renderPaymentButtons = (onDark: boolean) => {
    const more = showMore || paymentMethod === 'Split';
    const choices: { name: PayMethod; label: string; icon: ReactNode }[] = [
      { name: 'Cash', label: t(lang, 'cash'), icon: <Coins className="w-6 h-6" /> },
      { name: 'MTN MoMo', label: 'MTN', icon: <Smartphone className="w-6 h-6 text-[#ffcc00]" /> },
      { name: 'Airtel Money', label: 'Airtel', icon: <Smartphone className="w-6 h-6 text-[#ff4b4b]" /> },
      ...(simpleTill && hideProfit ? [] : [{ name: 'Credit / Book' as PayMethod, label: t(lang, 'credit'), icon: <UserCheck className="w-6 h-6" /> }]),
      ...(simpleTill || !more ? [] : [{ name: 'Split' as PayMethod, label: 'Split', icon: <Split className="w-6 h-6" /> }]),
    ];
    return (
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }}>
        {choices.map(({ name, label, icon }) => (
          <button key={name} type="button" onClick={() => { setPaymentMethod(name); setCustomCashReceived(''); }}
            aria-pressed={paymentMethod === name}
            className={`${name === 'Cash' ? 'tour-cash-btn ' : ''}min-h-[64px] flex flex-col items-center justify-center gap-1 rounded-xl border-2 text-xs font-bold transition-all cursor-pointer active:scale-95 ${
              paymentMethod === name ? 'border-gold-brand bg-gold-brand/15 text-white' : `border-white/5 ${onDark ? 'bg-[#141414]' : 'bg-[#0A0A0A]'} text-zinc-400`
            }`}>
            {icon}
            <span className="truncate max-w-full">{label}</span>
          </button>
        ))}
      </div>
    );
  };

  const owesName = customerName.trim().toLowerCase();
  const alreadyOwes = owesName ? debtsByPerson(openDebts(salesHistory, creditPayments, creditEats)).find(p => p.key === owesName)?.total || 0 : 0;

  const renderCustomerField = (listId: string, onDark: boolean, dense = false) => (
    <div className={`${dense ? 'space-y-1' : 'space-y-2'} ${onDark ? 'bg-[#141414]' : 'bg-[#0A0A0A]'} border border-white/5 p-3 rounded-2xl`}>
      {!dense && (
        <label className="text-xs text-zinc-400 font-bold uppercase flex items-center gap-1.5">
          <User className="w-3.5 h-3.5" /> {paymentMethod === 'Credit / Book' ? `${t(lang, 'customerName')} *` : 'Customer name (optional)'}
        </label>
      )}
      <input type="text" list={knownCustomers.length > 0 ? listId : undefined}
        placeholder={paymentMethod === 'Credit / Book' ? t(lang, 'customerNameEx') : 'Regular? Enter name for reward'}
        aria-label={paymentMethod === 'Credit / Book' ? t(lang, 'customerName') : 'Customer name (optional)'}
        value={customerName} onChange={(e) => setCustomerName(e.target.value)}
        className={`w-full ${dense ? 'h-11' : 'h-11'} ${onDark ? 'bg-[#0A0A0A]' : 'bg-[#141414]'} border border-white/5 text-gold-light rounded-xl px-3 text-sm outline-none focus:border-gold-brand`} />
      {paymentMethod === 'Credit / Book' && alreadyOwes > 0 && (
        <p role="status" className="text-xs font-bold text-amber-300">{pick(lang, 'Already owes', 'Abanjibwa dda')} {formatCurrency(alreadyOwes)}</p>
      )}
      {showVipOffer && (
        <button type="button" onClick={applyVip}
          className={`w-full ${dense ? 'min-h-[44px]' : 'h-11'} rounded-xl bg-purple-950/40 border border-purple-600/50 text-purple-200 text-xs font-black uppercase tracking-wider hover:bg-purple-950/60 active:scale-[0.98] transition-all cursor-pointer`}>
          ★ {matchedProfile?.name} — apply {matchedProfile?.discountPct}% regular discount
        </button>
      )}
      {showLoyalty && (loyaltyDue ? (
        <button type="button" onClick={applyLoyalty}
          className={`w-full ${dense ? 'min-h-[44px]' : 'h-11'} rounded-xl bg-gold-brand/15 border border-gold-brand text-gold-brand text-xs font-black uppercase tracking-wider hover:bg-gold-brand/25 active:scale-[0.98] transition-all cursor-pointer`}>
          ★ Visit {loyaltyPast + 1} — apply {loyaltyP}% regular reward
        </button>
      ) : (
        <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Visit {loyaltyPast + 1} — reward in {loyaltyLeft}</p>
      ))}
    </div>
  );

  const renderCashField = (onDark: boolean, dense = false) => {
    if (paymentMethod !== 'Cash') return null;
    return (
      <div className={`${dense ? 'p-3' : 'p-4'} ${onDark ? 'bg-[#141414]' : 'bg-[#0A0A0A]'} border border-white/5 rounded-2xl space-y-3 mt-2`}>
        <div className="flex justify-between items-center gap-2">
          <span className="text-xs text-zinc-400 font-bold uppercase">{t(lang, 'cashReceived')}</span>
          <input type="number" min="0" inputMode="decimal" placeholder={t(lang, 'amount')} value={customCashReceived}
            onChange={(e) => setCustomCashReceived(e.target.value)} aria-label={t(lang, 'cashReceived')}
            className="w-28 bg-[#0A0A0A] border border-white/5 text-gold-brand font-black text-right rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-gold-brand h-11 tabular-nums" />
        </div>
        {featsOn('quickCash') && (
          <div className="grid grid-cols-3 gap-1.5">
            {(() => {
              return cashChoices(total).map(amount => (
                <button key={amount} type="button" onClick={() => setCustomCashReceived(String(amount))}
                  aria-label={amount === total ? 'Exact amount' : `Customer gave ${amount.toLocaleString()}`}
                  className={`min-h-[44px] text-sm font-black rounded-lg border transition-all cursor-pointer active:scale-95 ${
                    parseFloat(customCashReceived) === amount ? 'bg-gold-brand text-black border-gold-brand' : `${onDark ? 'bg-[#0A0A0A]' : 'bg-[#141414]'} text-zinc-400 border-white/5`
                  }`}>
                  {amount === total ? t(lang, 'exact') : amount.toLocaleString()}
                </button>
              ));
            })()}
          </div>
        )}
        {customCashReceived && parseFloat(customCashReceived) < total && (
          <div className="pt-1.5 border-t border-white/5 flex justify-between items-center">
            <span className="text-sm font-bold text-amber-500">{t(lang, 'stillNeed')}</span><span className="text-base font-black text-amber-500 tabular-nums">{formatCurrency(total - parseFloat(customCashReceived))}</span>
          </div>
        )}
      </div>
    );
  };

  const renderDiscountField = (onDark: boolean, dense = false) => {
    if (simpleTill) return null;
    return (
      <details className={`${onDark ? 'bg-[#141414]' : 'bg-[#0A0A0A]'} border border-white/5 p-3 rounded-2xl mt-2`}>
        <summary className="text-xs text-zinc-400 font-bold uppercase cursor-pointer list-none flex items-center justify-between">
          <span className="flex items-center gap-1.5"><Percent className="w-3.5 h-3.5" /> {t(lang, 'discount')}</span>
          {discountNum > 0 && <span className="text-emerald-400">−{formatCurrency(discountNum)}</span>}
        </summary>
        <div className="mt-3 space-y-2">
          <div className="flex bg-[#0A0A0A] rounded-lg border border-white/5 overflow-hidden">
            <button type="button" onClick={() => setDiscountType('fixed')} className={`flex-1 py-2 text-[10px] font-bold uppercase ${discountType === 'fixed' ? 'bg-gold-brand text-black' : 'text-zinc-500'}`}>UGX</button>
            <button type="button" onClick={() => setDiscountType('percent')} className={`flex-1 py-2 text-[10px] font-bold uppercase ${discountType === 'percent' ? 'bg-gold-brand text-black' : 'text-zinc-500'}`}>%</button>
          </div>
          <input type="number" min="0" placeholder={discountType === 'percent' ? '0%' : '0'} value={discount} onChange={(e) => setDiscount(e.target.value)}
            aria-label={t(lang, 'discount')} className={`w-full ${dense ? 'h-11' : 'h-11'} ${onDark ? 'bg-[#0A0A0A]' : 'bg-[#141414]'} border border-white/5 text-gold-brand font-bold rounded-lg px-3 text-sm focus:outline-none focus:border-gold-brand`} />
        </div>
      </details>
    );
  };

  const renderPaymentEditor = (onDark: boolean, listId: string, dense = false) => (
    <div className="space-y-2">
      {renderPaymentButtons(onDark)}
      {/* Cash first: it is typed on most sales and was below the fold. */}
      {renderCashField(onDark, dense)}
      {(paymentMethod === 'Credit / Book' || showMore || !!customerName) && renderCustomerField(listId, onDark, dense)}
      {(showMore || discountNum > 0) && renderDiscountField(onDark, dense)}
      {paymentMethod === 'Split' && renderSplitEditor(onDark)}
      {!simpleTill && (
        <button type="button" onClick={() => setShowMore(!showMore)} aria-expanded={showMore}
          className="w-full h-11 flex items-center justify-center gap-1.5 text-sm font-bold text-zinc-400 cursor-pointer">
          <Ellipsis className="w-4 h-4" aria-hidden="true" /> {showMore ? pick(lang, 'Less', 'Bitono') : t(lang, 'more')}
        </button>
      )}
      {showMore && canEditPrices && !pastDay && (
        <label className="block text-xs font-bold text-zinc-400">{pick(lang, 'Sold on (for an old sale)', 'Olunaku lwe kyatundibwa (ebyayita)')}
          <input type="date" aria-label="Day of this sale" max={todayLocalKey()} value={saleDay || todayLocalKey()} onChange={(e) => setSaleDay(e.target.value)}
            className="mt-1 w-full h-11 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 text-base text-white" />
        </label>
      )}
      {showMore && canPayPart() && (
        <button type="button" onClick={() => setPayingPart(true)} className="w-full h-11 rounded-xl border border-white/10 text-sm font-bold text-zinc-200 cursor-pointer">{pick(lang, 'Pay part', 'Sasulako')}</button>
      )}
      {showMore && !simpleTill && (
        <button type="button" onClick={saveQuote} className="w-full h-11 rounded-xl border border-white/10 text-sm font-bold text-zinc-200 cursor-pointer flex items-center justify-center gap-1.5">
          <FileText className="w-4 h-4" aria-hidden="true" /> {pick(lang, 'Save as quote', 'Tereka ng’ebbeeyi')}
        </button>
      )}
      {knownCustomers.length > 0 && (
        <datalist id={listId}>
          {knownCustomers.map(name => <option key={name} value={name} />)}
        </datalist>
      )}
    </div>
  );

  const renderOldSale = () => pastDay ? (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-amber-950/30 px-3 py-2">
          <span className="text-sm font-black text-amber-300">{pick(lang, 'Old sale', 'Kyatundibwa')}: {pastDay.split('-').reverse().join('/')}</span>
          <button type="button" onClick={() => setSaleDay('')} className="h-9 px-3 rounded-lg border border-amber-500/40 text-xs font-bold text-amber-200 cursor-pointer">{pick(lang, 'Back to today', 'Dda ku leero')}</button>
        </div>
  ) : null;

  const renderCheckoutFooter = (onDark: boolean) => (
    <div className={`${onDark ? 'bg-[#141414]' : 'bg-[#0A0A0A]'} border-t border-white/5 pt-4 space-y-3 shrink-0`}>
      {discountNum > 0 && (
        <div className="flex justify-between text-zinc-500 text-sm font-medium">
          <span>{t(lang, 'subtotal')}</span><span className="line-through">{formatCurrency(subtotal)}</span>
        </div>
      )}
      {/* Change lives with the button: in the scrolling part of the sheet it
          sat below the fold on a small phone. */}
      {changeDue > 0 && (
        <div className="flex justify-between items-center rounded-xl border border-emerald-600/40 bg-emerald-950/30 px-3 py-2">
          <span className="text-sm font-bold text-emerald-300">{t(lang, 'change')}</span>
          <span className="text-xl font-black text-emerald-300 font-display tabular-nums">{formatCurrency(changeDue)}</span>
        </div>
      )}
      {renderOldSale()}
      <button type="button" onClick={requestCompleteSale} disabled={isDisabled} title={isDisabled && disabledReason ? disabledReason : undefined}
        className={`tour-complete-sale w-full h-16 rounded-2xl text-xl font-black tracking-wide transition-all active:scale-[0.98] cursor-pointer ${isDisabled ? 'bg-zinc-800 text-zinc-600 opacity-50 cursor-not-allowed' : 'bg-gold-brand text-black shadow-[0_4px_15px_rgba(255,204,0,0.25)]'}`}>
        {cart.length === 0 ? t(lang, 'completeSale') : `✓ ${formatCurrency(total)} • ${paymentMethod === 'MTN MoMo' ? 'MTN' : paymentMethod === 'Airtel Money' ? 'Airtel' : paymentMethod === 'Credit / Book' ? t(lang, 'credit') : paymentMethod === 'Split' ? 'Split' : t(lang, 'cash')}`}
      </button>
      {isDisabled && disabledReason && <p className="text-[11px] text-rose-400/90 font-medium text-center">{disabledReason}</p>}
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 relative min-w-0 overflow-x-hidden lg:h-[calc(100vh-140px)] lg:overflow-hidden pb-2" id="sales-tab-content">
      
      {/* LEFT COLUMN */}
      <div className="lg:col-span-8 flex flex-col h-full min-h-0 lg:overflow-hidden space-y-3">
          <div className="flex flex-wrap gap-1.5 items-center">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-0">
            <input
              ref={searchRef}
              type="text"
              placeholder={t(lang, 'searchAll')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSearchEnter(); }}
               className="w-full bg-[#141414] border border-white/5 text-gold-light focus:border-gold-brand focus-visible:outline-none h-12 lg:h-14 pl-10 pr-3 rounded-xl !text-base lg:!text-lg transition-all outline-none"
              id="search-inventory-input"
            />
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          </div>
          <div className="grid grid-cols-4 gap-1.5 w-full sm:flex sm:w-auto sm:items-center shrink-0">
          {/* Seller lives in the top bar now — no duplicate chip here. */}
          {/* Compact icon toolbar: Custom + Quick + Scan stay visible (daily
              drivers), everything else hides under ⋯ so the catalog keeps
              the screen. */}
          <button onClick={() => setIsCustomChargeOpen(true)}
            title="Custom charge — sell something not on the list" aria-label="Custom charge"
            className="h-12 sm:w-16 flex-col gap-0.5 bg-gold-brand/10 hover:bg-gold-brand/20 border border-gold-brand/30 text-gold-brand font-black rounded-xl text-xs uppercase tracking-wider transition-all active:scale-95 cursor-pointer touch-target flex items-center justify-center"
            id="open-custom-charge-btn">
            <Plus className="w-5 h-5" />
            <span className="text-[10px] font-bold normal-case tracking-normal leading-none">{lang === 'luganda' ? 'Ekirala' : 'Other item'}</span>
          </button>
          <button onClick={() => { setIsQuickSale(true); setQuickSearchQuery(''); }}
            title="Quick sale — search, tap, done" aria-label="Quick sale"
            className="h-12 sm:w-16 flex-col gap-0.5 bg-gold-brand text-black font-black rounded-xl text-xs uppercase tracking-wider transition-all active:scale-95 cursor-pointer touch-target flex items-center justify-center"
            id="open-quick-sale-btn">
            <Zap className="w-4 h-4" />
            <span className="text-[10px] font-bold normal-case tracking-normal leading-none">{lang === 'luganda' ? 'Mangu' : 'Quick'}</span>
          </button>
          <button onClick={() => setIsScannerOpen(true)}
            title="Scan barcode" aria-label="Scan barcode"
            className="h-12 sm:w-16 flex-col gap-0.5 bg-[#141414] border border-white/5 hover:border-gold-brand/40 text-zinc-300 rounded-xl transition-all active:scale-95 cursor-pointer touch-target flex items-center justify-center">
            <Barcode className="w-5 h-5" />
            <span className="text-[10px] font-bold normal-case tracking-normal leading-none">{lang === 'luganda' ? 'Sikaani' : 'Scan'}</span>
          </button>
          <div className="relative shrink-0">
            <button type="button" onClick={() => setShowMoreActions(v => !v)}
              title="More actions" aria-label="More actions" aria-expanded={showMoreActions}
              aria-haspopup="dialog" aria-controls="sales-more-actions"
              className="relative w-full h-12 sm:w-16 flex-col gap-0.5 bg-[#141414] border border-white/5 hover:border-gold-brand/40 text-zinc-300 rounded-xl transition-all active:scale-95 cursor-pointer touch-target flex items-center justify-center"
              id="sell-more-actions-btn">
              <Ellipsis className="w-5 h-5" />
            <span className="text-[10px] font-bold normal-case tracking-normal leading-none">{lang === 'luganda' ? 'Ebirala' : 'More'}</span>
              {(quotes.length > 0 || streetMode) && (
                <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-gold-brand border-2 border-[#0A0A0A]" aria-hidden="true" />
              )}
            </button>
            {showMoreActions && (
              <>
                <div className="fixed inset-0 z-[60]" onMouseDown={() => setShowMoreActions(false)} aria-hidden="true" />
                <div
                  ref={moreActionsRef}
                  id="sales-more-actions"
                  role="dialog"
                  aria-modal="true"
                  aria-label="More sales actions"
                  tabIndex={-1}
                  className="absolute right-0 top-full mt-2 z-[61] w-56 bg-[#141414] border border-white/10 rounded-2xl p-2 shadow-2xl space-y-1"
                >
                  {cart.length === 0 && lastSaleItems && lastSaleItems.length > 0 && (
                    <button onClick={() => { setShowMoreActions(false); repeatLastSale(); }}
                      className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer">
                      <RotateCcw className="w-4 h-4 text-gold-brand" /> {pick(lang, 'Repeat last sale', 'Ddamu okutunda okusembyeyo')}
                    </button>
                  )}
                  {cart.length === 0 && salesHistory.length > 0 && (
                    <button onClick={() => { setShowMoreActions(false); setReceiptFresh(false); setReprintSale(salesHistory[0]); }}
                      className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer">
                      <Printer className="w-4 h-4 text-zinc-400" /> Reprint receipt
                    </button>
                  )}
                  {!simpleTill && (
                  <button onClick={() => { setShowMoreActions(false); setShowQuotes(true); }}
                    id="open-quotes-btn"
                    className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer">
                    <FileText className="w-4 h-4 text-zinc-400" /> Quotes{quotes.length > 0 ? ` (${quotes.length})` : ''}
                  </button>
                  )}
                  <button onClick={() => { const n = !streetMode; setStreetMode(n); try { localStorage.setItem('boss_pos_street_mode', n ? '1' : '0'); } catch {} setShowMoreActions(false); }}
                    id="street-mode-btn"
                    className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer">
                    <Footprints className={`w-4 h-4 ${streetMode ? 'text-emerald-400' : 'text-zinc-400'}`} /> Street mode{streetMode ? ' • on' : ''}
                  </button>
                  <button onClick={() => { setShowMoreActions(false); setShowQuickExpense(true); }}
                    className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer" id="open-quick-expense-btn">
                    <Wallet className="w-4 h-4 text-rose-400" /> Log spending
                  </button>
                  <button onClick={() => { setShowMoreActions(false); setShowFoodCost(true); }}
                    className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer">
                    <ChefHat className="w-4 h-4 text-amber-400" /> Profit check
                  </button>
                  <button onClick={() => { setShowMoreActions(false); setShowTransfers(true); }}
                    className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer">
                    <ArrowRightLeft className="w-4 h-4 text-sky-400" /> Move money
                  </button>
                  <button onClick={() => { setShowMoreActions(false); setShowCustomers(true); }}
                    className="w-full h-11 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-zinc-200 hover:bg-white/5 flex items-center gap-2.5 cursor-pointer">
                    <Star className="w-4 h-4 text-gold-brand" /> Regulars
                  </button>
                </div>
              </>
            )}
          </div>
          </div>
        </div>

        {streetMode && (
          <div className="flex items-center justify-between gap-2 bg-emerald-950/30 border border-emerald-800/40 rounded-xl px-4 h-12">
            <p className="text-xs font-black text-emerald-300 uppercase tracking-wider">
              Street mode · {streetCount} sold · {formatCurrency(streetTotal)}
            </p>
            <button onClick={() => { setStreetCount(0); setStreetTotal(0); }}
              className="text-[11px] font-black text-emerald-400/70 hover:text-emerald-300 uppercase cursor-pointer">
              Reset
            </button>
          </div>
        )}

        {undoSaleId && onUndoSale && (
          <div className="sticky top-2 z-30 flex items-center justify-between gap-2 bg-emerald-950/90 border border-emerald-800/50 rounded-xl px-4 h-12 shadow-lg" role="status">
            <p className="text-xs font-black text-emerald-300 uppercase tracking-wider truncate">Sale done — Undo?</p>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={() => { const id = undoSaleId; if (undoTimer.current) clearTimeout(undoTimer.current); setUndoSaleId(null); if (id) onUndoSale(id); }}
                className="h-9 px-4 bg-emerald-500 text-black font-black text-[11px] rounded-lg uppercase tracking-wider cursor-pointer active:scale-95">Undo</button>
              <button onClick={() => { if (undoTimer.current) clearTimeout(undoTimer.current); setUndoSaleId(null); }}
                className="h-9 px-3 text-emerald-300/70 hover:text-emerald-200 font-bold text-[11px] uppercase tracking-wider cursor-pointer">Keep</button>
            </div>
          </div>
        )}

        {pendingRecovery && !isCompleting && checkoutState !== 'saved' && checkoutState !== 'queued' && (
          <div className="flex items-center justify-between gap-2 bg-amber-950/30 border border-amber-700/40 rounded-xl px-4 py-2" role="alert">
            <p className="text-xs font-black text-amber-200 uppercase tracking-wider truncate">Unfinished sale found — review it</p>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={async () => {
                if (cart.length > 0 && !(await confirmDialog({ title: 'Replace cart', message: 'Replace the current cart with the recovered sale?', confirmLabel: 'Replace' }))) return;
                setCart(pendingRecovery.items);
                setCustomerName(pendingRecovery.customerName || '');
                setPaymentMethod(pendingRecovery.paymentMethod);
                triggerToast('Recovered sale loaded — review the total, then complete it', 'info');
              }} className="h-9 px-3 bg-amber-400 text-black rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer">Review</button>
              <button onClick={discardPendingRecovery} className="h-9 px-2 text-amber-200/70 hover:text-amber-100 text-[11px] font-bold uppercase cursor-pointer">Discard</button>
            </div>
          </div>
        )}

        {/* Money strip removed: the briefing card already shows today's takings. */}

        {/* Repeat + reprint moved into the ⋯ toolbar menu above (rarely used,
            so they no longer spend vertical screen on every sell). */}
        {reprintSale && (
          <div ref={receiptRef} role="dialog" aria-modal="true" aria-label="Receipt" tabIndex={-1}>
          <ReceiptModal
            sale={reprintSale}
            settings={settings || {} as StoreSettings}
            formatCurrency={formatCurrency}
            onClose={() => { setReprintSale(null); setReceiptFresh(false); }}
            footer={undoSaleId && onUndoSale ? (
              <div className="space-y-1 pt-1">
                <button onClick={() => { if (undoTimer.current) clearTimeout(undoTimer.current); setUndoSaleId(null); setReprintSale(null); setReceiptFresh(false); }}
                  className="w-full h-12 rounded-xl bg-gold-brand text-black font-black text-sm uppercase tracking-wider active:scale-95 transition-all cursor-pointer">
                  New sale
                </button>
                <button onClick={() => { const id = undoSaleId; if (undoTimer.current) clearTimeout(undoTimer.current); setUndoSaleId(null); setReprintSale(null); if (id) onUndoSale(id); }}
                  className="w-full h-10 text-zinc-400 font-bold text-xs underline underline-offset-4 cursor-pointer">
                  Undo this sale
                </button>
              </div>
            ) : undefined}
            triggerToast={triggerToast}
            autoCloseMs={receiptFresh ? 3000 : undefined}
            customerPhone={findProfile(customers, reprintSale.customerName || '')?.phone}
          />
          </div>
        )}

        {/* Fast sellers strip — rush-hour one-tap selling */}
        {featsOn('fastSellers') && pinnedProducts.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none" aria-label="Fast sellers">
            {pinnedProducts.map(p => (
              <button key={p.id} onClick={() => handleAddToCart(p)}
                className="flex items-center gap-1.5 pl-2.5 pr-3 py-2.5 rounded-xl bg-gold-brand/10 border border-gold-brand/40 text-gold-light text-xs font-black whitespace-nowrap active:scale-95 transition-all cursor-pointer shrink-0 min-h-[44px]">
                <Star className="w-3.5 h-3.5 fill-gold-brand text-gold-brand" />
                {p.name} • {formatCurrency(p.price)}
              </button>
            ))}
          </div>
        )}

        {/* Held sales sit above the grid: reachable with an empty cart. */}
        {renderHeldStrip()}

        {/* Departments — hidden when this shop trades in one. A tailor should
            never be told they also run a library. */}
        {liveDepartments.length > 1 && (
        <div className="relative -mx-4 min-w-0 max-w-[calc(100%+2rem)] overflow-hidden px-4 sm:mx-0 sm:max-w-none sm:px-0">
          <div className="absolute right-0 top-0 bottom-2 w-8 bg-gradient-to-l from-[#0A0A0A] to-transparent pointer-events-none z-10 sm:hidden"></div>
          <section className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-none">
            <button onClick={() => { setSelectedCategory('All'); setShowTailoringOrders(false); setShowDesignOrders(false); setShowEateryPricing(false); setShowProduction(false); setShowBookings(false); setShowRepairs(false); setShowQuotes(false); }}
              aria-label={`All products, ${categoryCounts.total} items`}
              className={`flex items-center gap-1.5 py-3 px-5 rounded-xl transition-all border whitespace-nowrap cursor-pointer active:scale-95 shrink-0 min-h-[48px] ${
                selectedCategory === 'All'
                  ? 'bg-gold-brand border-gold-brand text-black shadow-[0_0_12px_rgba(255,204,0,0.25)] font-black'
                  : 'bg-[#141414]/50 border-white/5 hover:border-white/10 text-zinc-400 font-bold'
              }`}>
              <span className="text-sm uppercase tracking-wider font-black">{t(lang, 'all')}</span>
              <span className={`text-[11px] font-black tabular-nums ${selectedCategory === 'All' ? 'text-black/70' : 'text-zinc-500'}`}>{categoryCounts.total}</span>
            </button>
              {[...sortedCategories, ...liveDepartments.filter((c) => !sortedCategories.includes(c))].filter((cat) => liveDepartments.includes(cat)).map(cat => {
                const isActive = selectedCategory === cat;
                const catInfo = CATEGORY_VISUALS[cat] || DEFAULT_CATEGORY_VISUAL;
                const CatIcon = catInfo.icon;
                const count = categoryCounts.byCat.get(cat) || 0;
                // Nothing to sell under it, so nothing to show. Job screens keep theirs.
                if (count === 0 && !isActive && !['Tailoring', 'Graphics', 'Bookings', 'Repairs', 'Eatery'].includes(cat)) return null;
                return (
                  <button key={cat} onClick={() => { setSelectedCategory(cat); setShowTailoringOrders(false); setShowDesignOrders(false); setShowEateryPricing(false); setShowProduction(false); setShowBookings(false); setShowRepairs(false); setShowQuotes(false); }}
                    aria-label={`${cat}, ${count} items`}
                    className={`flex items-center gap-1.5 py-3 px-5 rounded-xl transition-all border whitespace-nowrap cursor-pointer active:scale-95 shrink-0 min-h-[48px] ${
                      isActive
                        ? 'bg-gold-brand border-gold-brand text-black shadow-[0_0_12px_rgba(255,204,0,0.25)] font-black'
                        : 'bg-[#141414]/50 border-white/5 hover:border-white/10 text-zinc-400 font-bold'
                    }`}>
                    <CatIcon className="w-4 h-4 shrink-0" />
                    <span className="text-sm uppercase tracking-wider">{categoryLabel(cat)}</span>
                    <span className={`text-[11px] font-black tabular-nums ${isActive ? 'text-black/70' : 'text-zinc-500'}`}>{count}</span>
                  </button>
                );
              })}
          </section>
        </div>
        )}

        {/* Department tools: one registry-driven row. Yesterday's tray first
            (it changes what you make), then this department's doors, then the
            feature tools. Nothing here is duplicated anywhere else. */}
        {(() => {
          const dept = getDepartment(selectedCategory);
          const inEateryFlow = (selectedCategory === 'Eatery' || selectedCategory === 'Drinks') && !showEateryPricing && !showProduction;
          const tailorTools = (settings?.showTailoring || (featsOn('autoTools') && hasTailoringStock)) && selectedCategory === 'Tailoring';
          const designTools = (settings?.showDesign || (featsOn('autoTools') && hasDesignStock)) && selectedCategory === 'Graphics';
          const showTray = (selectedCategory === 'Eatery' || selectedCategory === 'Drinks') && trayStatus.length > 0 && onAddProduction;
          const showBookingTools = !!settings?.showBookings && !showBookings;
          const showRepairTools = !!settings?.showRepairs && !showRepairs;
          const toolVisible = (tool: string): boolean => {
            switch (tool) {
              case 'today':
              case 'pricing':
                return dept.key === 'Eatery' && inEateryFlow;
              case 'production':
                return dept.key === 'Eatery' && inEateryFlow && !!onAddProduction && !!onDeleteProduction;
              case 'close':
                return dept.key === 'Eatery' && inEateryFlow && !!onGoClose;
              case 'back-home':
                if (dept.key === 'Tailoring') return tailorTools && !showTailoringOrders && !showTailorHome;
                return designTools && !showDesignOrders && !showPrintHome;
              case 'orders':
                if (dept.key === 'Tailoring') return tailorTools && !showTailoringOrders;
                return designTools && !showDesignOrders;
              default:
                return false;
            }
          };
          const visible = dept.tools.filter(toolVisible);
          if (!showTray && visible.length === 0 && !showBookingTools && !showRepairTools) return null;
          const renderTool = (tool: string) => {
            switch (tool) {
              case 'today':
                return (
                  <button key={tool} onClick={() => setShowEateryHome(true)}
                    title="Today in the kitchen" aria-label="Eatery today"
                    className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-gold-brand/60 bg-gold-brand text-black active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                    <Flame className="w-4 h-4" /> Today
                  </button>
                );
              case 'pricing':
                return (
                  <button key={tool} onClick={() => setShowEateryPricing(true)}
                    title="Pricing & Recipes" aria-label="Pricing and recipes"
                    className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-gold-brand/40 bg-gold-brand/10 text-gold-light active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                    <ChefHat className="w-4 h-4" /> Recipes
                  </button>
                );
              case 'production':
                return (
                  <button key={tool} onClick={() => setShowProduction(true)}
                    title="Morning Production" aria-label="Morning production"
                    className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-amber-400/40 bg-amber-950/30 text-amber-300 active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                    <Sunrise className="w-4 h-4" /> Production
                  </button>
                );
              case 'close':
                return (
                  <button key={tool} onClick={onGoClose}
                    title="Close the kitchen" aria-label="Close kitchen"
                    className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-white/10 bg-[#141414] text-zinc-300 hover:text-white active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                    <Wallet className="w-4 h-4" /> Close
                  </button>
                );
              case 'back-home':
                return (
                  <button key={tool} onClick={() => (dept.key === 'Tailoring' ? setShowTailorHome(true) : setShowPrintHome(true))}
                    title="Back to workspace" aria-label={dept.key === 'Tailoring' ? 'Back to tailoring workspace' : 'Back to printing workspace'}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-[#141414] border border-white/10 text-zinc-300 active:scale-[0.99] transition-all cursor-pointer touch-target text-left">
                    <ArrowRightLeft className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] font-black uppercase tracking-wider">← {dept.key === 'Tailoring' ? 'Tailoring' : 'Printing'} workspace</span>
                  </button>
                );
              case 'orders':
                if (dept.key === 'Tailoring') {
                  return (
                    <button key={tool} onClick={() => setShowTailoringOrders(true)}
                      title="Manage Tailor Orders" aria-label="Manage tailor orders"
                      className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-amber-400/40 bg-amber-950/30 text-amber-300 active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                      <Scissors className="w-4 h-4" /> Tailoring
                    </button>
                  );
                }
                return (
                  <span key={tool} className="contents">
                    <button onClick={() => setShowPrintHome(true)}
                      title="Today in printing" aria-label="Printing today"
                      className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-gold-brand/60 bg-gold-brand text-black active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                      <Flame className="w-4 h-4" /> Today
                    </button>
                    <button onClick={() => setShowDesignOrders(true)}
                      title="Manage Design & Print Orders" aria-label="Manage design and print orders"
                      className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-cyan-400/40 bg-cyan-950/30 text-cyan-300 active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                      <Palette className="w-4 h-4" /> Design
                    </button>
                  </span>
                );
              default:
                return null;
            }
          };
          return (
            <div className="space-y-1.5" aria-label={`${dept.title} tools`}>
              {showTray && (
                <button onClick={() => setShowProduction(true)}
                  title="Yesterday's tray — make less today"
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-cyan-950/30 border border-cyan-800/40 text-cyan-200 active:scale-[0.99] transition-all cursor-pointer touch-target text-left">
                  <Sunrise className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-black uppercase tracking-wider truncate">
                    Tray: {trayStatus.map(r => `${r.productName} ${r.leftover}`).join(' • ')} — make less
                  </span>
                </button>
              )}
              {(visible.length > 0 || showBookingTools || showRepairTools) && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none" aria-label="Trade tools">
                  {visible.map(tool => <span key={tool} className="contents">{renderTool(tool)}</span>)}
                  {showBookingTools && (
                    <>
                      <button onClick={() => setShowBookingHome(true)}
                        title="Today's chairs" aria-label="Bookings today"
                        className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-gold-brand/60 bg-gold-brand text-black active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                        <Flame className="w-4 h-4" /> Today
                      </button>
                      <button onClick={() => setShowBookings(true)}
                        title="Appointment Book" aria-label="Appointment book"
                        className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-emerald-400/40 bg-emerald-950/30 text-emerald-300 active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                        <CalendarCheck className="w-4 h-4" /> Bookings{todayBookingCount > 0 ? ` • ${todayBookingCount} today` : ''}
                      </button>
                    </>
                  )}
                  {showRepairTools && (
                    <>
                      <button onClick={() => setShowRepairHome(true)}
                        title="Today on the bench" aria-label="Repairs today"
                        className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-gold-brand/60 bg-gold-brand text-black active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                        <Flame className="w-4 h-4" /> Today
                      </button>
                      <button onClick={() => setShowRepairs(true)}
                        title="Repair Job Intake" aria-label="Repair job intake"
                        className="h-10 shrink-0 flex items-center gap-1.5 px-3 rounded-xl border border-orange-400/40 bg-orange-950/30 text-orange-300 active:scale-95 transition-all cursor-pointer touch-target text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                        <Wrench className="w-4 h-4" /> Repairs{repairStatus ? ` • ${repairStatus}` : ''}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Eatery home: the restaurant TODAY view (area operating surface) */}
        {showEateryHome && !showProduction && (selectedCategory === 'Eatery' || selectedCategory === 'Drinks') ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="eatery-home-scroll-container">
            <Suspense fallback={subManagerFallback}>
              <EateryHome products={products} productionRegisters={productionRegisters}
                sales={salesHistory} wastageLogs={wastageLogs}
                formatCurrency={formatCurrency} hideMoney={hideMoney}
                onBackSell={() => setShowEateryHome(false)}
                onLogProduction={() => { setShowEateryHome(false); setShowProduction(true); }}
                onCloseKitchen={() => { setShowEateryHome(false); if (onGoClose) onGoClose(); }} />
            </Suspense>
          </div>
        ) : null}

        {/* Booking home: today's chairs, done, new booking (area surface) */}
        {showBookingHome ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="booking-home-scroll-container">
            <Suspense fallback={subManagerFallback}>
              <AreaHome config={bookingHomeConfig}
                formatCurrency={formatCurrency}
                onBackSell={() => setShowBookingHome(false)}
                onPrimary={() => { setShowBookingHome(false); setBookingStartNew(true); setShowBookings(true); }}
                onOpenBook={() => { setShowBookingHome(false); setBookingStartNew(false); setShowBookings(true); }} />
            </Suspense>
          </div>
        ) : null}

        {/* Repair home: bench, ready, balances due (area surface) */}
        {showRepairHome ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="repair-home-scroll-container">
            <Suspense fallback={subManagerFallback}>
              <AreaHome config={repairHomeConfig}
                formatCurrency={formatCurrency}
                onBackSell={() => setShowRepairHome(false)}
                onPrimary={() => { setShowRepairHome(false); setShowRepairs(true); }}
                onOpenBook={() => { setShowRepairHome(false); setShowRepairs(true); }} />
            </Suspense>
          </div>
        ) : null}

        {/* Print home: today's jobs, balances due, ready (area surface) */}
        {showPrintHome && selectedCategory === 'Graphics' ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="print-home-scroll-container">
            <Suspense fallback={subManagerFallback}>
              <AreaHome config={printHomeConfig}
                formatCurrency={formatCurrency}
                onBackSell={() => setShowPrintHome(false)}
                onPrimary={() => { setShowPrintHome(false); setDesignStartNew(true); setShowDesignOrders(true); }}
                onOpenBook={() => { setShowPrintHome(false); setDesignStartNew(false); setShowDesignOrders(true); }} />
            </Suspense>
          </div>
        ) : null}

        {/* Tailor home: today's orders, balances due, ready (area surface) */}
        {showTailorHome && selectedCategory === 'Tailoring' ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="tailor-home-scroll-container">
            <Suspense fallback={subManagerFallback}>
              <AreaHome config={tailorHomeConfig}
                formatCurrency={formatCurrency}
                onBackSell={() => setShowTailorHome(false)}
                onPrimary={() => { setShowTailorHome(false); setTailorStartNew(true); setShowTailoringOrders(true); }}
                onOpenBook={() => { setShowTailorHome(false); setTailorStartNew(false); setShowTailoringOrders(true); }} />
            </Suspense>
          </div>
        ) : null}

        {/* Tailor orders view */}
        {showTailoringOrders ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="tailoring-scroll-container">
            <button onClick={() => { setShowTailoringOrders(false); setTailorStartNew(false); }}
              className="h-10 px-4 bg-[#141414] border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
              <ArrowRightLeft className="w-4 h-4" /> {t(lang, 'backToProducts')}
            </button>
            <Suspense fallback={subManagerFallback}>
              <TailoringOrders triggerToast={triggerToast} onAddSale={onAddSale} autoNew={tailorStartNew}
                staffName={staffName} tillBranch={tillBranch} formatCurrency={formatCurrency} />
            </Suspense>
          </div>
        ) : showDesignOrders ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="design-scroll-container">
            <button onClick={() => { setShowDesignOrders(false); setDesignStartNew(false); }}
              className="h-10 px-4 bg-[#141414] border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
              <ArrowRightLeft className="w-4 h-4" /> {t(lang, 'backToProducts')}
            </button>
            <Suspense fallback={subManagerFallback}>
              <DesignOrders triggerToast={triggerToast} onAddSale={onAddSale} autoNew={designStartNew}
                staffName={staffName} tillBranch={tillBranch} formatCurrency={formatCurrency} />
            </Suspense>
          </div>
        ) : showEateryPricing ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="eatery-pricing-scroll-container">
            <button onClick={() => setShowEateryPricing(false)}
              className="h-10 px-4 bg-[#141414] border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
              <ArrowRightLeft className="w-4 h-4" /> {t(lang, 'backToProducts')}
            </button>
            <Suspense fallback={subManagerFallback}>
              <EateryPricing products={products} onUpdateProduct={onUpdateProduct}
                formatCurrency={formatCurrency} triggerToast={triggerToast}
                canEdit={canEditPrices} onRequestManagerSignIn={onRequestManagerSignIn} />
            </Suspense>
          </div>
                ) : showProduction && onAddProduction && onDeleteProduction ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="morning-production-scroll-container">            <button onClick={() => setShowProduction(false)}
              className="h-10 px-4 bg-[#141414] border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
              <ArrowRightLeft className="w-4 h-4" /> {t(lang, 'backToProducts')}
            </button>
            <Suspense fallback={subManagerFallback}>
              <MorningProduction products={products} productionRegisters={productionRegisters}
                sales={salesHistory} wastageLogs={wastageLogs}
                onAddProduction={onAddProduction} onDeleteProduction={onDeleteProduction}
                onAddExpense={onAddExpense} onUpdateProduct={onUpdateProduct}
                formatCurrency={formatCurrency} triggerToast={triggerToast} hideProfit={hideProfit}
                category={selectedCategory === 'Drinks' ? 'Drinks' : 'Eatery'}
                availableBudget={ingredientBudgetToday}
                onRequestTopUp={requestIngredientTopUp}
                plannedLines={plannedToday} />
            </Suspense>
          </div>
        ) : showBookings ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="bookings-scroll-container">
            <button onClick={() => { setShowBookings(false); setBookingStartNew(false); }}
              className="h-10 px-4 bg-[#141414] border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
              <ArrowRightLeft className="w-4 h-4" /> {t(lang, 'backToProducts')}
            </button>
            <Suspense fallback={subManagerFallback}>
              <Bookings triggerToast={triggerToast} onAddSale={onAddSale} autoNew={bookingStartNew}
                staffName={staffName} tillBranch={tillBranch} formatCurrency={formatCurrency} />
            </Suspense>
          </div>
        ) : showRepairs ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="repairs-scroll-container">
            <button onClick={() => setShowRepairs(false)}
              className="h-10 px-4 bg-[#141414] border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
              <ArrowRightLeft className="w-4 h-4" /> {t(lang, 'backToProducts')}
            </button>
            <Suspense fallback={subManagerFallback}>
              <RepairJobs triggerToast={triggerToast} onAddSale={onAddSale}
                staffName={staffName} tillBranch={tillBranch} formatCurrency={formatCurrency} />
            </Suspense>
          </div>
        ) : showQuotes ? (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-28 scrollbar-thin" id="quotes-scroll-container">
            <button onClick={() => setShowQuotes(false)}
              className="h-10 px-4 bg-[#141414] border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
              <ArrowRightLeft className="w-4 h-4" /> {t(lang, 'backToProducts')}
            </button>
            <Suspense fallback={subManagerFallback}>
              <Quotes quotes={quotes} shopName={settings?.shopName || 'My Shop'}
                formatCurrency={formatCurrency} triggerToast={triggerToast}
                onConvert={convertQuote}
                onDelete={async (id) => {
                  const prevQ = quotes.find(x => x.id === id);
                  setQuotes(prev => prev.filter(x => x.id !== id));
                  try { await quoteApi.remove(id); }
                  catch {
                    if (prevQ) setQuotes(prev => [prevQ, ...prev]);
                    triggerToast('Failed to delete quote', 'error');
                  }
                }} />
            </Suspense>
          </div>
        ) : (
        /* Products */
        <div ref={catalogScrollRef} onScroll={rememberCatalogScroll}
          className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4 pb-28 scrollbar-thin" id="catalog-scroll-container">
          <section className="space-y-2">
            {showTradeQuestion && onSaveTrades && onDismissTradeQuestion && !(settings?.trades?.length) && (
              showTradeCard ? (
                <ShopTrades
                  settings={settings}
                  availableDepartments={availableDepartments}
                  onSave={onSaveTrades}
                  onDismiss={onDismissTradeQuestion}
                />
              ) : (
                <button type="button" onClick={() => setShowTradeCard(true)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-gold-brand/30 bg-gold-brand/5 text-left text-xs font-bold text-gold-brand cursor-pointer">
                  What does your shop sell? Tap to set up this till
                </button>
              )
            )}
            {(() => {
              const dept = getDepartment(selectedCategory);
              if (selectedCategory === 'All') return null;
              return (
                <>
                  <DepartmentToday
                    config={dept}
                    /* The shop header directly above already names the
                       department. Both printing it read as two screens. */
                    showTitle={!(liveDepartments.length === 1 && selectedCategory !== 'All')}
                    stats={shopProfile.statsFor(dept, {
                      category: selectedCategory,
                      products,
                      salesHistory,
                      productionRegisters,
                      wastageLogs,
                      formatCurrency,
                    }).filter(stat => !hideProfit || (stat.label !== 'Profit so far' && stat.label !== 'Money on shelves'))}
                  />
                  <DepartmentActions
                    cards={buildActionCards({
                      dept,
                      category: selectedCategory,
                      products,
                      sales: salesHistory,
                      productionRegisters,
                      wastageLogs,
                      creditEats,
                      formatCurrency,
                    })}
                    onAction={(action) => {
                      // Each card goes straight to the work, never to a report.
                      if (action === 'production') { setShowProduction(true); return; }
                      if (action === 'reorder') { onGoToStock?.(); return; }
                      if (action === 'credit') { onGoClose?.(); return; }
                    }}
                  />
                </>
              );
            })()}
            {/* One-department shop: no chips to say what this is, so the screen
                says it. This is the line that makes a one-business till feel
                like it was built for that business and nothing else. */}
            {liveDepartments.length === 1 && selectedCategory !== 'All' && (() => {
              const dept = getDepartment(selectedCategory);
              const Icon = dept.icon;
              return (
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-gold-brand/10 border border-gold-brand/30 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-gold-brand" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-black text-white uppercase tracking-tight font-display truncate">
                      {dept.title.replace(/^Today\s*—\s*/, '')}
                    </h2>
                    <p className="text-[11px] font-bold text-zinc-500 uppercase truncate">{dept.subtitle}</p>
                  </div>
                </div>
              );
            })()}
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-display">
                {selectedCategory === 'All' ? (lang === 'luganda' ? 'Byonna by’otunda' : 'All Products') : categoryLabel(selectedCategory)}
                <span className="ml-2 text-zinc-500 tabular-nums">• {filteredProducts.length} {lang === 'luganda' ? 'ebintu' : filteredProducts.length === 1 ? 'item' : 'items'}{searchQuery.trim() ? ` for “${searchQuery.trim().slice(0, 20)}”` : ''}</span>
              </h2>
              {lastSaleItems && lastSaleItems.length > 0 && !simple && (
                <button onClick={() => { setShowMoreActions(false); repeatLastSale(); }} data-testid="same-again"
                  title="Puts your last sale back in the cart. Nothing is charged until you press Complete Sale."
                  className="h-9 px-3 rounded-lg border border-gold-brand/40 bg-gold-brand/10 text-gold-brand text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer shrink-0 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" /> {pick(lang, 'Same again', 'Ddamu ebyo')}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
              {(() => {
                const groups = selectedCategory === 'Drinks'
                  ? (() => {
                      const { fresh, depot } = partitionDrinks(filteredProducts);
                      return [
                        { key: 'fresh', title: 'Fresh juice — made today', sub: 'From this morning’s batch', kitchen: true, items: fresh },
                        { key: 'depot', title: 'Depot sodas', sub: 'Buy-resell stock', kitchen: false, items: depot },
                      ];
                    })()
                  : [{ key: 'all', title: '', sub: '', kitchen: false, items: filteredProducts }];
                return groups.map(group => (
                  <div key={group.key} className="contents">
                    {selectedCategory === 'Drinks' && group.items.length > 0 && (
                      <div className="col-span-full flex items-center justify-between gap-2 pt-1">
                        <div className="min-w-0">
                          <p className="text-[11px] font-black text-white uppercase tracking-wider truncate">{group.title}</p>
                          <p className="text-[10px] text-zinc-500 font-bold uppercase truncate">{group.sub}</p>
                        </div>
                        {group.kitchen && onAddProduction && (
                          <button onClick={() => setShowProduction(true)}
                            className="shrink-0 h-9 px-3 rounded-lg border border-amber-400/40 bg-amber-950/30 text-amber-300 text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer">
                            Make
                          </button>
                        )}
                      </div>
                    )}
                    {group.items.slice(0, visibleCount).map(product => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        cart={cart}
                        formatCurrency={formatCurrency}
                        onAddToCart={handleAddToCart}
                        onOutOfStock={handleOutOfStock}
                        onAdjustQty={(productId, delta) => handleAdjustQty(productId, undefined, delta)}
                        pinned={pinnedIds.includes(product.id)}
                        onTogglePin={!simple && featsOn('fastSellers') ? togglePin : undefined}
                        simple={simple}
                        hideCost={hideProfit}
                      />
                    ))}
                  </div>
                ));
              })()}
              {filteredProducts.length === 0 && (
                <div className="col-span-full py-16 text-center boss-card rounded-xl px-4">
                  <Tag className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
                  <p className="text-sm text-zinc-400 font-bold uppercase tracking-wider">No products found</p>
                  {searchQuery.trim() ? (
                    <button onClick={() => setIsCustomChargeOpen(true)}
                      className="mt-4 h-11 px-5 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer">
                      Sell “{searchQuery.trim().slice(0, 24)}” as a custom item
                    </button>
                  )                   : (
                    // Empty states that teach (#4): one action button, not just
                    // "no data". In demo mode the catalog is never empty.
                    // The empty shelf offers what this trade actually needs —
                    // a batch, an order, a job, or stock — never a dead end.
                    <div className="mt-2 space-y-2">
                      {(() => {
                        const emptyAction = getDepartment(selectedCategory).emptyAction;
                        if (emptyAction === 'production' && onAddProduction) {
                          return (
                            <>
                              <p className="text-xs text-zinc-500 font-bold uppercase">No food yet today — log what the kitchen made</p>
                              <button onClick={() => setShowProduction(true)}
                                className="h-11 px-5 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer">
                                Log morning production
                              </button>
                            </>
                          );
                        }
                        if (emptyAction === 'tailoring-order') {
                          return (
                            <>
                              <p className="text-xs text-zinc-500 font-bold uppercase">Tailors don't stock shelves — take an order</p>
                              <button onClick={() => { setShowTailorHome(false); setTailorStartNew(true); setShowTailoringOrders(true); }}
                                className="h-11 px-5 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer">
                                + New order
                              </button>
                            </>
                          );
                        }
                        if (emptyAction === 'design-order') {
                          return (
                            <>
                              <p className="text-xs text-zinc-500 font-bold uppercase">No products needed — take a job</p>
                              <button onClick={() => { setShowPrintHome(false); setDesignStartNew(true); setShowDesignOrders(true); }}
                                className="h-11 px-5 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer">
                                + New job
                              </button>
                            </>
                          );
                        }
                        return (
                          <>
                            <p className="text-xs text-zinc-500 font-bold uppercase">Add products in Stock to start selling</p>
                            {onGoToStock && (
                              <button onClick={onGoToStock}
                                className="h-11 px-5 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer">
                                + Add your first product
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
            {filteredProducts.length > visibleCount && (
              <div className="flex justify-center pt-4">
                <button onClick={() => setVisibleCount(prev => prev + PAGE_SIZE)}
                  className="px-6 h-11 bg-[#141414] border border-white/10 text-zinc-400 hover:text-gold-brand hover:border-gold-brand/40 rounded-xl text-xs font-bold uppercase tracking-wider transition-all active:scale-95 cursor-pointer touch-target">
                  Load {Math.min(PAGE_SIZE, filteredProducts.length - visibleCount)} more ({filteredProducts.length - visibleCount} remaining)
                </button>
              </div>
            )}
            {visibleCount > PAGE_SIZE && (
              <div className="flex justify-center pt-2">
                <button onClick={() => setVisibleCount(PAGE_SIZE)}
                  className="text-[10px] text-zinc-600 hover:text-zinc-400 font-bold uppercase tracking-wider transition-all cursor-pointer">
                  Show less
                </button>
              </div>
            )}
          </section>
        </div>
        )}
      </div>

      {/* RIGHT COLUMN: CART (Desktop) */}
      <div className="lg:col-span-4 hidden lg:block h-full min-h-0 overflow-hidden">
        <div className="boss-card p-4 flex flex-col h-full min-h-0 overflow-y-auto" id="desktop-cart">
          <div className="flex justify-between items-center pb-4 border-b border-white/5 mb-4 shrink-0">
            <div className="flex items-center gap-2 text-gold-brand">
            <ShoppingCart className="w-5 h-5" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-widest font-display text-white">
                Sale ({cart.reduce((sum, item) => sum + item.qty, 0)} items)
              </h3>
            </div>
            {cart.length > 0 && (
              <div className="flex items-center gap-1">
              {!simpleTill && (
              <button onClick={parkCurrent}
                className="text-xs text-zinc-500 hover:text-gold-brand uppercase font-bold flex items-center gap-1.5 transition-colors touch-target cursor-pointer">
                Save bill
              </button>
              )}
              {canPayPart() && (
              <button onClick={() => setPayingPart(true)}
                className="text-xs text-zinc-500 hover:text-gold-brand uppercase font-bold flex items-center gap-1.5 transition-colors touch-target cursor-pointer">
                Pay part
              </button>
              )}
              <button onClick={() => setShowClearConfirm(true)}
                className="text-xs text-zinc-500 hover:text-rose-400 uppercase font-bold flex items-center gap-1.5 transition-colors touch-target cursor-pointer">
                <Trash2 className="w-4 h-4" /> Clear
              </button>
              </div>
            )}
          </div>

          <div className={`flex-1 overflow-y-auto pr-1 space-y-3 scrollbar ${cart.length ? 'min-h-[5.5rem]' : 'min-h-[9.5rem]'}`}>
            {renderParkedRows()}
            {cart.map(renderCartItem)}
            {cart.length === 0 && (
              <div className="h-full flex flex-col justify-center items-center text-center py-6 px-2 space-y-4">
                <div className="w-14 h-14 rounded-full bg-zinc-900 border border-white/5 flex items-center justify-center text-zinc-500">
                  <ShoppingCart className="w-5 h-5 text-zinc-400" />
                </div>
                <div>
                  <p className="text-sm text-zinc-400 font-black uppercase tracking-wider">Cart is Empty</p>
                  <p className="text-xs text-zinc-500 mt-1">Tap a product or use Quick Sale</p>
                </div>
              </div>
            )}
          </div>

          {cart.length > 0 && (
            // Capped + internally scrollable: on short PC screens the payment
            // block can never shove the total + Complete Sale button out of
            // the clipped column.
            <div className="mt-4 pt-4 border-t border-white/5 space-y-2 shrink-0">
              {renderPaymentEditor(false, 'boss-cust-desktop', true)}
            </div>
          )}

          {/* Sticky total (#11): total + Complete never scroll out of reach. */}
          <div className="mt-4 pt-4 border-t border-white/5 space-y-3 shrink-0 sticky bottom-0 bg-[#141414] pb-1">
            {discountNum > 0 && (
              <div className="flex justify-between text-zinc-500 text-sm font-medium">
                <span>{t(lang, 'subtotal')}</span>
                <span className="line-through">{formatCurrency(subtotal)}</span>
              </div>
            )}
            <div className="flex justify-between items-center py-1">
              <span className="text-[13px] font-semibold text-zinc-300 tracking-wide">{t(lang, 'total')}</span>
              <span className="text-2xl font-bold text-gold-brand font-display tabular-nums">{formatCurrency(total)}</span>
            </div>
            {/* Mistake 15 fix: CTA is refined (not shouting ALL-CAPS black) and
                carries the total price — user knows what they pay before tapping. */}
            {renderOldSale()}
            <button onClick={requestCompleteSale} disabled={isDisabled}
              className={`tour-complete-sale w-full h-14 rounded-2xl text-[15px] font-bold tracking-wide transition-all active:scale-[0.98] cursor-pointer ${
                !isDisabled
                  ? 'bg-gold-brand text-black hover:bg-gold-medium shadow-[0_4px_15px_rgba(255,204,0,0.25)]'
                  : 'bg-zinc-800 text-zinc-600 cursor-not-allowed opacity-50'
              }`}>
              {cart.length === 0 ? t(lang, 'completeSale') : `${t(lang, 'completeSale')} • ${formatCurrency(total)}`}
            </button>
            {isDisabled && disabledReason && (
              <p className="text-[11px] text-rose-400/90 font-medium text-center -mt-2">{disabledReason}</p>
            )}
            {!simpleTill && cart.length > 0 && (
              <button onClick={saveQuote}
                className="w-full h-11 rounded-2xl text-xs font-black uppercase tracking-wider border border-white/10 text-zinc-400 hover:border-gold-brand/50 hover:text-gold-brand transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5">
                <FileText className="w-4 h-4" /> Save as quote
              </button>
            )}
          </div>
        </div>
      </div>

      {/* The one question, asked once, as a card and not a modal — and at the
          BOTTOM, so the products are above the fold on first open. She opens
          this app to sell; the question is not the reason she is here. */}
      {/* MOBILE CART SHEET */}
      <div className="lg:hidden">
        {cart.length > 0 && !isMobileCartOpen && !isQuickSale && (
          <button type="button" onClick={() => setIsMobileCartOpen(true)} id="mobile-cart-fab"
            key={cart.reduce((sum, item) => sum + item.qty, 0)}
            aria-label={`Open cart, ${cart.reduce((sum, item) => sum + item.qty, 0)} items, total ${formatCurrency(total)}`}
            aria-haspopup="dialog" aria-controls="mobile-cart-sheet" aria-expanded={isMobileCartOpen}
            className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-3 right-3 z-[55] bg-gold-brand text-black font-black flex items-center justify-center gap-2 px-5 py-4 rounded-2xl shadow-2xl border-2 border-black/20 active:scale-95 transition-all min-h-[52px] cursor-pointer animate-fab-pop">
            <ShoppingCart className="w-5 h-5" />
            <span className="text-sm uppercase font-display font-black">Cart ({cart.reduce((sum, item) => sum + item.qty, 0)}) • {formatCurrency(total)}</span>
          </button>
        )}
        {isMobileCartOpen && <div onMouseDown={() => setIsMobileCartOpen(false)} className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60]" aria-hidden="true" />}
        <div
          ref={mobileCartRef}
          id="mobile-cart-sheet"
          role={isMobileCartOpen ? 'dialog' : undefined}
          aria-modal={isMobileCartOpen ? 'true' : undefined}
          aria-labelledby={isMobileCartOpen ? 'mobile-cart-title' : undefined}
          tabIndex={isMobileCartOpen ? -1 : undefined}
          className={`fixed bottom-0 left-0 right-0 bg-[#141414] border-t border-white/10 rounded-t-3xl p-5 z-[70] max-h-[85vh] overflow-y-auto flex flex-col ${
            isMobileCartOpen ? '' : 'hidden'
          }`}
        >
          <div className="flex justify-between items-center pb-4 border-b border-white/5 mb-4">
            <h3 id="mobile-cart-title" className="text-sm font-bold text-zinc-100 tracking-wide font-display flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-gold-brand" aria-hidden="true" /> {t(lang, 'checkout')}
            </h3>
            <div className="flex items-center gap-3">
              {!simpleTill && cart.length > 0 && (
                <button onClick={parkCurrent} className="h-10 px-3 rounded-xl border border-white/10 text-sm font-bold text-zinc-200 cursor-pointer">Save bill</button>
              )}
              <button type="button" onClick={() => setIsMobileCartOpen(false)} aria-label={`Close ${t(lang, 'checkout')}`} data-dialog-initial-focus className="text-xs text-zinc-400 font-semibold hover:text-white cursor-pointer touch-target">{t(lang, 'closeBtn')}</button>
            </div>
          </div>
          <div className="shrink-0 overflow-y-auto space-y-2 mb-2 max-h-[30vh]">
            {renderParkedRows()}
            {cart.map(item => renderCompactCartRow(item, false))}
          </div>
          {renderPaymentEditor(false, 'boss-cust-mobile', true)}
          <div className="mt-4 sticky bottom-0 bg-[#141414] pb-[max(0.25rem,env(safe-area-inset-bottom))]">
            {renderCheckoutFooter(true)}
          </div>

        </div>
      </div>

      {/* Modals (seller editor removed — switching lives in the top bar) */}
      {isCustomChargeOpen && (
        <div ref={customChargeRef} role="dialog" aria-modal="true" aria-label="Custom item" tabIndex={-1}>
          <CustomChargeModal
            isOpen={isCustomChargeOpen}
            onClose={() => setIsCustomChargeOpen(false)}
            onAdd={handleAddToCart}
            onSave={onSaveCustomProduct}
            defaultCategory={selectedCategory !== 'All' ? selectedCategory : undefined}
            categories={categories}
            triggerToast={triggerToast}
          />
        </div>
      )}

      {isScannerOpen && (
        <div ref={scannerRef} role="dialog" aria-modal="true" aria-label="Barcode scanner" tabIndex={-1}>
          <Suspense fallback={(
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black text-sm font-bold text-white" role="status" aria-live="polite">
              Loading barcode scanner…
            </div>
          )}>
            <BarcodeScanner isOpen={isScannerOpen} onScan={handleBarcodeScanned} onClose={() => setIsScannerOpen(false)} />
          </Suspense>
        </div>
      )}
      <KeyboardShortcuts isOpen={showKeyboardHelp} onClose={() => setShowKeyboardHelp(false)} />

      {/* Quick Sale Modal */}
      {isQuickSale && (
        <div
          ref={quickSaleRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-sale-title"
          tabIndex={-1}
          className="full-page fixed inset-0 bg-black/95 backdrop-blur-sm z-50 flex flex-col"
        >
          <h2 id="quick-sale-title" className="sr-only">Quick sale</h2>
          <div className="flex items-center gap-3 p-4 border-b border-white/5">
            <div className="relative flex-1">
              <input type="text" placeholder={t(lang, 'searchAll')} value={quickSearchQuery} data-dialog-initial-focus
                onChange={(e) => setQuickSearchQuery(e.target.value)}
                aria-label={t(lang, 'searchAll')}
                className="w-full bg-zinc-900 border border-gold-brand/40 text-white h-12 pl-11 pr-4 rounded-xl !text-base outline-none focus:border-gold-brand" />
              <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gold-brand" aria-hidden="true" />
            </div>
            <button type="button" onClick={closeQuickSale} aria-label="Close quick sale"
              className="h-12 px-4 bg-gold-brand text-black font-black text-xs rounded-xl uppercase tracking-wider cursor-pointer">Close</button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="space-y-1">
              {(() => {
                let matched: Product[] = catalog;
                if (quickSearchQuery.trim()) {
                  const qn = normQuery(quickSearchQuery);
                  const fuse = new Fuse(catalog, {
                    keys: ['name', 'category', 'barcode', 'imei'],
                    threshold: 0.5,
                    ignoreLocation: true,
                    distance: 80,
                  });
                  const r = fuse.search(normQuery(quickSearchQuery));
                  matched = r.length ? r.map(x => x.item) : catalog.filter(p => wordMatch(p, qn));
                }
                // Same sold-out hiding as the main grid when the filter is on.
                if (inStockOnly) matched = matched.filter(p => p.isService || p.stockQty > 0);
                return matched.slice(0, 20).map(product => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    compact
                    hideCost={hideProfit}
                    cart={cart}
                    formatCurrency={formatCurrency}
                    onAddToCart={handleAddToCart}
                   onOutOfStock={handleOutOfStock}
                  />
                ));
              })()}
              {(() => {
                const qn = normQuery(quickSearchQuery);
                const count = quickSearchQuery ? (() => {
                  const fuse = new Fuse(catalog, { keys: ['name','category','barcode'], threshold: 0.5, ignoreLocation: true });
                  const r = fuse.search(normQuery(quickSearchQuery));
                  return r.length ? r.length : catalog.filter(p => wordMatch(p, qn)).length;
                })() : 0;
                return count === 0 && quickSearchQuery ? (
                <div className="p-6 text-center">
                  <p className="text-xs text-zinc-500 font-bold uppercase">No products match "{quickSearchQuery}"</p>
                  <button onClick={() => { closeQuickSale(); setIsCustomChargeOpen(true); }}
                    className="mt-3 h-11 px-5 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer">
                    Sell it as a custom item
                  </button>
                </div>
                ) : null;
              })()}
            </div>
          </div>
          {cart.length > 0 && (
            <div id="quick-sale-footer" role="region" aria-label="Quick sale cart and checkout" className="border-t border-white/5 p-4 space-y-3 bg-[#0A0A0A] shrink-0 max-h-[68vh] overflow-y-auto">
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {cart.map(item => renderCompactCartRow(item, true))}
              </div>
              {renderPaymentEditor(true, 'boss-cust-quick', true)}
              {renderCheckoutFooter(true)}

        </div>
      )}
        </div>
      )}

      {/* Other Modals */}
      {payingPart && (
        <PayPartModal items={cart} formatCurrency={formatCurrency} onClose={() => setPayingPart(false)} onConfirm={payPart} />
      )}
      {serviceQtyProduct && (
        <div ref={serviceQtyRef} role="dialog" aria-modal="true" aria-label={`Add ${serviceQtyProduct.name}`} tabIndex={-1}>
          <ServiceQtyModal
            product={serviceQtyProduct}
            formatCurrency={formatCurrency}
            onAdd={handleServiceQtyAdd}
            onClose={() => setServiceQtyProduct(null)}
          />
        </div>
      )}

      <ConfirmSaleModal
        isOpen={showConfirmSale}
        onClose={closeConfirmSale}
        onConfirm={completeOnce}
        customerName={customerName.trim()}
        customerPhone={customerPhone || findProfile(customers, customerName)?.phone || ''}
        onCustomerPhone={setCustomerPhone}
        creditDue={creditDue}
        onCreditDue={setCreditDue}
        paymentReference={paymentReference}
        onPaymentReference={setPaymentReference}
        merchantCode={paymentMethod === 'MTN MoMo' ? settings?.momoMtnCode : paymentMethod === 'Airtel Money' ? settings?.momoAirtelCode : undefined}
        isCompleting={isCompleting}
        saveState={checkoutState}
        cart={cart}
        total={total}
        discountNum={discountNum}
        paymentMethod={paymentMethod}
        cashReceived={customCashReceived}
        sellerName={staffName || undefined}
        splitTenders={paymentMethod === 'Split' && splitValid ? [
          { method: splitLeg1Method, amount: splitLeg1 },
          { method: splitLeg2Method, amount: splitLeg2 },
        ] : undefined}
        formatCurrency={formatCurrency}
        lang={lang}
      />

      {showTransfers && (
        <div ref={transfersRef} role="dialog" aria-modal="true" aria-label="Cash transfers" tabIndex={-1}>
          <CashTransferModal
            isOpen={showTransfers}
            onClose={() => setShowTransfers(false)}
            formatCurrency={formatCurrency}
            triggerToast={triggerToast}
            categories={categories}
          />
        </div>
      )}

      {showCustomers && onSaveCustomer && onDeleteCustomer && (
        <div ref={customersRef} role="dialog" aria-modal="true" aria-label="Regular customers" tabIndex={-1}>
          <Customers
            sales={salesHistory}
            products={products}
            customers={customers}
            onSaveCustomer={onSaveCustomer}
            onDeleteCustomer={onDeleteCustomer}
            formatCurrency={formatCurrency}
            triggerToast={triggerToast}
            onClose={() => setShowCustomers(false)}
            groupInviteUrl={settings?.communityGroupUrl || ''}
          />
        </div>
      )}
      {showQuickExpense && (
        <div ref={quickExpenseRef} role="dialog" aria-modal="true" aria-label="Log spending" tabIndex={-1}>
          <QuickExpenseModal
            isOpen={showQuickExpense}
            onClose={() => setShowQuickExpense(false)}
            onAddExpense={onAddExpense || (() => {})}
            products={products}
            expenseCategories={expenseCategories}
            formatCurrency={formatCurrency}
            triggerToast={triggerToast}
            onUpdateProduct={onUpdateProduct}
          />
        </div>
      )}

      {showFoodCost && (
        <div ref={foodCostRef} role="dialog" aria-modal="true" aria-label="Profit analyzer" tabIndex={-1}>
          <ProfitAnalyzerModal
            isOpen={showFoodCost}
            onClose={() => setShowFoodCost(false)}
            products={products}
            cart={cart}
            formatCurrency={formatCurrency}
            orderDiscount={discountNum}
          />
        </div>
      )}

      {/* Variant picker */}
      {variantProduct && variantProduct.variants && (
        <div
          className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm flex items-end justify-center"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setVariantProduct(null); }}
        >
          <div
            ref={variantRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="variant-picker-title"
            tabIndex={-1}
            className="bg-[#141414] w-full max-w-md rounded-t-3xl border border-white/10 p-5 animate-slide-up max-h-[70vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-950/30 border border-amber-800/40 flex items-center justify-center text-amber-400">
                  <ChefHat className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="variant-picker-title" className="text-base font-black text-white uppercase tracking-tight font-display">{variantProduct.name}</h3>
                  <p className="text-[10px] text-zinc-500 font-bold uppercase">{variantProduct.category} • choose a size/unit</p>
                </div>
              </div>
              <button type="button" onClick={() => setVariantProduct(null)} aria-label={`Close ${variantProduct.name} options`} data-dialog-initial-focus
                className="p-1.5 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer touch-target">
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-2">
              {variantProduct.variants.map(variant => (
                <button key={variant.id} onClick={() => handleVariantAdd(variant)}
                  className="w-full flex items-center justify-between p-4 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-gold-brand/40 active:scale-[0.98] transition-all cursor-pointer touch-target min-h-[56px]">
                  <span className="text-sm font-bold text-white uppercase tracking-wide">{variant.label}</span>
                  <span className="text-base font-black text-gold-brand font-display">{formatCurrency(variant.price)}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setVariantProduct(null)}
              className="mt-4 w-full h-11 border border-zinc-800 hover:bg-zinc-900 text-zinc-400 font-bold uppercase tracking-wider text-xs rounded-xl cursor-pointer touch-target">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* More tools live under ⋯ (top toolbar) — no floating FAB so the catalog keeps the screen. */}

      {/* Clear Cart Confirmation */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-center justify-center p-4">
          <div className="bg-[#141414] border border-white/10 rounded-3xl w-full max-w-sm p-6 shadow-2xl">
            <h3 className="text-sm font-black text-white uppercase tracking-wider text-center mb-2">Clear cart?</h3>
            <p className="text-xs text-zinc-400 text-center mb-4">Remove all {cart.reduce((s, i) => s + i.qty, 0)} items? You can add them back, but this can't be undone.</p>
            <div className="flex gap-2">
              <button onClick={() => setShowClearConfirm(false)}
                className="flex-1 h-11 border border-zinc-800 text-zinc-400 font-bold text-xs rounded-xl uppercase tracking-wider cursor-pointer">Cancel</button>
              <button onClick={() => { setPendingRecovery(null); clearPending(); setCart([]); setShowClearConfirm(false); }}
                className="flex-1 h-11 bg-rose-600 text-white font-black text-xs rounded-xl uppercase tracking-widest cursor-pointer">Clear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
