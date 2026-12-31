import { saveLuganda } from './utils/signupLang';
import { canVibrate, setSound, setVibrate, signal, signalMessage, soundOn, vibrateOn } from './utils/feedback';
import { useState, useEffect, Suspense, useRef, useMemo, useCallback } from 'react';
import BulkFixModal, { type BulkKind } from './components/BulkFixModal';
import { moveToDay } from './utils/redate';
import { menuModeFor } from './utils/menuMode';
import { lazyRetry } from './utils/lazyRetry';
import CloseSettings from './components/CloseSettings';
import { closeOptions } from './utils/closeOptions';
import InstallApp from './components/InstallApp';
import { install, useCanInstall } from './utils/install';
import Welcome, { needsWelcome } from './components/Welcome';
import { takeFreshSignIn } from './utils/freshSignIn';
import { Globe, 
  ShoppingCart, Package, TrendingUp, Settings, X, Palette, Wallet, Download, Scissors, RefreshCw, LayoutGrid, ReceiptText, Moon, Sun, User, CalendarCheck, Wrench, Ellipsis, ChevronRight, Mail
} from 'lucide-react';
import type { ComponentType } from 'react';
import { Store, Users, Database, ChevronDown } from 'lucide-react';
import { Product, Sale, Expense, Supplier, SupplierPrice, StaffMember, SaleItem, AppTheme, StoreSettings, CreditPayment, CreditEat, ProductionRegister, WastageLog, MomoTransfer, EfrisConfig, SaleSaveResult } from './types';
import { productApi, supplierApi, supplierPriceApi, staffApi, saleApi, expenseApi, settingsApi, sheetsApi, efrisApi, creditPaymentApi, creditEatApi, customerApi, productionRegisterApi, wastageLogApi, momoTransferApi,   authVerify, authStatus, authSetPin, authMigratePin, flushOutbox, flushOutboxDetailed, outboxCountAsync, outboxCountsAsync, listOutboxItemsAsync, clearOutboxAsync, dismissOutboxEntryAsync, retryOutboxEntry, exportApi, restoreApi, getAuthToken, getStaffToken, peekOutbox, readCached, bootApi, primeCache, revokeAllSessions, emitAuthRevoked, backupsApi, auditApi, reconcileApi, supportApi, closeSessionApi, markUnlocked, pendingCreditWrites,   handoverApi, closeSummaryApi, productionPlanApi, uploadImage, normalizeExpenses, ApiError, setStaffToken, backupRowTotal, backupTableRows, billingApi, redateApi, type BootData, type HandoverSummary, type CloseSummary, type AuditEntry, type OutboxEntry, type OutboxCounts, type OutboxFlushReport, type ReadyReport, type RestorePreflight, type BillingStatus, type ReconcileResult } from './api';
import { logOutOfShop } from './components/AccountGate';
import MainShopLogin from './components/MainShopLogin';
import { shopId } from './utils/shopAccount';
import { enrichProductsWithIcons } from './data/icons';
import { saveProducts, loadProducts, clearProductsCache } from './utils/cache';
import { checkoutDraftScopeKey, readCheckoutDraftSync, loadActiveCheckoutDraft, saveActiveCheckoutDraft, clearActiveCheckoutDraft, type CheckoutDraftScope } from './utils/checkoutDraft';
import { pick, t } from './utils/i18n';
import { momoFeeFor } from './utils/fees';
import { supplierWhatsAppUrl } from './utils/suppliers';
import { UGX_TO_USD_RATE } from './data/constants';
import { verifyPinAgainstHash } from './utils/crypto';
import { recordLock, readLockLog, clearLockLog, isRapidRelock, type LockEvent } from './utils/locklog';
import { FEATURES, isOn, type FeatureKey } from './utils/features';
import { downloadBlob } from './utils/download';
import { computeKeptItems, scaleKept } from './utils/returns';
import { holdPendingCreditEats, holdPendingCreditPayments } from './utils/creditHold';
import { holdPendingProducts, holdPendingSales } from './utils/pendingWrites';
import type { CustomerProfile } from './utils/customers';
import { loadCustomers } from './utils/customers';
import { isPastClose, middayStamp, todayLocalKey } from './utils/dates';
import { formatDate, formatDateTime, formatTime } from './utils/dates';
import { readSyncReview, clearSyncReview, buildReconnectReport, type SyncReviewItem } from './utils/syncReview';
import { salesCsv, productsCsv, creditCsv } from './utils/csv';
import { reconcileCartPrices } from './utils/cart';
import { printDailyClose, closeTotals, buildCloseSummary, departmentCreditTotals, awaitingHandoverFor } from './utils/dailyClose';
import type { CloseSummaryDepartment } from './utils/closeSummary';
import { buildCloseSummaryPayload, closeSummaryClientWriteId } from './utils/closeSummary';
import { readClientErrorLog, supportSummary, type ClientErrorRecord } from './utils/sentry';
import { copyText } from './utils/copy';
import { formatUgx } from './utils/money';
import { logPriceChange } from './utils/priceHistory';
import { logVoid as logVoidDay } from './utils/cashflow';

import TillCheck from './components/TillCheck';
import ShopTrades from './components/ShopTrades';
import ErrorBoundary from './components/ErrorBoundary';
import Toast, { type ToastAction, type TriggerToast } from './components/Toast';
import { confirmDialog, promptDialog } from './components/Dialog';
import PinGate from './components/PinGate';
import SettingHelp, { ScopeChip } from './components/SettingHelp';
import MorningBrief from './components/MorningBrief';
import type { DebtPaymentMethod } from './utils/creditSales';
import NotificationsBell from './components/NotificationsBell';
import { pushNotice, dayKeyOf } from './utils/notifications';
import { rememberSellerToday, sellerToday as sellerTodayOf, forgetSellerToday, type SellerToday } from './utils/staffMemory';
import { AdminDashboard } from './components/AdminDashboard';
import StaffSwitcher from './components/StaffSwitcher';
import ShopOnline from './components/ShopOnline';
import { canAccessTab, isManagerRole, activeStaffOf, type TillTab } from './utils/staff';
import SyncProductsButton from './components/SyncProductsButton';
const Inventory = lazyRetry(() => import('./components/Inventory'));
const Analytics = lazyRetry(() => import('./components/Analytics'));
const Expenses = lazyRetry(() => import('./components/Expenses'));
const CategoryRegister = lazyRetry(() => import('./components/CategoryRegister'));
const HandoverPrompt = lazyRetry(() => import('./components/HandoverPrompt'));
const CloseSummaryInbox = lazyRetry(() => import('./components/CloseSummaryInbox'));
const CloseReminderBar = lazyRetry(() => import('./components/CloseReminderBar'));
const Sales = lazyRetry(() => import('./components/Sales'));
const FirstSaleTour = lazyRetry(() => import('./components/FirstSaleTour'));

const THEMES_LIST: AppTheme[] = [
  { id: 'gold', name: 'Kampala Gold', brand: '#ffcc00', medium: '#f1c100', light: '#ffedc3' },
  { id: 'emerald', name: 'Nile Emerald', brand: '#10b981', medium: '#059669', light: '#a7f3d0' },
  { id: 'sapphire', name: 'Victoria Sapphire', brand: '#3b82f6', medium: '#2563eb', light: '#bfdbfe' },
  { id: 'ruby', name: 'Sunset Ruby', brand: '#f43f5e', medium: '#e11d48', light: '#fecdd3' },
  { id: 'amber', name: 'Equator Amber', brand: '#f97316', medium: '#ea580c', light: '#ffedd5' },
];

const THEME_MAP = new Map(THEMES_LIST.map(t => [t.id, t]));

const DEFAULT_CATEGORIES = ['Electronics', 'Eatery', 'Drinks', 'Stationery', 'Printing', 'Tailoring', 'Library', 'Sports', 'Graphics'];
const DEFAULT_EXPENSE_CATEGORIES = ['Stock Purchase', 'Utilities', 'Labor', 'Rent', 'Transport', 'Supplies'];

// Drinks must survive: tills created before the Drinks catalog have saved
// lists (local + server) without it, and every background boot-pull would
// otherwise wipe a locally-added Drinks chip again. Injects it right after
// Eatery — unless the owner deliberately deleted it (opt-out flag), so a
// manual delete is never fought.
const NO_DRINKS_KEY = 'boss_pos_no_drinks';
function ensureDrinks(list: string[]): string[] {
  if (list.includes('Drinks')) return list;
  try {
    if (localStorage.getItem(NO_DRINKS_KEY) === '1') return list;
  } catch {}
  const next = [...list];
  const at = next.indexOf('Eatery');
  next.splice(at >= 0 ? at + 1 : next.length, 0, 'Drinks');
  return next;
}

// 0 = never auto-lock. Counting a drawer or walking to the storeroom takes
// longer than ten minutes, and locking unmounts every half-typed form.
const LOCK_OPTIONS = [0, 10, 30, 60];
function lockMinutesOf(s: StoreSettings): number {
  const raw = Number(s.lockMinutes);
  const m = Number.isFinite(raw) ? Math.round(raw) : 10;
  // 0 means never. It has to survive the default, so it is read from the raw
  // value rather than through `|| 10`.
  return LOCK_OPTIONS.includes(m) ? m : 10;
}

const THEME_KEY = 'boss_pos_theme';

const DEFAULT_SETTINGS: StoreSettings = {
  shopName: 'My Shop',
  themeId: 'gold',
  vibe: 'General Store',
  defaultPaymentMethod: 'Cash',
  dailyGoalNum: 10,
  lockMinutes: 10,
  loyaltyEveryN: 10,
  loyaltyPct: 5,
  usdRate: UGX_TO_USD_RATE,
  showTailoring: false,
  showDesign: false,
  showBookings: false,
  showRepairs: false,
  sheetsUrl: '',
};

// Deleted-sale tombstones: an offline DELETE is queued, but the stale
// /api/boot cache still contains the sale — without this, the "deleted" order
// resurrects on the next boot and looks like delete never worked. Tombstoned
// ids are filtered out of every boot payload until the server confirms.
const DELETED_SALES_KEY = 'boss_pos_deleted_sales';
function readDeletedSales(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_SALES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}
function addDeletedSale(id: string): void {
  try {
    const s = readDeletedSales();
    s.add(id);
    localStorage.setItem(DELETED_SALES_KEY, JSON.stringify([...s].slice(-500)));
  } catch {}
}

// Deleted-expense tombstones: same resurrection problem as sales — an offline
// DELETE is queued, but the next 30s background boot still contains the row,
// so it flickers back until the queue flushes. Tombstoned ids stay hidden.
const DELETED_EXPENSES_KEY = 'boss_pos_deleted_expenses';
function readDeletedExpenses(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_EXPENSES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}
function addDeletedExpense(id: string): void {
  try {
    const s = readDeletedExpenses();
    s.add(id);
    localStorage.setItem(DELETED_EXPENSES_KEY, JSON.stringify([...s].slice(-500)));
  } catch {}
}
function removeDeletedExpense(id: string): void {
  try {
    const s = readDeletedExpenses();
    s.delete(id);
    localStorage.setItem(DELETED_EXPENSES_KEY, JSON.stringify([...s].slice(-500)));
  } catch {}
}

// Settings keys that sync to the server. Serialized for the dirty-check that
// stops background boot-pulls from overwriting unsaved local taps.
const SETTINGS_SYNC_KEYS = new Set([
  'shopName','themeId','vibe','defaultPaymentMethod','dailyGoalNum','dailyGoalRevenue','loyaltyEveryN','loyaltyPct','discountPinAbove','commissionPct','receiptFooter','shopType','language','usdRate','momoFeePct','ownerPhone','communityGroupUrl',
  'categories','expenseCategories','showTailoring','showDesign','showBookings','showRepairs','sheetsUrl','eodCapital','branches','lockMinutes','features','ownerName','closeReminderLeadMin','closeReminderSound','closeSummaryAuto',
  'openTime','closeTime','closedDays','blindClose','closeNotifyOwner','cashierTabs','creditBookName','shopPhone','shopLocation','shopTin','momoMtnCode','momoAirtelCode','trades','closeOptions','receiptLogoUrl','cashierHandover','menuMode',
]);
function serializeSettings(s: StoreSettings): string {
  const filtered: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s as unknown as Record<string, unknown>)) {
    if (k === 'hasPin' || k === 'clientWriteId' || k === 'deviceId') continue;
    if (!SETTINGS_SYNC_KEYS.has(k)) continue;
    filtered[k] = v;
  }
  return JSON.stringify(filtered);
}

// Inline add-staff form used in Settings (first setup + later adds).
// Add a person: a NAME and a ROLE. The PIN is not typed and not remembered —
// the till writes one that nobody else on this till has, and hands it over once.
// Asking a manager to invent a PIN is how four people ended up on the same
// number, which is what made the sign-in screen show four names and not hers.
// `managerFirst`: no manager exists yet, so this person has to be one. A shop
// whose only person is a cashier can never open its own Settings again.
function StaffFirstSetup({ onAdd, busy, managerFirst = false }: { onAdd: (name: string, role: 'manager' | 'cashier') => void; busy?: boolean; managerFirst?: boolean }) {
  const [name, setName] = useState('');
  const [pickedRole, setRole] = useState<'manager' | 'cashier'>('cashier');
  const role = managerFirst ? 'manager' : pickedRole;
  return (
    <div>
      <div className="flex items-center gap-2">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={managerFirst ? 'Your name' : 'Name'} aria-label="Name of the person you are adding"
          className="flex-1 min-w-0 h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
        <button onClick={() => { if (name.trim() && !busy) { onAdd(name.trim(), role); setName(''); } }}
          disabled={!name.trim() || busy}
          className="h-11 px-4 bg-gold-brand text-black font-black uppercase text-xs rounded-xl disabled:opacity-40 shrink-0 cursor-pointer">
          {busy ? '…' : 'Add'}
        </button>
      </div>
      {managerFirst ? (
        <p className="text-xs text-amber-300 font-bold mt-2 leading-snug">
          Add yourself first, as the manager. You can add cashiers after that.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 mt-2" role="group" aria-label="Role">
          {([['cashier', 'Cashier', 'Sells and records spending'], ['manager', 'Manager', 'Everything, including money and reports']] as const).map(([key, label, hint]) => (
            <button key={key} type="button" onClick={() => setRole(key)} aria-pressed={role === key}
              className={`min-h-[52px] px-3 py-2 rounded-xl border text-left cursor-pointer ${role === key ? 'border-gold-brand bg-gold-brand/10' : 'border-white/10 bg-[#0A0A0A]'}`}>
              <span className={`block text-xs font-black ${role === key ? 'text-gold-brand' : 'text-zinc-300'}`}>{label}</span>
              <span className="block text-[11px] text-zinc-500 font-medium leading-snug">{hint}</span>
            </button>
          ))}
        </div>
      )}
      <p className="text-[11px] text-zinc-500 mt-2 leading-snug">
        The till makes their PIN and shows it once. Write it down and give it to them.
      </p>
    </div>
  );
}

// Settings accordion section: one collapsible card per area so the panel
// reads as doors (Shop, Selling, Staff, Money, Security, Look, Data), not
// eighty inputs. Which door is open sticks per device.
function SettingsSection({ id, icon: Icon, title, hint, open, onToggle, children }: {
  id: string;
  icon: ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  // The tiles above are the menu; only the chosen page is on screen.
  if (!open) return null;
  return (
    <section id={id} className="boss-card rounded-2xl border border-white/5 overflow-hidden scroll-mt-2">
      <button onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center gap-2.5 px-4 py-3.5 text-left cursor-pointer active:bg-white/5 transition-colors">
        <Icon className="w-4 h-4 text-gold-brand shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block text-xs font-black text-white uppercase tracking-widest">{title}</span>
          <span className="block text-[10px] text-zinc-500 font-bold truncate">{hint}</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-zinc-500 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-4 pb-4 space-y-3 border-t border-white/5 pt-3">{children}</div>}
    </section>
  );
}

// "Where am I?" The bottom nav highlighted one item for two different screens
// (Money covered both Reports and Spend; More covered both Stock and Close day),
// and nothing anywhere said the name of the screen you were on — so four of the
// five screens had no name at all. The top bar now carries it, which is also
// where the eye already goes looking for the shop name.
// Each screen gets a plain-language subtitle so a new user knows what the
// screen is for without guessing. Keep them to one short sentence.
// Plain-language titles. Short words a new cashier understands on first read.
const SCREEN_TITLES: Record<string, { title: string; hint: string }> = {
  sales: { title: 'Sell', hint: 'Add items to the cart, then check out' },
  analytics: { title: 'Sales report', hint: 'What you sold and earned today' },
  expenses: { title: 'Money spent', hint: 'Rent, supplies, wages and other costs' },
  inventory: { title: 'Stock', hint: 'What you have on the shelf' },
  registers: { title: 'End of day', hint: 'Count money, check stock, plan tomorrow' },
  suppliers: { title: 'Suppliers', hint: 'Who you buy stock from' },
  customers: { title: 'Customers', hint: 'People who buy on credit' },
  tailoring: { title: 'Tailor', hint: 'Sewing orders and fittings' },
  designs: { title: 'Print & design', hint: 'Print and design jobs' },
  eatery: { title: 'Eatery', hint: 'Food and drink menu' },
  production: { title: 'Production', hint: 'What the kitchen made today' },
  repairs: { title: 'Repairs', hint: 'Items being fixed' },
  bookings: { title: 'Bookings', hint: 'Appointments and reservations' },
  quotes: { title: 'Quotes', hint: 'Price quotes for customers' },
};

const SETTINGS_SECTIONS = [
  { key: 'shop', label: 'Shop' },
  { key: 'close', label: 'Close day' },
  { key: 'selling', label: 'Selling' },
  { key: 'staff', label: 'Staff' },
  { key: 'staff-doors', label: 'Cashiers' },
  { key: 'money', label: 'Money' },
  { key: 'security', label: 'PINs' },
  { key: 'look', label: 'Look' },
  { key: 'data', label: 'Data' },
  { key: 'billing', label: 'Billing' },
  { key: 'online', label: 'Online shop' },
] as const;

const SETTINGS_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  shop: Store, close: LayoutGrid, selling: ShoppingCart, staff: Users, 'staff-doors': LayoutGrid,
  money: Wallet, security: User, look: Palette, data: Database, billing: ReceiptText, online: Globe,
};

// Subscription billing panel (Settings → Subscription, manager only): shows
// the shop's plan, how to pay, and the claims the shop has filed. Payment is
// a transfer to the operator's MoMo/bank, then a claim with the reference —
// the operator confirms the money from their console, so a plan is never
// marked "paid" by the phone that filed it.
const BILLING_PLAN_PRESETS: Array<{ amount: number; label: string }> = [
  // Same prices as landing/index.html, landing/terms.html and /api/plans.
  { amount: 20000, label: 'Month' },
  { amount: 185000, label: 'Year' },
  { amount: 12000, label: 'First 25' },
];
function BillingPanel({ formatCurrency, triggerToast }: {
  formatCurrency: (v: number) => string;
  triggerToast: (msg: string, type: 'success' | 'error' | 'info') => void;
}) {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'momo' | 'bank' | 'cash'>('momo');
  const [reference, setReference] = useState('');
  const [filing, setFiling] = useState(false);
  const ugx = (v: number) => formatCurrency(v);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    billingApi.status()
      .then(s => { if (alive) { setStatus(s); setLoading(false); } })
      .catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const file = async () => {
    const amt = Math.round(parseFloat(amount) || 0);
    if (amt <= 0) { triggerToast('Enter the amount you paid', 'error'); return; }
    if (method === 'momo' && !reference.trim()) { triggerToast('Add the MoMo transaction ID so the payment can be found', 'error'); return; }
    // The claim is filed, not "paid": the operator confirms the money before
    // anything activates, so this message must say what actually happened.
    setFiling(true);
    try {
      await billingApi.claim({ amount: amt, method, reference: reference.trim(), note: undefined });
      triggerToast('Claim sent — it shows as "waiting" until the payment is confirmed', 'success');
      setAmount(''); setReference('');
      const s = await billingApi.status();
      setStatus(s);
    } catch (err) {
      triggerToast(err instanceof Error ? err.message.slice(0, 90) : 'Could not file the claim', 'error');
    } finally {
      setFiling(false);
    }
  };

  if (loading) return <p className="text-[11px] text-zinc-500 font-bold uppercase">Reading subscription…</p>;
  const tenant = status?.tenant || null;
  const sub = status?.subscription || null;
  const instructions = status?.instructions;
  const claims = status?.claims || [];
  const myMethodLabel = Object.entries(status?.methods || {}).find(([k]) => k === method)?.[1] || method;

  return (
    <div className="border-t border-white/5 pt-3 space-y-2" data-testid="billing-panel">
      <div className="flex items-center justify-between text-[11px] font-bold">
        <span className="text-zinc-400 uppercase tracking-wider">{tenant?.name || 'This shop'}</span>
        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${sub?.current_period_end ? 'border border-amber-800/40 text-amber-300' : 'bg-emerald-950/40 border border-emerald-800/40 text-emerald-300'}`}>
          {sub ? `${sub.plan || tenant?.plan || 'basic'} · ${sub.status || 'active'}` : `${tenant?.plan || 'basic'} · ${tenant?.status || 'active'}`}
        </span>
      </div>

      {(instructions?.momoNumber || instructions?.bank || instructions?.notes) && (
        <div className="rounded-xl bg-[#0A0A0A] border border-white/5 p-3 space-y-1.5" data-testid="billing-instructions">
          <p className="text-[10px] font-black text-gold-brand uppercase tracking-widest">How to pay</p>
          {instructions.momoNumber && (
            <p className="text-[11px] text-zinc-300 font-bold">Mobile money: {instructions.momoNumber}{instructions.momoName ? ` (${instructions.momoName})` : ''}</p>
          )}
          {instructions.bank && <p className="text-[11px] text-zinc-300 font-bold">Bank: {instructions.bank}</p>}
          {instructions.notes && <p className="text-[10px] text-zinc-500">{instructions.notes}</p>}
        </div>
      )}

      <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Paid? File the proof — the provider confirms it. Nothing activates by itself.</p>
      <div className="grid grid-cols-3 gap-2">
        {BILLING_PLAN_PRESETS.map(p => (
          <button key={p.label} onClick={() => setAmount(String(p.amount))} aria-pressed={amount === String(p.amount)}
            className={`h-10 rounded-xl border text-[10px] font-black uppercase tracking-wider cursor-pointer active:scale-95 transition-all ${amount === String(p.amount) ? 'bg-gold-brand border-gold-brand text-black' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
            {p.label}<span className="block text-[8px] opacity-80 tabular-nums">{ugx(p.amount)}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount (UGX)" inputMode="numeric"
          aria-label="Amount paid"
          className="h-11 bg-[#0A0A0A] border border-white/10 rounded-xl px-3 text-sm font-bold text-white outline-none focus:border-gold-brand tabular-nums" />
        <select value={method} onChange={e => setMethod(e.target.value as 'momo' | 'bank' | 'cash')} aria-label="How you paid"
          className="h-11 bg-[#0A0A0A] border border-white/10 rounded-xl px-2 text-xs font-bold text-white outline-none focus:border-gold-brand">
          <option value="momo">Mobile Money</option>
          <option value="bank">Bank transfer</option>
          <option value="cash">Cash</option>
        </select>
      </div>
      <input type="text" value={reference} onChange={e => setReference(e.target.value)} placeholder={method === 'momo' ? 'MoMo transaction ID (e.g. TP 2X9…)' : 'Reference (slip, deposit, receipt no.)'}
        aria-label="Payment reference"
        className="w-full h-11 bg-[#0A0A0A] border border-white/10 rounded-xl px-3 text-sm font-bold text-white outline-none focus:border-gold-brand" />
      <button onClick={() => void file()} disabled={filing}
        className="w-full h-11 bg-cyan-600 hover:bg-cyan-500 text-black font-black uppercase tracking-widest text-xs rounded-xl cursor-pointer active:scale-95 transition-all disabled:opacity-60"
        aria-label={`File ${myMethodLabel} payment claim${amount ? ` of ${ugx(Math.round(parseFloat(amount) || 0))}` : ''}`}>
        {filing ? 'Sending…' : 'Send payment claim'}
      </button>

      {claims.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Your payment claims</p>
          <div className="divide-y divide-white/5">
            {claims.slice(0, 8).map(c => (
              <div key={c.id} className="flex items-center gap-2 py-1.5 text-[10px] font-bold">
                <span className={`shrink-0 px-1.5 py-0.5 rounded uppercase text-[8px] font-black ${c.status === 'approved' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : c.status === 'rejected' ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-amber-950 text-amber-300 border border-amber-800'}`}>
                  {c.status === 'approved' ? 'confirmed' : c.status === 'rejected' ? 'rejected' : 'waiting'}
                </span>
                <span className="text-zinc-200 tabular-nums">{ugx(c.amount)}</span>
                <span className="text-zinc-500 uppercase">{Object.entries(status?.methods || {}).find(([k]) => k === c.method)?.[1] || c.method}</span>
                {c.reference && <span className="text-zinc-600 truncate min-w-0">{c.reference}</span>}
                <span className="text-zinc-600 shrink-0 ml-auto">{c.created_at ? formatDate(c.created_at) : ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** What a queued change is, in the shop's words rather than a web address. */
const plainChange = (path: string): string => {
  const kinds: [RegExp, string][] = [[/sales/, 'Sale'], [/expenses|stock-purchases/, 'Spending'], [/credit/, 'Debt'], [/products/, 'Item'], [/transfers|settlements|bank/, 'Money moved'], [/production|wastage/, 'Kitchen record'], [/settings/, 'Settings']];
  return kinds.find(([re]) => re.test(path))?.[1] || 'Change';
};

export default function App() {  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored) return stored === 'dark' ? 'dark' : 'light';
      const prefersDark = typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
      return prefersDark ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  useEffect(() => {
    try {
      if (theme === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
      document.documentElement.classList.toggle('light-theme', theme === 'light');
    } catch {}
  }, [theme]);
  // Per device. This state only re-renders the buttons in Settings.
  const [sound, setSoundState] = useState(soundOn);
  const [vibrate, setVibrateState] = useState(vibrateOn);
  // Simple till: attendant mode hides discounts, quotes and parking.
  // Per device (manager flips it on the attendant's phone).
  const [simpleTill, setSimpleTill] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_simple_till') === '1'; } catch { return false; }
  });
  const toggleSimpleTill = () => {
    setSimpleTill(prev => {
      const next = !prev;
      try {
        localStorage.setItem('boss_pos_simple_till', next ? '1' : '0');
        window.dispatchEvent(new Event('boss_pos_simple_till'));
      } catch {}
      return next;
    });
  };
  // Turning one on plays it, so the owner knows what they chose.
  const toggleSound = () => { setSound(!sound); setSoundState(!sound); if (!sound) signal('sale'); };
  const toggleVibrate = () => { setVibrate(!vibrate); setVibrateState(!vibrate); if (!vibrate) signal('good'); };
  // Which screen she was on survives a re-lock. It used to reset to Sell every
  // time, while the half-built SALE survived — so the one thing you can lose by
  // locking the till was where you were, which is the thing that costs nothing
  // to keep. (The lock screen stays an early return on purpose: rendering the
  // app underneath it would fire data fetches and open the event stream on a
  // locked till.)
  const [activeTab, setActiveTab] = useState<'sales' | 'inventory' | 'analytics' | 'expenses' | 'registers'>(() => {
    try {
      const stored = localStorage.getItem('boss_pos_tab');
      return stored === 'inventory' || stored === 'analytics' || stored === 'expenses' || stored === 'registers' || stored === 'sales'
        ? stored
        : 'sales';
    } catch {
      return 'sales';
    }
  });
  useEffect(() => {
    try { localStorage.setItem('boss_pos_tab', activeTab); } catch {}
  }, [activeTab]);
  const [showSuppliers, setShowSuppliers] = useState(false);
  const [showMore, setShowMore] = useState(false);
  // Sell / Money / More for a new shop, all five tabs once it is busy. The
  // owner can fix either one for every device (utils/menuMode).
  const [navMode, setNavMode] = useState<'simple' | 'full'>(() => {
    try {
      const stored = localStorage.getItem('boss_pos_nav_mode');
      if (stored === 'simple' || stored === 'full') return stored;
    } catch {}
    return 'simple';
  });
  const setNav = (m: 'simple' | 'full') => {
    setNavMode(m);
    try { localStorage.setItem('boss_pos_nav_mode', m); } catch {}
    setShowMore(false);
  };
  // Consistent back (#24): Escape closes the More sheet like ✕ / backdrop.
  useEffect(() => {
    if (!showMore) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowMore(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showMore]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [bulkKind, setBulkKind] = useState<BulkKind | null>(null);
  // Settings accordion: which door is open sticks per device (default Shop).
  const [settingsSection, setSettingsSection] = useState<string>(() => {
    try { return localStorage.getItem('boss_pos_settings_section') || ''; } catch { return ''; }
  });
  const openSettingsSection = (key: string) => {
    setSettingsSection(key);
    try { localStorage.setItem('boss_pos_settings_section', key); } catch {}
    try {
      requestAnimationFrame(() => document.getElementById(`set-${key}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    } catch {}
  };
  const toggleSettingsSection = (key: string) => {
    const next = settingsSection === key ? '' : key;
    setSettingsSection(next);
    try { localStorage.setItem('boss_pos_settings_section', next); } catch {}
  };
  const [loading, setLoading] = useState(true);
  const [authState, setAuthState] = useState<'booting' | 'locked' | 'ready'>('booting');
  // True when the shop has no PIN set: the till is open to anyone. The server
  // flags this on every unlock so the warning cannot be forgotten.
  const [openTill, setOpenTill] = useState(false);
  // When the clipboard is refused outright, the support details are shown so
  // they can be selected and pasted by hand rather than lost.
  const [supportFallbackText, setSupportFallbackText] = useState('');
  // Two accounts can share a 4-digit PIN. The gate then asks which person this
  // is rather than guessing, and no token is issued until they answer.
  const [unlockCandidates, setUnlockCandidates] = useState<Array<{ id: string; name: string; role: 'manager' | 'cashier' }> | null>(null);
  const [unlockPin, setUnlockPin] = useState('');
  // Why the till keeps asking for PIN: last 10 lock reasons (boot/idle/revoke).
  const [lockLog, setLockLog] = useState<LockEvent[]>(() => {
    try { return readLockLog(); } catch { return []; }
  });
  // First-run setup checklist: hidden forever once dismissed or complete.
  // "What does this shop trade in?" — asked once per phone, skippable, and it
  // changes nothing about how a sale is recorded. The answer lives in settings
  // so it follows the shop, not the phone.
  // The one button that turns "it broke" into a screenshot with a timestamp in
  // it. Read-only: it cannot refuse and it writes nothing.
  const [showTillCheck, setShowTillCheck] = useState(false);
  const [showPhoneMenu, setShowPhoneMenu] = useState(false);
  const [tradesAsked, setTradesAsked] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_trades_asked') === '1'; } catch { return false; }
  });
  const [setupDismissed, setSetupDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_setup_done') === '1'; } catch { return false; }
  });
  // One-item carousel: only the current step shows, Next cycles the undone ones.
  const [setupIdx, setSetupIdx] = useState(0);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);

  // Settings search, and the doors in the order THIS shop needs them: a tailor
  // should not be scrolling past Eatery doors to find their PINs.
  const [settingsSearch, setSettingsSearch] = useState('');
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_show_advanced_settings') === '1'; } catch { return false; }
  });
  const SETTINGS_INDEX: Array<{ id: string; door: string; label: string; text: string; scope: 'shop' | 'phone' }> = [
    { id: 'online', door: 'online', label: 'Online shop', text: 'a page buyers can open and order from on WhatsApp', scope: 'shop' },
    { id: 'shopname', door: 'shop', label: 'Shop name', text: 'what the till and the receipts call this shop', scope: 'shop' },
    { id: 'shoptype', door: 'shop', label: 'Shop type', text: 'which trade unlocks which screens', scope: 'shop' },
    { id: 'receipt', door: 'shop', label: 'Receipt footer and logo', text: 'printed under every receipt', scope: 'shop' },
    { id: 'hours', door: 'shop', label: 'Opening hours', text: 'when the shop is open, for the till reminder', scope: 'shop' },
    { id: 'lang', door: 'shop', label: 'Language', text: 'English or Luganda, and the till PIN screen', scope: 'shop' },
    { id: 'grid', door: 'selling', label: 'Sold-out items on the grid', text: 'hide the ones you cannot sell right now', scope: 'phone' },
    { id: 'simple', door: 'selling', label: 'Simple menu', text: 'fewer buttons, for a new till', scope: 'phone' },
    { id: 'goal', door: 'selling', label: 'Daily sales goal', text: 'the target shown on the dashboard', scope: 'shop' },
    { id: 'loyalty', door: 'selling', label: 'Regulars reward', text: 'every Nth visit earns a discount', scope: 'shop' },
    { id: 'close', door: 'close', label: 'Close day', text: 'boss, bank, mobile money, leftovers, stock, debts', scope: 'shop' },
    { id: 'staff', door: 'staff', label: 'Staff logins', text: 'one PIN per person, and each PIN is written for you', scope: 'shop' },
    { id: 'handover', door: 'staff-doors', label: 'Cashier hand-overs', text: 'let a seller claim money given to a named manager', scope: 'shop' },
    { id: 'doors', door: 'staff-doors', label: 'What cashiers can open', text: 'Close day, Stock, Sales', scope: 'shop' },
    { id: 'seller', door: 'staff', label: 'Seller name', text: 'stamped on sales when nobody is signed in', scope: 'shop' },
    { id: 'blind', door: 'staff', label: 'Blind close', text: 'cashiers close without seeing any totals', scope: 'shop' },
    { id: 'notify', door: 'staff', label: 'WhatsApp the owner after close', text: 'sends the evening summary', scope: 'shop' },
    { id: 'capital', door: 'money', label: 'Money kept for tomorrow', text: 'the float each department carries over', scope: 'shop' },
    { id: 'ownerphone', door: 'money', label: 'Owner number', text: 'where the close summary goes', scope: 'shop' },
    { id: 'discountpin', door: 'security', label: 'Manager needed above', text: 'the discount a manager must approve', scope: 'shop' },
    { id: 'rescue', door: 'security', label: 'Rescue PIN', text: 'a backup way into the till', scope: 'shop' },
    { id: 'lockmins', door: 'security', label: 'Lock the till after', text: 'minutes of no tapping', scope: 'shop' },
    { id: 'pin', door: 'security', label: 'The till PIN', text: 'opens the device without naming a person', scope: 'shop' },
    { id: 'bigtext', door: 'look', label: 'Big text', text: 'larger type on this phone only', scope: 'phone' },
    { id: 'theme', door: 'look', label: 'Colours', text: 'light or dark on this phone', scope: 'phone' },
    { id: 'sheets', door: 'data', label: 'Google Sheet backup', text: 'a copy of every sale, every day', scope: 'shop' },
    { id: 'export', door: 'data', label: 'Export or back up', text: 'take the shop\'s data with you', scope: 'shop' },
    { id: 'billing', door: 'billing', label: 'Subscription', text: 'your plan, how to pay, and the payment claims you filed', scope: 'shop' },
  ];
  const settingsResults = useMemo(() => {
    const q = settingsSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    return SETTINGS_INDEX.filter(hit => (
      hit.label.toLowerCase().includes(q) || hit.text.toLowerCase().includes(q)
    )).slice(0, 8);
  }, [settingsSearch]);
  const orderedSections = useMemo(() => {
    const wanted = settings.trades;
    const base = (!Array.isArray(wanted) || wanted.length === 0) ? SETTINGS_SECTIONS : [...SETTINGS_SECTIONS].sort((a, b) => {
      const leads: Record<string, string[]> = {
        kitchen: ['selling', 'money', 'staff', 'security'],
        orders: ['staff', 'money', 'security', 'data'],
        services: ['staff', 'selling', 'money', 'security'],
        sell: ['inventory', 'staff', 'money', 'security'],
      };
      const first = leads[wanted[0]] || [];
      const ia = first.indexOf(a.key), ib = first.indexOf(b.key);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    // Essentials first; advanced (permissions, money, look, data, billing)
    // stay hidden until the owner asks for them — keeps the settings screen
    // from feeling like a wall on first open.
    const advanced = new Set(['staff-doors', 'money', 'look', 'data', 'billing']);
    if (showAdvancedSettings || settingsSearch.trim().length >= 2) return base;
    return base.filter(s => !advanced.has(s.key));
  }, [settings.trades, showAdvancedSettings, settingsSearch]);
  // Every configured department — what the question is allowed to hide.
  const departmentKeys = useMemo(() => {
    const cats = Array.isArray(settings.categories) ? settings.categories.filter(Boolean) : [];
    return Array.from(new Set(cats.filter(c => typeof c === 'string' && c.trim())));
  }, [settings.categories]);
  // Item 19, first half: "Big text" is about the eyes holding the phone, so it
  // belongs to the phone. It used to sync, which meant a seller enlarging the
  // text for herself silently changed every till in the shop — and the value
  // the server sends back would undo her anyway. The phone's own copy wins.
  const [bigText, setBigText] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_big_text') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('boss_pos_big_text', bigText ? '1' : '0'); } catch {}
    try { document.documentElement.classList.toggle('large-text', bigText); } catch {}
  }, [bigText]);
  const [staffName, setStaffName] = useState<string>(() => {
    try { return localStorage.getItem('boss_pos_staff') || ''; } catch { return ''; }
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  // Simple → Full derivation must sit AFTER sales state (TDZ otherwise).
  const isSimpleNav = menuModeFor(settings.menuMode, sales.length, navMode) === 'simple';
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierPrices, setSupplierPrices] = useState<SupplierPrice[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  // This till's branch (per-device, never synced — each phone belongs to one branch).
  const [tillBranch, setTillBranch] = useState<string>(() => {
    try { return localStorage.getItem('boss_pos_branch') || ''; } catch { return ''; }
  });
  useEffect(() => {
    try { localStorage.setItem('boss_pos_branch', tillBranch || ''); } catch {}
  }, [tillBranch]);
  // The device remembers who signed in — but only for TODAY. A proven sign-in
  // writes both the id and the day stamp; anything older than today is Monday's
  // news and the till asks fresh. This is what makes "PIN once a day" true
  // without letting yesterday's person sell all week.
  const [activeStaffId, setActiveStaffId] = useState<string | null>(() => {
    try {
      const id = localStorage.getItem('boss_pos_staff_id');
      const today = sellerTodayOf();
      return id && today?.id === id ? id : null;
    } catch { return null; }
  });
  const [showStaffSwitcher, setShowStaffSwitcher] = useState(false);
  const [staffVerifying, setStaffVerifying] = useState(false);
  const [staffVerifyError, setStaffVerifyError] = useState<string | null>(null);
  const draftScope = useMemo<CheckoutDraftScope>(() => ({ branch: tillBranch, tillId: activeStaffId || 'device' }), [tillBranch, activeStaffId]);
  const draftScopeKey = checkoutDraftScopeKey(draftScope);

  // Role gates. Zero staff rows = legacy behavior: everything open, manager
  // PIN prompts as before. Once staff exist, cashiers sell + expenses only.
  const staffConfigured = staffList.length > 0;
  // Money handed to a person that this device's staff member still has to
  // confirm. Drives the full-screen "did you receive this?" prompt.
  const [pendingHandoffs, setPendingHandoffs] = useState<MomoTransfer[]>([]);
  const [handoffSummary, setHandoffSummary] = useState<HandoverSummary | null>(null);
  // Owner/manager evening briefings filed at close. Unread ones pop up once;
  // the inbox stays one tap away in the header for managers.
  const [closeSummaries, setCloseSummaries] = useState<CloseSummary[]>([]);
  const [showSummaryInbox, setShowSummaryInbox] = useState(false);
  const summaryAutoOpened = useRef(false);
  const [seenSummaryIds, setSeenSummaryIds] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('boss_pos_seen_summaries') || '[]');
      return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
    } catch { return []; }
  });
  const markSummariesSeen = useCallback((ids: string[]) => {
    setSeenSummaryIds(prev => {
      const next = [...prev];
      for (const id of ids) if (!next.includes(id)) next.push(id);
      try { localStorage.setItem('boss_pos_seen_summaries', JSON.stringify(next.slice(-200))); } catch {}
      return next.slice(-200);
    });
  }, []);
  const activeStaff = activeStaffOf(staffList, activeStaffId);
  // Sign-in list: active people, alphabetical, plus whoever sold earlier today.
  // Sorted because the shop looks for a person by name, not by join date.
  const switcherStaff = useMemo(
    () => staffList.filter((s) => s.active).slice().sort((a, b) => a.name.localeCompare(b.name)),
    [staffList],
  );
  const [sellerToday, setSellerToday] = useState<SellerToday | null>(() => sellerTodayOf());
  // She chose to sell without a name. The mandatory "Who is selling?" screen
  // used to have no exit at all, so a seller whose own PIN did not match was
  // pushed into picking a colleague — and every sale she rang was stamped with
  // that colleague's name. Selling unattributed is wrong; selling as somebody
  // else is worse.
  const [sellAsTillSession, setSellAsTillSession] = useState(false);
  // Same stored preference the till grid reads; nothing is stored = off, which
  // is what an untouched till has always shown.
  const [showSoldOut, setShowSoldOut] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_instock_only') === '0'; } catch { return false; }
  });
  const activeRole = activeStaff?.role || null;
  const [staffLoaded, setStaffLoaded] = useState(false);
  const isManager = staffLoaded ? isManagerRole(activeRole, staffConfigured) : activeRole === 'manager';
  // Manager-chosen cashier doors (Settings → Staff). Sell + Spend always on.
  const cashierDoors = useMemo<TillTab[]>(() => settings.cashierTabs ?? ['registers'], [settings.cashierTabs]);
  const tabOpen = (tab: 'sales' | 'inventory' | 'analytics' | 'expenses' | 'registers'): boolean =>
    canAccessTab(tab, activeRole, staffConfigured, cashierDoors);
  const [creditPayments, setCreditPayments] = useState<CreditPayment[]>([]);
  const [creditEats, setCreditEats] = useState<CreditEat[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  // Saved number for a debt reminder, matched on the name the till typed.
  const phoneFor = (name: string) => customers.find(c => c.name.trim().toLowerCase() === name.trim().toLowerCase())?.phone;
  const [productionRegisters, setProductionRegisters] = useState<ProductionRegister[]>([]);
  const [wastageLogs, setWastageLogs] = useState<WastageLog[]>([]);
  const [momoTransfers, setMomoTransfers] = useState<MomoTransfer[]>([]);
  // Money out is manager-only, so a till-only session cannot even list it.
  // Remember that: an empty list we were not allowed to read is not an empty day.
  const [moneyOutBlocked, setMoneyOutBlocked] = useState(false);
  // Why the last close summary did not reach the owner, if it did not.
  const [closeSummaryError, setCloseSummaryError] = useState('');
  const [categories, setCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('boss_pos_categories');
      return ensureDrinks(saved ? JSON.parse(saved) : DEFAULT_CATEGORIES);
    } catch { return DEFAULT_CATEGORIES; }
  });
  const [expenseCategories, setExpenseCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('boss_pos_expense_categories');
      return saved ? JSON.parse(saved) : DEFAULT_EXPENSE_CATEGORIES;
    } catch { return DEFAULT_EXPENSE_CATEGORIES; }
  });
  const [cart, setCartState] = useState<SaleItem[]>(() => {
    try { return readCheckoutDraftSync(draftScope)?.cart || []; } catch { return []; }
  });
  const cartRevision = useRef(0);
  const setCart = useCallback((value: SaleItem[] | ((current: SaleItem[]) => SaleItem[])) => {
    cartRevision.current += 1;
    setCartState(current => typeof value === 'function' ? value(current) : value);
  }, []);
  const cartHydrated = useRef(false);
  const [cartDraftReady, setCartDraftReady] = useState(false);

  const [isQuickSale, setIsQuickSale] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  // Read inside triggerToast, which must not re-create itself on every message.
  const toastMessageRef = useRef<string | null>(null);
  const toastTypeRef = useRef<'success' | 'error' | 'info'>('success');
  const [toastAction, setToastAction] = useState<ToastAction | undefined>(undefined);
  const [apiError, setApiError] = useState(false);
  const [isOnline, setIsOnline] = useState(() => {
    try { return typeof navigator !== 'undefined' ? navigator.onLine : true; } catch { return true; }
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [outboxCountsState, setOutboxCountsState] = useState<OutboxCounts>({ total: 0, pending: 0, queued: 0, sending: 0, retrying: 0, blockedAuth: 0, synced: 0, failed: 0 });
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [showAudit, setShowAudit] = useState(false);
  const [auditFilter, setAuditFilter] = useState('');
  const [supportReport, setSupportReport] = useState<ReadyReport | null>(null);
  const [clientErrors, setClientErrors] = useState<ClientErrorRecord[]>([]);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  // A newer build exists on the server. Surfaced as a floating banner so the
  // till can be upgraded in one tap instead of digging through Settings.
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateServerShort, setUpdateServerShort] = useState<string | null>(null);
  const [sheetStatus, setSheetStatus] = useState<{ configured: boolean; lastError: string | null; lastOkAt: string | null } | null>(null);
  const [efrisForm, setEfrisForm] = useState<EfrisConfig | null>(null);
  const [efrisToken, setEfrisToken] = useState('');
  const [efrisHasToken, setEfrisHasToken] = useState(false);
  const [efrisSaving, setEfrisSaving] = useState(false);
  const [outboxPreview, setOutboxPreview] = useState<OutboxEntry[]>([]);
  // Offline writes the server refused (conflict / sold out / rejected): kept
  // in plain language so the owner can re-enter what matters.
  const [syncReview, setSyncReview] = useState<SyncReviewItem[]>([]);
  const canInstall = useCanInstall();
  // Dismissed forever once the user says "not now" — the banner must never nag.
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem('boss_pos_install_dismissed') === '1'; } catch { return false; }
  });
  const [reconcileResult, setReconcileResult] = useState<ReconcileResult | null>(null);

  const readyRef = useRef(false);

  // One slot, so the newest message wins — except over an error that is still
  // on screen. "Managers only" and "that day's books are closed" are the two
  // sentences in this app she most needs to read, and a three-minute sync
  // report was replacing them mid-read.
  const triggerToast: TriggerToast = (msg, type, action) => {
    if (toastTypeRef.current === 'error' && type !== 'error' && toastMessageRef.current) return;
    toastTypeRef.current = type;
    toastMessageRef.current = msg;
    setToastMessage(msg);
    setToastType(type);
    setToastAction(action);
    signalMessage(type);
  };

  const refreshOutboxState = useCallback(async () => {
    try {
      const [items, counts] = await Promise.all([listOutboxItemsAsync(), outboxCountsAsync()]);
      setOutboxPreview(items.slice(-20).reverse());
      setOutboxCountsState(counts);
      setPendingCount(counts.pending);
    } catch {}
  }, []);

  const formatSyncedAgo = (ts: number) => {
    const secs = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (secs < 60) return 'just now';
    const mins = Math.round(secs / 60);
    return mins < 60 ? `${mins}m ago` : `${Math.round(mins / 60)}h ago`;
  };

  // Shared boot-apply: lands a /api/boot payload into local state + caches. Used
  // by the initial load AND the silent 3-minute background refresh (multi-till).
  // Declared above the persist effect so both share lastSentSettingsRef.
  const lastSentSettingsRef = useRef<string>('');
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // Every local write advances this revision. A boot request captures the
  // revision it started under; if a write lands before the response arrives,
  // that response is stale and must never replace the acknowledged UI state.
  const dataWriteRevisionRef = useRef(0);
  const bootRequestSeqRef = useRef(0);
  const markDataChanged = useCallback(() => { dataWriteRevisionRef.current += 1; }, []);
  const applyBootData = useCallback((d: BootData) => {
    // Settings revert guard: if the user tapped theme/language/etc. locally
    // and the PUT hasn't landed yet, a background boot-pull must NOT overwrite
    // the fresh tap with stale server values (the "forces my choice back"
    // glitch). Dirty local settings win; the debounced PUT below saves them.
    let settingsDirty = false;
    try {
      settingsDirty = lastSentSettingsRef.current !== '' &&
        serializeSettings(settingsRef.current) !== lastSentSettingsRef.current;
    } catch { settingsDirty = false; }
    const queued = peekOutbox();
    const settingsPending = queued.some((entry) => entry.path === '/api/settings' && entry.status !== 'synced' && entry.status !== 'failed');
    if (!settingsDirty && !settingsPending) {
      setSettings(d.settings);
      try { lastSentSettingsRef.current = serializeSettings(d.settings); } catch {}
      if (d.settings.categories && Array.isArray(d.settings.categories) && d.settings.categories.length > 0) setCategories(ensureDrinks(d.settings.categories));
      if (d.settings.expenseCategories && Array.isArray(d.settings.expenseCategories) && d.settings.expenseCategories.length > 0) setExpenseCategories(d.settings.expenseCategories);
    }
    const mergedProducts = holdPendingProducts(d.products, queued);
    const enriched = enrichProductsWithIcons(mergedProducts);
    setProducts(enriched);
    saveProducts(enriched);
    setSuppliers(d.suppliers);
    setSupplierPrices(d.supplierPrices || []);
    setStaffList(d.staff || []);
    setStaffLoaded(true);
    try {
      const tomb = readDeletedSales();
      setSales(holdPendingSales(d.sales, queued).filter(s => !tomb.has(s.id)));
    } catch {
      setSales(holdPendingSales(d.sales, queued));
    }
    try {
      const tomb = readDeletedExpenses();
      setExpenses(normalizeExpenses(d.expenses || []).filter(e => !tomb.has(e.id)));
    } catch {
      setExpenses(normalizeExpenses(d.expenses || []));
    }
    // Queued collections are already announced on this phone; without the hold
    // a boot would print those lines back into the book as unpaid.
    const queuedCredit = pendingCreditWrites();
    setCreditPayments(holdPendingCreditPayments(d.managerOnlyHidden?.includes('creditPayments') ? (d.drawerCollections || []) : d.creditPayments, queuedCredit));
    setCreditEats(holdPendingCreditEats(d.creditEats, queuedCredit));
    setCustomers(d.customers || []);
    setProductionRegisters(d.productionRegisters);
    setWastageLogs(d.wastageLogs);
    setMomoTransfers(d.momoTransfers || []);
    // The boot payload leaves out the manager-only tables for a seller. Do NOT
    // cache the empty stand-in: a cached [] would read as a day with no money
    // moved, which is exactly the lie the blocked banner exists to prevent.
    const hidden = Array.isArray(d.managerOnlyHidden) ? d.managerOnlyHidden : [];
    if (hidden.includes('momoTransfers')) {
      setMomoTransfers([]);
      setMoneyOutBlocked(true);
    } else {
      setMoneyOutBlocked(false);
      primeCache('/api/momo-transfers', d.momoTransfers || []);
    }
    if (!hidden.includes('creditPayments')) primeCache('/api/credit-payments', d.creditPayments || []);
    // Warm per-endpoint caches so later reads (and offline reloads) hit cache.
    primeCache('/api/products', mergedProducts);
    primeCache('/api/suppliers', d.suppliers);
    primeCache('/api/supplier-prices', d.supplierPrices || []);
    primeCache('/api/staff', d.staff || []);
    primeCache('/api/sales', holdPendingSales(d.sales, queued));
    primeCache('/api/expenses', d.expenses);
    primeCache('/api/credit-eats', d.creditEats);
    primeCache('/api/customers', d.customers || []);
    primeCache('/api/production-register', d.productionRegisters);
    primeCache('/api/wastage-log', d.wastageLogs);
    primeCache('/api/settings', d.settings);
    setLastSyncedAt(Date.now());
  }, []);

  // Only the newest boot request may paint. A request that started before a
  // local write is discarded even if it resolves last; otherwise an old boot
  // can remove a just-saved sale or restore pre-sale stock.
  const loadBootData = useCallback(async (): Promise<BootData | null> => {
    const request = ++bootRequestSeqRef.current;
    const revision = dataWriteRevisionRef.current;
    const d = await bootApi.get();
    if (request !== bootRequestSeqRef.current || revision !== dataWriteRevisionRef.current) return null;
    applyBootData(d);
    return d;
  }, [applyBootData]);

  const fetchAllData = async () => {
    const cached = loadProducts();
    if (cached) {
      // Warm boot: paint the cached shelf instantly, then refresh EVERYTHING
      // underneath. Returning here used to leave sales/production empty until
      // the next poll — the "made today 0 on my phone" ghost.
      setProducts(enrichProductsWithIcons(cached));
      setLoading(false);
      try {
        await loadBootData();
      } catch {
        // Cache stands; the periodic poll retries silently.
      }
      return;
    }

    if (!navigator.onLine) {
      setLoading(false);
      return;
    }

    // 3G-friendly: one /api/boot round-trip. Fall back to individual endpoints
    // only if the batched call fails (older API or cold server).
    try {
      await loadBootData();
      setLoading(false);
      // null means a newer write/request won the race; local state is already
      // newer than this snapshot, so the legacy per-endpoint fallback must not
      // overwrite it with an even older read.
      return;
    } catch {}

    const failed: string[] = [];
    // A MANAGER_REQUIRED refusal is a different event from a dead connection and
    // gets its own list, so the message can say which one happened.
    const refused: string[] = [];
    const fail = (name: string) => (err?: unknown) => {
      if ((err as { code?: string })?.code === 'MANAGER_REQUIRED') { refused.push(name); return; }
      failed.push(name);
    };
    await Promise.all([
      settingsApi.get().then((s) => {
        setSettings(s);
        if (s.categories && Array.isArray(s.categories) && s.categories.length > 0) setCategories(ensureDrinks(s.categories));
        if (s.expenseCategories && Array.isArray(s.expenseCategories) && s.expenseCategories.length > 0) setExpenseCategories(s.expenseCategories);
      }).catch(fail('settings')),
      productApi.list().then(p => {
        const enriched = enrichProductsWithIcons(p);
        setProducts(enriched);
        saveProducts(enriched);
      }).catch(fail('products')),
      supplierApi.list().then(setSuppliers).catch(fail('suppliers')),
      supplierPriceApi.list().then(setSupplierPrices).catch(fail('supplier prices')),
      staffApi.list().then(list => { setStaffList(list); setStaffLoaded(true); }).catch(() => { setStaffLoaded(true); fail('staff')(); }),
      saleApi.list().then(list => {
        try {
          const tomb = readDeletedSales();
          setSales(list.filter(s => !tomb.has(s.id)));
        } catch { setSales(list); }
      }).catch(fail('sales')),
      expenseApi.list().then(list => {
        try {
          const tomb = readDeletedExpenses();
          setExpenses(list.filter(e => !tomb.has(e.id)));
        } catch { setExpenses(list); }
      }).catch(fail('expenses')),
      creditPaymentApi.list().then(list => setCreditPayments(holdPendingCreditPayments(list, pendingCreditWrites()))).catch(fail('credit')),
      creditEatApi.list().then(list => setCreditEats(holdPendingCreditEats(list, pendingCreditWrites()))).catch(fail('credit eats')),
      customerApi.list().then(setCustomers).catch(fail('customers')),
      productionRegisterApi.list().then(setProductionRegisters).catch(fail('production')),
      wastageLogApi.list().then(setWastageLogs).catch(fail('wastage')),
      momoTransferApi.list().then(list => { setMomoTransfers(list); setMoneyOutBlocked(false); }).catch((err: unknown) => {
        if ((err as { code?: string })?.code === 'MANAGER_REQUIRED') { setMoneyOutBlocked(true); return; }
        fail('momo transfers')();
      }),
    ]);
    setLoading(false);
    if (failed.length >= 6) {
      setApiError(true);
    } else if (refused.length > 0) {
      // A role refusal is not a network problem, and saying "check connection"
      // sent everyone hunting for a signal that was fine.
      triggerToast(`Not available on this account: ${refused.join(', ')} — ask a manager`, 'error');
    } else if (failed.length > 0) {
      triggerToast(`Failed to load: ${failed.join(', ')}. Check connection.`, 'error');
    }
  };

  // Boot: try open-mode auth, migrate an existing client PIN, then load data.
  // Offline-first: old Androids report navigator.onLine=true on dead WiFi, so we
  // NEVER trust it to decide the offline path. If this device has been used
  // before (cached data exists) and isn't a locked till, render instantly from
  // cache and refresh in the background instead of blocking on the network.
  useEffect(() => {
    (async () => {
      let serverHasPin: boolean | null = null;
      let shopName = '';

      // The phone-only "manager PIN" is gone from the code: it could never
      // authorise anything, because the server authorises on the signed-in
      // staff account. Drop the leftover value on sight rather than leaving a
      // secret on someone's device that they still think grants rights.
      try { localStorage.removeItem('boss_pos_manager_pin'); } catch {}

      const fresh = takeFreshSignIn();
      if (fresh) {
        localStorage.setItem('boss_pos_has_pin', 'true');
        await signInAsSeller(fresh, true);
        return;
      }

      const cachedSettings = readCached<StoreSettings>('/api/settings');
      if (cachedSettings?.shopName) setSettings(prev => ({ ...prev, shopName: cachedSettings.shopName }));

      // Fast path: we already know a PIN is set on the server from a previous
      // unlock. Show the lock screen immediately (offline included) instead of
      // burning 1-2 network round-trips that can hang on dead WiFi.
      if (localStorage.getItem('boss_pos_has_pin') === 'true') {
        recordLock('boot:pin-set');
        setAuthState('locked');
        return;
      }

      const cachedProducts = loadProducts();
      const hasCachedData = !!cachedProducts || !!readCached<BootData>('/api/boot');
      const token = getAuthToken();

      // Offline-first: previously-used device that isn't a locked till opens
      // straight from cache. No round-trip ever blocks the screen, so offline
      // boots are instant even when the network lies.
      if (hasCachedData && (token || localStorage.getItem('boss_pos_has_pin') === 'false')) {
        setAuthState('ready');
        fetchAllData().catch(() => {});
        return;
      }

      // First run / unknown PIN state: must ask the server (bounded by
      // fetchTimeout, so this can't hang forever).
      try {
        const status = await authStatus();
        serverHasPin = status.hasPin;
        shopName = status.shopName || '';
      } catch {}

      // Server explicitly has no PIN -> truly open mode. Never show the lock
      // screen (otherwise any PIN "works", which is confusing).
      if (serverHasPin === false) {
        localStorage.setItem('boss_pos_has_pin', 'false');
        try { await authVerify(''); } catch {}
        await fetchAllData();
        setAuthState('ready');
        return;
      }
      if (serverHasPin === true) localStorage.setItem('boss_pos_has_pin', 'true');

      try {
        const data = await authVerify('');
        localStorage.setItem('boss_pos_has_pin', String(data.hasPin));
        setOpenTill(data.openTill === true);
        if (!data.hasPin) {
          const localPin = localStorage.getItem('boss_pos_pin');
          if (localPin && !localPin.startsWith('fb_')) {
            try {
              await authMigratePin(localPin);
              localStorage.removeItem('boss_pos_pin');
              localStorage.setItem('boss_pos_has_pin', 'true');
            } catch {}
          }
        }
        await fetchAllData();
        setAuthState('ready');
      } catch {
        // Offline / flaky network: don't trust navigator.onLine here. A till
        // that has cached data (and isn't PIN-locked) opens from cache; a
        // genuinely locked till still waits for the PIN screen.
        const storedHasPin = localStorage.getItem('boss_pos_has_pin') === 'true';
        const canBootOffline = !storedHasPin && (getAuthToken() || hasCachedData || !!loadProducts());
        if (canBootOffline) {
          await fetchAllData();
          setAuthState('ready');
        } else {
          if (shopName) setSettings(prev => ({ ...prev, shopName }));
          recordLock(serverHasPin === true ? 'boot:pin-set' : 'boot:locked');
          setAuthState('locked');
        }
      }
    })();
  }, []);

  useEffect(() => {
    readyRef.current = authState === 'ready';
  }, [authState]);

  // Live browser-tab/app title follows the shop name from settings. The static
  // index.html title is just the build-time brand; this keeps it accurate for
  // fleet shops and unchanged for IMAC (same value).
  useEffect(() => {
    const name = settings.shopName || 'BOSS POS';
    document.title = name;
    const meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (meta) meta.setAttribute('content', name);
  }, [settings.shopName]);

  // Multi-till visibility: re-boot every 3 minutes so changes made on a
  // second till show up without a manual reload (plus instant refresh on
  // focus/return and SSE push). Skipped while offline and never overlapped.
  // Keeps the "Synced Xm ago" pill honest too. NOTE: this used to fire every
  // 30s with a FULL boot payload — on 3G that choked the till and made every
  // screen sluggish.
  useEffect(() => {
    if (authState !== 'ready') return;
    let busy = false;
    const syncNow = async () => {
      if (!navigator.onLine || busy) return;
      busy = true;
      try {
        // Flush any queued offline writes first so they land before we pull.
        const pending = await outboxCountAsync();
        if (pending > 0) {
          const n = await flushOutbox();
          if (n > 0) triggerToast(`Synced ${n} offline change(s)`, 'success');
        }
        await loadBootData();
        await refreshOutboxState();
      } catch {} finally {
        busy = false;
      }
    };
    const iv = setInterval(syncNow, 3 * 60 * 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncNow();
    };
    const onFocus = () => syncNow();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
    };
  }, [authState, loadBootData, refreshOutboxState]);

  // SSE instant sync — fetch streaming with Authorization header (no ?token= leak)
  useEffect(() => {
    if (authState !== 'ready') return;
    const token = getStaffToken() || getAuthToken();
    if (!token) return;
    let closed = false;
    let controller: AbortController | null = null;
    const connect = async () => {
      if (closed) return;
      try {
        // AbortController is missing on some older Android WebViews, and this
        // line used to sit OUTSIDE the try — so the whole live-sync stream died
        // in an unhandled rejection on those phones. Live sync is a
        // convenience: the 3-minute poll above still refreshes every figure, so
        // a device without it degrades instead of breaking.
        const hasAbort = typeof AbortController !== 'undefined';
        const ctrl = hasAbort ? new AbortController() : null;
        controller = ctrl;
        const res = await fetch('/api/events', {
          headers: { Authorization: `Bearer ${token}` },
          ...(ctrl ? { signal: ctrl.signal } : {}),
        });
        if (!res.ok || !res.body) throw new Error('sse failed');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (!closed) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const part of parts) {
            if (part.includes('data:')) {
              // Debounce burst
              setTimeout(async () => {
                try { await loadBootData(); } catch {}
              }, 300);
            }
          }
        }
      } catch {
        // Fallback stays on 30s poll above; reconnect after 5s
        if (!closed) setTimeout(connect, 5000);
        return;
      }
      if (!closed) setTimeout(connect, 1000);
    };
    // Belt and braces: nothing escaping this effect as an unhandled rejection.
    connect().catch(() => {});
    return () => { closed = true; try { controller?.abort(); } catch {} };
  }, [authState, loadBootData]);

  // Handovers addressed to this staff member. Re-checked whenever the till
  // boots or the SSE stream reports activity, so a handover raised on another
  // phone surfaces here within seconds.
  const refreshPendingHandoffs = useCallback(async () => {
    if (authState !== 'ready' || !isManager) return;
    if (staffConfigured && !activeStaff) return;
    try {
      const res = await handoverApi.pending();
      setPendingHandoffs(res.rows || []);
    } catch {}
  }, [authState, isManager, staffConfigured, activeStaff]);

  useEffect(() => {
    refreshPendingHandoffs();
  }, [refreshPendingHandoffs, momoTransfers.length]);

  // Running totals for the owner/manager money board.
  const refreshHandoverSummary = useCallback(async () => {
    if (authState !== 'ready' || !isManager) return;
    try {
      setHandoffSummary(await handoverApi.summary());
    } catch {}
  }, [authState, isManager]);

  useEffect(() => {
    refreshHandoverSummary();
  }, [refreshHandoverSummary, momoTransfers.length]);

  const confirmHandoff = useCallback(async (id: string) => {
    try {
      await handoverApi.confirm(id);
      triggerToast('Receipt confirmed — recorded against your name', 'success');
      refreshPendingHandoffs();
      refreshHandoverSummary();
    } catch (err) {
      triggerToast(err instanceof Error ? err.message.slice(0, 110) : 'Could not confirm', 'error');
    }
  }, [refreshPendingHandoffs, refreshHandoverSummary, triggerToast]);

  const refreshCloseSummaries = useCallback(async () => {
    if (authState !== 'ready' || !isManager) return;
    try {
      const res = await closeSummaryApi.inbox();
      setCloseSummaries(res.rows || []);
    } catch {}
  }, [authState, isManager]);

  useEffect(() => {
    refreshCloseSummaries();
  }, [refreshCloseSummaries]);

  const unreadSummaries = closeSummaries.filter(s => !seenSummaryIds.includes(s.id));
  useEffect(() => {
    if (summaryAutoOpened.current) return;
    if (authState !== 'ready' || !isManager || unreadSummaries.length === 0) return;
    summaryAutoOpened.current = true;
    setShowSummaryInbox(true);
  }, [authState, isManager, unreadSummaries.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleReadCloseSummary = useCallback(async (id: string) => {
    markSummariesSeen([id]);
    try {
      const updated = await closeSummaryApi.markRead(id);
      setCloseSummaries(prev => prev.map(s => (s.id === id ? updated : s)));
    } catch {}
  }, [markSummariesSeen]);

  const handleShareCloseSummary = useCallback(async (id: string) => {
    const row = closeSummaries.find(s => s.id === id);
    if (!row) return;
    const url = supplierWhatsAppUrl(settings.ownerPhone, row.body);
    if (!url) {
      triggerToast('Add the owner number in Settings first', 'error');
      return;
    }
    window.open(url, '_blank', 'noopener');
    try { await closeSummaryApi.markShared(id); } catch {}
    refreshCloseSummaries();
  }, [closeSummaries, refreshCloseSummaries, triggerToast, settings.ownerPhone]);

  const dismissInstall = () => {
    try { localStorage.setItem('boss_pos_install_dismissed', '1'); } catch {}
    setInstallDismissed(true);
  };

  // Refresh the offline-pending badge + "Synced" pill every 30s.
  useEffect(() => {
    const iv = setInterval(() => { void refreshOutboxState(); }, 30_000);
    const onStorage = () => { void refreshOutboxState(); };
    void refreshOutboxState();
    window.addEventListener('boss-pos-outbox-updated', onStorage);
    return () => {
      clearInterval(iv);
      window.removeEventListener('boss-pos-outbox-updated', onStorage);
    };
  }, [refreshOutboxState]);

  // Timed alerts via the notification bell (NOT on every PIN unlock).
  // Rule: same product may only notify once per 24h; unlocks never re-fire.
  // Negative stock is critical (force), low stock is batched into ONE notice.
  useEffect(() => {
    if (authState !== 'ready' || products.length === 0) return;
    const day = dayKeyOf();
    const neg = products.filter(p => !p.isService && p.stockQty < 0);
    if (neg.length > 0) {
      pushNotice(
        'negative-stock',
        `${neg.length} item${neg.length !== 1 ? 's' : ''} NEGATIVE stock`,
        `${neg.slice(0, 3).map(p => p.name).join(', ')}${neg.length > 3 ? ` +${neg.length - 3} more` : ''} — tap bell, then Inventory → Check gaps.`,
        `neg:${day}`,
        { force: false, action: { label: 'Check gaps', tab: 'inventory' } },
      );
    }
    const low = products.filter(p => !p.isService && p.stockQty <= (p.lowStockThreshold || 5) && p.stockQty >= 0);
    if (low.length > 0) {
      const first = low.slice(0, 3).map(p => `${p.name} (${p.stockQty})`).join(', ');
      pushNotice(
        'low-stock',
        `${low.length} item${low.length !== 1 ? 's' : ''} low on stock`,
        `${first}${low.length > 3 ? ` +${low.length - 3} more` : ''} — restock from Inventory.`,
        `low:${day}`,
        { action: { label: 'Restock', tab: 'inventory' } },
      );
    }
    // No browser Notification() here on purpose: the bell holds history and
    // never spams. The OS-level popup only fires for critical same-day
    // negative stock when permission is already granted.
    if (neg.length > 0 && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState === 'visible') {
      try {
        const n = pushNotice('negative-stock', 'Negative stock — reconcile', `${neg.length} items below zero.`, `neg-os:${day}`);
        if (n) new Notification(`Negative stock (${neg.length})`, { body: 'Open the bell → Inventory → Check gaps', icon: '/pwa-192x192.png' });
      } catch {}
    }
  }, [products, authState]);

  // Supplier drift bell (once/day): quote moved ≥20% vs cost.
  useEffect(() => {
    if (authState !== 'ready' || products.length === 0 || supplierPrices.length === 0) return;
    (async () => {
      try {
        const { supplierDrift } = await import('./utils/cashflow');
        const drifts = supplierDrift(products, supplierPrices, 20).slice(0, 3);
        if (!drifts.length) return;
        const day = dayKeyOf();
        const first = drifts[0];
        pushNotice(
          'info',
          `Supplier price moved: ${first.productName} ${first.driftPct > 0 ? '+' : ''}${first.driftPct}%`,
          drifts.map(d => `${d.productName}: cost ${d.cost} vs quote ${d.quote}`).join(' • ').slice(0, 180),
          `supdrift:${day}`,
        );
      } catch {}
    })();
  }, [products, supplierPrices, authState]);

  // Outbox inspector + sync-review data for Settings
  useEffect(() => {
    if (!isSettingsOpen) return;
    const load = async () => {
      try {
        const list = await listOutboxItemsAsync();
        setOutboxPreview(list.slice(-20).reverse());
        const counts = await outboxCountsAsync();
        setOutboxCountsState(counts);
        setPendingCount(counts.pending);
      } catch {}
      try { setSyncReview(readSyncReview()); } catch {}
    };
    load();
    const h = () => load();
    window.addEventListener('boss-pos-outbox-updated', h);
    window.addEventListener('boss-pos-sync-review', h);
    return () => {
      window.removeEventListener('boss-pos-outbox-updated', h);
      window.removeEventListener('boss-pos-sync-review', h);
    };
  }, [isSettingsOpen, pendingCount]);

  // A replay lost the race against another device (server 409 CONFLICT).
  // The refused write is kept in Settings → Needs review — never silent.
  const onSyncConflict = (e: Event) => {
    const n = (e as CustomEvent).detail || 1;
    try { setSyncReview(readSyncReview()); } catch {}
    triggerToast(`Another device saved first — ${n} offline change(s) kept in Settings → Needs review.`, 'error', {
      label: 'Sync now',
      onClick: () => { handleForceSync(); },
    });
    fetchAllData();
  };
  useEffect(() => {
    window.addEventListener('boss-pos-sync-conflict', onSyncConflict);
    return () => window.removeEventListener('boss-pos-sync-conflict', onSyncConflict);
  }, []);
  const onSyncDropped = (e: Event) => {
    const n = (e as CustomEvent).detail || 1;
    try { setSyncReview(readSyncReview()); } catch {}
    triggerToast(`${n} offline change(s) couldn't be saved (e.g. sold out) — kept in Settings → Needs review.`, 'error');
    fetchAllData();
    void refreshOutboxState();
  };
  useEffect(() => {
    window.addEventListener('boss-pos-sync-dropped', onSyncDropped);
    return () => window.removeEventListener('boss-pos-sync-dropped', onSyncDropped);
  }, []);

  // "Log out all devices" (or an expired token) just got enforced server-side:
  // drop the session and re-lock the till. The event detail names the cause
  // (revoke:/api/sales, revoke-all, …) so the next PIN loop is diagnosable.
  useEffect(() => {
    const onRevoked = (e: Event) => {
      const detail = (e as CustomEvent)?.detail as { path?: string; reason?: string } | undefined;
      const reason = detail?.reason
        || (detail?.path ? `revoke:${detail.path}` : 'revoke');
      recordLock(reason);
      setLockLog(readLockLog());
      setAuthState('locked');
      triggerToast('Logged out on all devices — re-enter your PIN to continue.', 'info');
    };
    window.addEventListener('boss-pos-auth-revoked', onRevoked);
    return () => window.removeEventListener('boss-pos-auth-revoked', onRevoked);
  }, []);

  // A dead staff credential must also kill the staff SESSION. Otherwise the
  // top bar keeps showing "Manager" while the wire carries a till token, and
  // every manager call fails with "switch to manager" on a manager's phone.
  useEffect(() => {
    const onStaffRevoked = (event: Event) => {
      // The server says WHY now, and the reason matters: "that account is no
      // longer on this till" is a different instruction from "your session
      // expired", and a bare "Unauthorized" told her nothing she could act on.
      const reason = (event as CustomEvent<{ reason?: string }>)?.detail?.reason;
      const name = activeStaff?.name || staffName || '';
      setActiveStaffId(null);
      setStaffToken(null);
      setStaffVerifyError(null);
      try {
        localStorage.removeItem('boss_pos_staff_id');
        localStorage.removeItem('boss_pos_staff_today');
      } catch {}
      setSellerToday(null);
      setShowStaffSwitcher(false);
      setSellAsTillSession(false);
      // The credential is gone, so the till has to be opened again — otherwise
      // the app sits "ready" with nothing that works and every call refuses.
      setAuthState('locked');
      triggerToast(
        reason || (name ? `Session expired for ${name} — enter the staff PIN again` : 'Staff session expired — enter the staff PIN again'),
        'error',
        {
          label: 'Sign in',
          onClick: () => { setStaffVerifyError(null); setShowStaffSwitcher(true); },
        },
      );
    };
    window.addEventListener('boss-pos-staff-revoked', onStaffRevoked);
    return () => window.removeEventListener('boss-pos-staff-revoked', onStaffRevoked);
  }, [activeStaff?.name, staffName]);

  useEffect(() => {
    const onManagerRequired = (event: Event) => {
      const usedStaffToken = (event as CustomEvent<{ usedStaffToken?: boolean }>)?.detail?.usedStaffToken;
      const managerProfile = activeStaff?.role === 'manager';
      triggerToast(
        managerProfile && !usedStaffToken
          ? 'Manager profile, manager credential missing — enter the manager staff PIN again.'
          : 'Manager approval required — switch to a manager account.',
        'error',
        {
          label: managerProfile && !usedStaffToken ? 'Sign in' : 'Switch seller',
          onClick: () => { setStaffVerifyError(null); setShowStaffSwitcher(true); },
        }
      );
    };
    window.addEventListener('boss-pos-manager-required', onManagerRequired);
    return () => window.removeEventListener('boss-pos-manager-required', onManagerRequired);
  }, [activeStaff?.role]);

  useEffect(() => {
    if (products.length > 0) saveProducts(products);
  }, [products]);

  // Reconnect report: after offline stretches the till says what landed,
  // what refreshed, and what needs a human — never silent healing. Built on
  // the shared report builder so numbers stay honest in one place.
  const reportReconnect = (r: OutboxFlushReport) => {
    let refused = 0;
    try {
      const review = readSyncReview();
      refused = review.length;
      setSyncReview(review);
    } catch {}
    const built = buildReconnectReport({
      salesSent: r.salesSent,
      otherSent: Math.max(0, r.sent - r.salesSent),
      needsReview: refused,
      remaining: r.remaining,
      refreshed: r.sent > 0,
    });
    if (built.salesSent === 0 && built.otherSent === 0 && built.needsReview === 0) return;
    const parts: string[] = [];
    if (built.salesSent > 0) parts.push(`${built.salesSent} waiting sale${built.salesSent !== 1 ? 's' : ''} sent`);
    if (built.otherSent > 0) parts.push(`${built.otherSent} other change${built.otherSent !== 1 ? 's' : ''} sent`);
    if (built.refreshed) parts.push('figures refreshed');
    if (built.orderNumbersRefreshed) parts.push('order numbers settled');
    if (built.needsReview > 0) parts.push(`${built.needsReview} need review (Settings → Data)`);
    triggerToast(`Back online — ${parts.join(' • ')}`, built.needsReview > 0 ? 'error' : 'success');
  };

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      try {
        const hadToken = !!getAuthToken();
        const r = await flushOutboxDetailed();
        const stillHasToken = !!getAuthToken();
        if (r.flushed > 0) {
          reportReconnect(r);
          fetchAllData();
        } else if ((await outboxCountAsync()) > 0 && hadToken && stillHasToken) {
        }
        await refreshOutboxState();
      } catch {
        // Swallow — transient, will retry on next interval
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshOutboxState]);

  // Flush pending offline writes on every unlock/boot too. The browser
  // `online` event is unreliable on old Android, so queued writes may
  // otherwise sit in the outbox until the next online event fires.
  useEffect(() => {
    if (authState !== 'ready') return;
    (async () => {
      try {
        const r = await flushOutboxDetailed();
        // Auth failures lock via boss-pos-auth-revoked; network failures are silent;
        // permanent drops are reported via boss-pos-sync-dropped.
        if (r.flushed > 0) {
          reportReconnect(r);
          fetchAllData();
        }
        await refreshOutboxState();
      } catch {}
    })();
  }, [authState, refreshOutboxState]);

  // Persist settings (skip the very first render so we never clobber server
  // values with defaults before the real settings finish loading). Debounced so
  // typing in the shop-name field doesn't fire a PUT (DB write + cache clear)
  // on every keystroke. Also diff so boot-pull doesn't echo back the same
  // payload and create a constant PUT loop (the source of "constantly failed
  // to save settings").
  useEffect(() => {
    if (!readyRef.current) return;
    // A cashier pushes NOTHING of their own — except the float each department
    // carries into tomorrow, which is counted at the till. That one key used to
    // be dropped here as well as refused by the server: the figure showed on
    // screen, fed the unaccounted-money maths, and never left the phone.
    const tillOnly = staffConfigured && activeRole !== 'manager';
    const serialized = tillOnly
      ? JSON.stringify({ eodCapital: (settings as { eodCapital?: unknown }).eodCapital ?? {} })
      : serializeSettings(settings);
    if (serialized === lastSentSettingsRef.current) return;
    // Nothing counted yet: sending an empty float is refused, and the seller was
    // told "Failed to save settings" the moment the first login was created.
    if (tillOnly && !Object.keys((settings as { eodCapital?: Record<string, unknown> }).eodCapital ?? {}).length) return;
    // Don't echo the just-booted value back immediately — wait for a user edit
    if (lastSentSettingsRef.current === '' ) {
      lastSentSettingsRef.current = serialized;
      return;
    }
    const t = setTimeout(() => {
      lastSentSettingsRef.current = serialized;
      settingsApi.update(JSON.parse(serialized) as unknown as StoreSettings).catch((err) => {
        const msg = err instanceof ApiError ? err.message : String(err?.message || err);
        // 401 means token expired — prompt re-login, don't spam toast
        if (err instanceof ApiError && err.status === 401) {
          triggerToast('Session expired — re-enter PIN to save settings', 'error');
        } else {
          triggerToast(`Failed to save settings: ${msg.slice(0, 80)}`, 'error');
        }
      });
    }, 600);
    return () => clearTimeout(t);
  }, [settings, staffConfigured, activeRole]);

  useEffect(() => {
    localStorage.setItem('boss_pos_categories', JSON.stringify(categories));
    if (readyRef.current) setSettings(prev => ({ ...prev, categories }));
  }, [categories]);

  // Backstop for lists already in state before ensureDrinks existed: the
  // categories effect above then persists the healed list to the server.
  useEffect(() => {
    setCategories(prev => ensureDrinks(prev));
  }, []);

  useEffect(() => {
    localStorage.setItem('boss_pos_expense_categories', JSON.stringify(expenseCategories));
    if (readyRef.current) setSettings(prev => ({ ...prev, expenseCategories }));
  }, [expenseCategories]);

  // Guided tour: the guide owns its own chapter/step state and watches live
  // signals (cart, sales, tab). Replay always restarts at chapter one —
  // the session key remounts it fresh, independent of sales history.
  // Only when the owner asks for it in Settings.
  const [tourVisible, setTourVisible] = useState(false);
  const [tourSession, setTourSession] = useState(0);
  const [welcoming, setWelcoming] = useState(needsWelcome);
  // The lock screen comes up before the shop's settings are read, so this
  // phone keeps its own note of the language.
  useEffect(() => {
    if (readyRef.current && settings.language) saveLuganda(settings.language === 'luganda');
  }, [settings.language]);
  const replayTour = () => {
    setTourVisible(true);
    setTourSession(s => s + 1);
    setIsSettingsOpen(false);
    setActiveTab('sales');
  };
  // Cashier attribution: the asking only happens ONCE per device. The name is
  // saved in localStorage, so each phone remembers its seller between logins.
  useEffect(() => {
    localStorage.setItem('boss_pos_staff', staffName || '');
  }, [staffName]);

  const staffPromptedRef = useRef(false);
  useEffect(() => {
    if (authState !== 'ready' || staffName || staffPromptedRef.current) return;
    // The admin and marketer pages sell nothing.
    if (window.location.hash === '#admin' || window.location.hash.startsWith('#marketer-')) return;
    // Staff logins replace the free-text prompt with the PIN-checked switcher.
    if (staffConfigured) return;
    staffPromptedRef.current = true;
    if (localStorage.getItem('boss_pos_staff_prompted') === '1') return;
    setTimeout(() => {
      promptDialog({ title: 'Who is selling?', message: 'Cashier name — asked once for this phone', placeholder: 'e.g. Amina' }).then(name => {
        if (name) setStaffName(name);
        try { localStorage.setItem('boss_pos_staff_prompted', '1'); } catch {}
      });
    }, 700);
  }, [authState, staffName, staffConfigured]);

  // With staff logins, the active seller owns the attribution name.
  useEffect(() => {
    if (activeStaff) setStaffName(activeStaff.name);
  }, [activeStaff?.id]);

  // Cashiers are fenced to their manager-chosen doors, even on deep-link.
  useEffect(() => {
    if (authState === 'ready' && !canAccessTab(activeTab, activeRole, staffConfigured, cashierDoors)) {
      setActiveTab('sales');
      triggerToast('Managers only — ask a manager to switch in', 'error');
    }
  }, [authState, activeTab, activeRole, staffConfigured, cashierDoors]);

  useEffect(() => {
    if (!cartHydrated.current) return;
    const timer = setTimeout(() => {
      const write = cart.length > 0
        ? saveActiveCheckoutDraft({ cart }, draftScope)
        : clearActiveCheckoutDraft(draftScope);
      void write.catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, [cart, draftScope]);

  // The draft scope includes the signed-in person, so a scope change reloaded
  // the cart from the OTHER scope -- and a manager tapping their PIN to approve
  // a discount emptied the customer's basket mid-sale. A cart that has items in
  // it is never replaced; the new scope only takes effect from here on.
  const cartHasItems = useRef(false);
  cartHasItems.current = cart.length > 0;

  useEffect(() => {
    let cancelled = false;
    const hadItems = cartHasItems.current;
    cartHydrated.current = false;
    setCartDraftReady(false);
    if (!hadItems) {
      const synchronous = readCheckoutDraftSync(draftScope);
      if (synchronous) setCart(synchronous.cart);
    }
    const revision = cartRevision.current;
    void loadActiveCheckoutDraft(draftScope).then((record) => {
      if (cancelled) return;
      if (cartRevision.current === revision) {
        const restored = record?.cart || [];
        if (hadItems) {
          cartHydrated.current = true;
          setCartDraftReady(true);
          return;
        }
        const { cart: validated, changed } = reconcileCartPrices(restored, products);
        setCart(validated);
        if (changed) triggerToast('Cart prices updated to match current product pricing', 'info');
      }
      cartHydrated.current = true;
      setCartDraftReady(true);
    }).catch(() => {
      if (cancelled) return;
      if (cartRevision.current === revision && !hadItems) setCart([]);
      cartHydrated.current = true;
      setCartDraftReady(true);
    });
    return () => { cancelled = true; };
  }, [draftScopeKey]);

  useEffect(() => {
    if (!cartDraftReady) return;
    setCart(current => {
      const { cart: validated, changed } = reconcileCartPrices(current, products);
      if (changed) triggerToast('Cart prices updated to match current product pricing', 'info');
      return validated;
    });
  }, [cartDraftReady, products]);

  // Idle re-lock
  useEffect(() => {
    if (authState !== 'ready') return;
    let last = Date.now();
    const bump = () => { last = Date.now(); };
    const events = ['pointerdown', 'keydown', 'touchstart', 'mousemove', 'scroll'];
    events.forEach(e => window.addEventListener(e, bump, { passive: true }));
    const iv = setInterval(() => {
      const limitMins = lockMinutesOf(settingsRef.current);
      const limitMs = limitMins * 60 * 1000;
      if (limitMins > 0 && Date.now() - last > limitMs) {
        // Keep the auth token: clearing it would make the outbox replay without
        // auth after an offline re-unlock, and the server would drop those
        // queued sales (data loss). The lock screen is still enforced via
        // authState; the token only expires on the server after 7 days.
        recordLock('idle');
        setLockLog(readLockLog());
        setAuthState('locked');
        triggerToast('Locked after inactivity', 'info');
      }
    }, 30000);
    return () => {
      events.forEach(e => window.removeEventListener(e, bump));
      clearInterval(iv);
    };
  }, [authState]);

  // ONE PIN PER PERSON. A staff PIN is asked first: it opens the device AND
  // says who is selling, so nobody types two PINs in a shift. The shop's
  // till PIN stays as the rescue door (new phone, staff sign-in broken, or a
  // shop with no staff accounts) — it opens the device but grants nothing.
  // The rescue PIN opens the device but says nothing about WHO opened it. The
  // staff CREDENTIAL goes too, not just the name: the wire must not keep
  // carrying a manager token while the chip says TILL. The till token minted by
  // the rescue unlock is what remains, and the app then asks who is selling.
  // The till PIN opens the device; it never says who opened it. So the NAME
  // stays (she signed in with her own PIN this morning, and every sale after
  // that is hers), but the CREDENTIAL goes — not just for managers, for
  // everyone. What leaves with the token is authority: money out, voids,
  // refunds, price changes, reports and settings all refuse a till token, and
  // the existing manager-PIN challenge is what hands them back. A stolen phone
  // plus a known till PIN can ring sales under her name — visible in Reports,
  // reversible by a manager — but it cannot touch money, and that is the line.
  const unlockAsTillOnly = () => {
    const todaysSeller = sellerTodayOf();
    if (todaysSeller?.id) {
      setActiveStaffId(todaysSeller.id);
      setStaffName(todaysSeller.name);
      try { localStorage.setItem('boss_pos_staff_id', todaysSeller.id); } catch {}
    } else {
      setActiveStaffId(null);
      try { localStorage.removeItem('boss_pos_staff_id'); } catch {}
      setStaffName('');
    }
    setStaffToken(null);
  };

  // The one place a person becomes signed in: their PIN opened the device, it
  // says who they are, and the drawer is counted if the shift changed hands.
  // Both the lock screen and the seller switcher come through here, so a
  // handover can never behave differently depending on which door was used.
  // "Ask once a day." Whoever sold earlier today is offered back in one tap on
  // the sign-in screen. Remembering the name never skips the PIN — see
  // utils/staffMemory for why that would be a lie in the ledger.
  const signInAsSeller = async (s: { id: string, name: string; role: 'manager' | 'cashier'; token?: string }, quiet = false) => {
    // A real sign-in ends any till-only session, so the question is asked again
    // at the next lock rather than silently carrying on with no name.
    setSellAsTillSession(false);
    rememberSellerToday({ id: s.id, name: s.name, role: s.role });
    setSellerToday({ id: s.id, name: s.name, role: s.role, day: dayKeyOf() });
    if (s.token) setStaffToken(s.token);
    markUnlocked();
    const prevName = activeStaff?.name || staffName || '';
    setActiveStaffId(s.id);
    try { localStorage.setItem('boss_pos_staff_id', s.id); } catch {}
    setStaffName(s.name);
    setShowStaffSwitcher(false);
    setAuthState('ready');
    fetchAllData().catch(() => {});
    if (prevName && prevName !== s.name) {
      const raw = await promptDialog({ title: 'Shift handover', message: `Handover ${prevName} → ${s.name}.\nCount the drawer now (UGX)? Empty = skip.`, defaultValue: '', inputMode: 'numeric', placeholder: '0 = skip', confirmLabel: 'Count' });
      if (raw !== null && raw !== '') {
        const amt = Math.max(0, Math.round(parseFloat(raw) || 0));
        try {
          const log = JSON.parse(localStorage.getItem('boss_pos_handovers') || '[]');
          const next = [{ at: new Date().toISOString(), from: prevName, to: s.name, amount: amt }, ...(Array.isArray(log) ? log : [])].slice(0, 30);
          localStorage.setItem('boss_pos_handovers', JSON.stringify(next));
        } catch {}
        triggerToast(`Handover counted: ${formatCurrency(amt)} (${prevName} → ${s.name})`, 'success');
        return;
      }
    }
    if (!quiet) triggerToast(`${s.name} is selling (${s.role})`, 'success');
  };

  const handleUnlock = async (pin: string) => {
    const cachedSettings = readCached<StoreSettings>('/api/settings');
    if (cachedSettings?.shopName) setSettings(prev => ({ ...prev, shopName: cachedSettings.shopName }));
      // Person first. Short timeout so a dead network never traps anyone on the
    // lock screen — it falls straight through to the rescue PIN below.
    let staffPinError = '';
    try {
      const who = await staffApi.unlock(pin, 8000);
      if (who.ambiguous && who.staff?.length) {
        setUnlockCandidates(who.staff);
        setUnlockPin(pin);
        return;
      }
      if (who.id && who.token) {
        await signInAsSeller({ id: who.id, name: String(who.name || ''), role: who.role === 'manager' ? 'manager' : 'cashier', token: who.token });
        return;
      }
    } catch (err) {
      const msg = String((err as Error)?.message || '');
      // A network failure must not look like a wrong PIN: fall through to the
      // rescue path, which has its own offline fast path.
      if (/Network timeout|fetch failed|Failed to fetch|Load failed/i.test(msg)) {
        // fall through
      } else {
        staffPinError = msg || 'Wrong PIN';
      }
    }
    // Fast path FIRST: local hash verifies in ms, even on dead-WiFi phones
    // where navigator.onLine lies "true" and the server round-trip hangs for
    // 30s ("auth failed / takes long to unlock"). Unlock instantly, then mint
    // a fresh token in the background so sales never 401.
    const local = localStorage.getItem('boss_pos_pin');
    if (local && !local.startsWith('fb_')) {
      try {
        if (await verifyPinAgainstHash(pin, local)) {
          // The phone knows the PIN already, so open the till without waiting.
          // But it has NOT proved anything to the server yet, and this path used
          // to fire a whole screen of data at a token it had not checked — a
          // burst of "Unauthorized" with the error swallowed by a bare catch.
          // Mint the token first, and if that cannot be done, stay locked and
          // say why rather than sitting open with nothing working.
          unlockAsTillOnly();
          markUnlocked();
          let minted = false;
          try {
            await authVerify(pin, 8000);
            minted = true;
          } catch {
            // A dead connection still deserves an open till, but only if there is
            // a token left from before. Without one there is nothing to save a
            // sale with, so do not pretend the till works.
            minted = !!localStorage.getItem('boss_pos_token');
          }
          if (!minted) {
            unlockAsTillOnly();
            setAuthState('locked');
            throw new Error('No connection to sign you in — try again when online, or use the till PIN on its own.');
          }
          setAuthState('ready');
          fetchAllData().catch(() => {});
          return;
        }
      } catch (err) {
        if (err instanceof Error && /No connection to sign you in/.test(err.message)) throw err;
      }
      // Local hash exists but did NOT match: it may be stale after a PIN
      // change on another till. Fall through to the server check below —
      // but only throw "wrong PIN" after the server also rejects.
    }
    // Server check with a SHORT timeout for unlock (8s, not 30s). Cold DBs
    // still wake on retry; the till never hangs on the lock screen.
    try {
      const data = await authVerify(pin, 8000);
      localStorage.setItem('boss_pos_has_pin', String(data.hasPin));
      unlockAsTillOnly();
      markUnlocked();
      setAuthState('ready');
      fetchAllData().catch(() => {});
      return;
    } catch (err) {
      const msg = String((err as Error)?.message || '');
      const isNetwork = /Network timeout|fetch failed|Failed to fetch|Load failed/i.test(msg);
      if (isNetwork) {
        // Server unreachable and no usable local hash: stay locked but say
        // exactly that (not "wrong PIN").
        throw new Error('No connection — try again when online, or use this till\'s last PIN on its own device.');
      }
      throw new Error(staffPinError || msg || 'Wrong PIN');
    }
  };

  // Two accounts share this PIN — the gate asked who, this applies the answer.
  const handleUnlockPickPerson = async (id: string) => {
    const pin = unlockPin;
    if (!pin) return;
    try {
      const s = await staffApi.verify(id, pin);
      setUnlockCandidates(null);
      setUnlockPin('');
      await signInAsSeller({ id: s.id, name: String(s.name || ''), role: s.role === 'manager' ? 'manager' : 'cashier', token: s.token });
    } catch (err) {
      setUnlockCandidates(null);
      setUnlockPin('');
      throw err;
    }
  };

  const handleSetPin = async (pin: string) => {
    const res = await authSetPin(pin);
    if (pin) localStorage.setItem('boss_pos_pin', res.hash);
    else localStorage.removeItem('boss_pos_pin');
    localStorage.setItem('boss_pos_has_pin', String(res.hasPin));
    triggerToast(pin ? 'PIN set successfully' : 'PIN removed', 'success');
  };

  // Briefing-tile sync: same force-sync as Settings, minus the inspector detail.
  const handleForceSync = async () => {
    try {
      const n = await flushOutbox();
      const left = await outboxCountAsync();
      await refreshOutboxState();
      setPendingCount(left);
      if (n > 0) {
        triggerToast(`Force-synced ${n} change(s)`, 'success');
        fetchAllData().catch(() => {});
      } else if (left > 0) triggerToast('Still queued — re-enter PIN if needed', 'error');
      else triggerToast('Nothing pending', 'info');
    } catch {
      triggerToast('Sync failed', 'error');
    }
  };

  const handleExportData = async () => {
    try {
      const data = await exportApi.download();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const slug = (settings.shopName || 'pos').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const stamp = String(data.exportedAt || new Date().toISOString()).slice(0, 10);
      const ok = downloadBlob(blob, `${slug}-backup-${stamp}-v${data.formatVersion || 1}.json`);
      const records = backupRowTotal(data);
      triggerToast(
        ok ? `Backup downloaded — ${records} records (PINs and provider tokens excluded)` : 'Download failed on this device',
        ok ? 'success' : 'error',
      );
    } catch (err) {
      triggerToast((err as { message?: string })?.message || 'Failed to export data', 'error');
    }
  };

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const handleRevokeAll = async () => {
    if (!(await confirmDialog({ title: 'Log out everywhere', message: 'Log out on ALL devices (including this one)? You will need the PIN to log back in.', confirmLabel: 'Log out', danger: true }))) return;
    try {
      await revokeAllSessions();
      emitAuthRevoked({ reason: 'revoke-all' });
    } catch {
      triggerToast('Failed to log out other devices', 'error');
    }
  };

  const handleRunBackupNow = async () => {
    try {
      const res = await backupsApi.run();
      if (res?.success && res.backup?.createdAt) {
        setLastBackupAt(res.backup.createdAt);
        triggerToast(`Backup ${res.backup.id} saved · ${formatDateTime(res.backup.createdAt)} (${res.records ?? 0} records)`, 'success');
      } else {
        triggerToast(res?.error || 'Backup could not run right now — nothing was saved', 'error');
      }
    } catch (err) {
      triggerToast((err as { message?: string })?.message || 'Backup failed', 'error');
    }
  };

  // When the settings sheet opens, show the last automatic server-backup time
  // and the recent activity log.
  useEffect(() => {
    if (!isSettingsOpen) return;
    try { setLockLog(readLockLog()); } catch {}
    backupsApi.latest().then((b) => setLastBackupAt(b.createdAt)).catch(() => {});
    if (isManager) auditApi.list(30).then((entries) => setAuditEntries(entries)).catch(() => {});
    sheetsApi.status().then(setSheetStatus).catch(() => setSheetStatus(null));
    efrisApi.config().then((c) => { setEfrisForm(c.config); setEfrisHasToken(c.hasToken); setEfrisToken(''); }).catch(() => {});
  }, [isSettingsOpen, isManager]);

  const refreshSupport = useCallback(async () => {
    try { setClientErrors(readClientErrorLog()); } catch { setClientErrors([]); }
    const probe = await supportApi.ready();
    setSupportReport(probe.report);
  }, []);

  useEffect(() => {
    if (!isSettingsOpen) return;
    void refreshSupport();
  }, [isSettingsOpen, refreshSupport]);

  const handleTestSheets = async () => {
    if (!settings.sheetsUrl || !/^https:\/\//.test(settings.sheetsUrl)) {
      triggerToast('Paste your web-app URL first', 'error');
      return;
    }
    try {
      await sheetsApi.test();
      sheetsApi.status().then(setSheetStatus).catch(() => {});
      triggerToast('Connected! Test row sent to your sheet', 'success');
    } catch (err) {
      const message = (err as { message?: string })?.message || 'Connection failed';
      triggerToast(message.replace(/^Error:\s*/i, ''), 'error');
    }
  };

  // Update check in two layers. First ask the SERVER what build it runs and
  // compare with this bundle: if the server is newer, the phone is stale and
  // no service-worker poke can fix a deploy that never happened — drop the
  // stale worker and hard-reload into the new build. Only if both agree do we
  // fall back to the classic reg.update() path (mid-deploy edge cases).
  const handleCheckUpdate = async () => {
    setUpdatingApp(true);
    const localBuild = typeof __BUILD_COMMIT__ === 'string' && __BUILD_COMMIT__ ? __BUILD_COMMIT__ : 'dev';
    const localShort = localBuild === 'dev' ? 'dev' : localBuild.slice(0, 7);
    // Dead WiFi hangs a plain fetch for minutes (navigator.onLine lies) — the
    // "checking… nonstop" freeze. Bound everything so the button always lands.
    const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
      Promise.race([p, new Promise<T>((_, rej) => window.setTimeout(() => rej(new Error('timeout')), ms))]);
    try {
      let serverShort: string | null = null;
      try {
        const ctrl = new AbortController();
        const t = window.setTimeout(() => ctrl.abort(), 12000);
        const r = await fetch('/api/version', { cache: 'no-store', signal: ctrl.signal });
        window.clearTimeout(t);
        if (r.ok) serverShort = ((await r.json()).short as string) || null;
      } catch {}
      if (serverShort && localShort !== 'dev' && serverShort !== 'dev' && serverShort !== localShort) {
        triggerToast(`New version on server (${serverShort}) — restarting into it…`, 'success');
        try {
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(x => x.unregister()));
          }
        } catch {}
        try { localStorage.removeItem('boss_api_cache_/api/boot'); } catch {}
        setTimeout(() => window.location.reload(), 1200);
        return;
      }
      if (!('serviceWorker' in navigator)) {
        triggerToast(
          serverShort ? `Server ${serverShort} • you ${localShort} — open the website to update`
            : 'Update not supported here — open the website in your browser',
          'info',
        );
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        triggerToast('Not installed as an app — just open the website', 'info');
        return;
      }
      await withTimeout(reg.update(), 15000);
      const pending = reg.installing || reg.waiting;
      if (pending) {
        triggerToast('Update found — restarting the app…', 'success');
        setTimeout(() => window.location.reload(), 1500);
      } else {
        triggerToast(
          serverShort ? `Already newest (you ${localShort} • server ${serverShort})`
            : `Already the newest build (${localShort})`,
          'success',
        );
      }
    } catch {
      triggerToast('Update check failed — are you online?', 'error');
    } finally {
      setUpdatingApp(false);
    }
  };

  const checkUpdateAvailable = async () => {
    const localBuild = typeof __BUILD_COMMIT__ === 'string' && __BUILD_COMMIT__ ? __BUILD_COMMIT__ : 'dev';
    const localShort = localBuild === 'dev' ? 'dev' : localBuild.slice(0, 7);
    try {
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch('/api/version', { cache: 'no-store', signal: ctrl.signal });
      window.clearTimeout(t);
      if (!r.ok) return;
      const data = await r.json().catch(() => ({}));
      const serverShort = (data?.short as string) || null;
      if (serverShort && localShort !== 'dev' && serverShort !== 'dev' && serverShort !== localShort) {
        setUpdateServerShort(serverShort);
        setUpdateAvailable(true);
      } else {
        setUpdateAvailable(false);
        setUpdateServerShort(null);
      }
    } catch {}
  };

  // Periodically probe for a newer build so the "Update available" banner can
  // appear without the user having to open Settings and tap the button.
  useEffect(() => {
    if (authState !== 'ready') return;
    checkUpdateAvailable();
    const iv = setInterval(checkUpdateAvailable, 5 * 60 * 1000);
    const onVis = () => { if (document.visibilityState === 'visible') checkUpdateAvailable(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [authState]);

  const handleRestoreData = async (file: File | undefined) => {
    if (!file) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      triggerToast('That file is not readable JSON — pick the .json backup file', 'error');
      return;
    }
    let pre: RestorePreflight;
    try {
      pre = await restoreApi.preflight(parsed);
    } catch (err) {
      triggerToast((err as { message?: string })?.message || 'Could not check that backup file', 'error');
      return;
    }
    if (!pre?.success) {
      triggerToast('That backup cannot be restored here — nothing was written', 'error');
      return;
    }
    const from = String(pre.exportedAt ? formatDateTime(pre.exportedAt) : 'an older untimed snapshot');
    const where = pre.shop.matches ? 'this shop' : `another shop (${pre.shop.local.name})`;
    const collisions = pre.collisions.filter(c => c.overwrite > 0);
    const summary = collisions.length
      ? `${collisions.slice(0, 3).map(c => `${c.overwrite} ${c.table}`).join(', ')}${collisions.length > 3 ? '…' : ''}`
      : 'none — everything is new';
    if (!(await confirmDialog({
      title: 'Restore backup',
      message: `${pre.totals.incoming} record(s) from "${pre.shop.incoming?.name || 'unknown shop'}" (taken ${from}) will be merged into ${where}. ${pre.totals.overwrite} existing record(s) will be overwritten: ${summary}. Nothing is deleted, and PINs, tokens, order counters and backup flags stay as they are.${pre.assets.missing ? ` ${pre.assets.missing} product photo(s) are not on this server and will stay missing.` : ''} Continue?`,
      confirmLabel: 'Merge now',
      danger: true,
    }))) return;
    try {
      const res = await restoreApi.restore(parsed);
      const total = Object.values(res.restored || {}).reduce((a, b) => a + (b || 0), 0);
      if (res.partial || (res.errors && res.errors.length)) {
        triggerToast(`Restore partly failed (${res.errors?.map(e => e.table).join(', ')}) — ${total} record(s) landed`, 'error');
      } else {
        triggerToast(`Merged ${total} record(s) (${res.totals.overwrite} overwritten, ${res.totals.insert} new). Reloading data…`, 'success');
      }
      clearProductsCache();
      await fetchAllData();
    } catch (err) {
      triggerToast(`Restore failed: ${(err as { message?: string })?.message || 'server refused the file'}`, 'error');
    }
  };

  // Every price, total and balance on every screen goes through here, and the
  // legacy bundle's floor is Chrome 49 — so this must not be able to throw.
  const formatCurrency = (ugxVal: number) => formatUgx(ugxVal);

  const handleAddProduct = async (newProd: Product): Promise<boolean> => {
    markDataChanged();
    const stamped = { ...newProd, updatedAt: new Date().toISOString() };
    const prodWithIcon = enrichProductsWithIcons([stamped])[0];
    setProducts(prev => [prodWithIcon, ...prev]);
    try {
      const saved = await productApi.create(stamped);
      markDataChanged();
      if (saved?.updatedAt) {
        setProducts(prev => prev.map(p => p.id === saved.id ? { ...p, updatedAt: saved.updatedAt } : p));
      }
      return true;
    } catch (err) {
      markDataChanged();
      setProducts(prev => prev.filter(p => p.id !== prodWithIcon.id));
      const e = err as { code?: string; message?: string };
      const why = e?.code === 'MANAGER_REQUIRED'
        ? 'only a manager can add stock items'
        : e?.code === 'IDENTITY_AMBIGUOUS'
          ? 'that barcode or IMEI belongs to another item'
          : (e?.message ? String(e.message).slice(0, 70) : 'not added');
      triggerToast(`Not saved \u2014 ${why}`, 'error', {
        label: 'Try again',
        onClick: () => { void handleAddProduct(prodWithIcon); },
      });
      return false;
    }
  };

  // Custom items added at the till are saved into their chosen category so the
  // shop's library fills up and staff never re-type the same item every day.
  // Matching name+category is reused (no duplicates); services keep no stock.
  // Resolves with the CANONICAL product: the caller's cart line must carry an
  // id the server knows, or the sale is refused as an unknown product.
  const handleSaveCustomProduct = async (custom: Product): Promise<Product> => {
    markDataChanged();
    const existing = products.find(p => p.name.trim().toLowerCase() === custom.name.trim().toLowerCase() && p.category === custom.category);
    if (existing) {
      triggerToast(`${existing.name} is already in ${custom.category || 'the library'} — selling the saved one`, 'info');
      return existing;
    }
    const stamped = {
      ...custom,
      id: custom.id || `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      isService: true,
      updatedAt: new Date().toISOString(),
    };
    const prodWithIcon = enrichProductsWithIcons([stamped])[0];
    setProducts(prev => [prodWithIcon, ...prev]);
    try {
      const saved = await productApi.create(stamped);
      markDataChanged();
      if (saved?.updatedAt) {
        setProducts(prev => prev.map(p => p.id === saved.id ? { ...p, updatedAt: saved.updatedAt } : p));
      }
      return { ...prodWithIcon, ...(saved || {}) };
    } catch {
      markDataChanged();
      setProducts(prev => prev.filter(p => p.id !== prodWithIcon.id));
      triggerToast('Could not save item to the library right now', 'info');
      throw new Error('CUSTOM_PRODUCT_SAVE_FAILED');
    }
  };

  const handleUpdateProduct = async (updatedProd: Product): Promise<boolean> => {
    const prev = products.find(p => p.id === updatedProd.id);
    if (prev && prev.price !== updatedProd.price) logPriceChange(prev.id, prev.name, prev.price, updatedProd.price);
    markDataChanged();
    // Keep the version token from the row the form opened. Stamping a fresh
    // client time here defeated the server conflict check and let a stale
    // restock overwrite a newer sale's stock deduction.
    const stamped = { ...updatedProd, updatedAt: updatedProd.updatedAt || prev?.updatedAt || new Date().toISOString() };
    setProducts(list => list.map(p => p.id === stamped.id ? stamped : p));
    try {
      const saved = await productApi.update(stamped);
      markDataChanged();
      setProducts(list => list.map(p => p.id === saved.id ? { ...p, ...saved } : p));
    } catch (err) {
      markDataChanged();
      if (err instanceof ApiError && err.code === 'CONFLICT') {
        // Another device saved a newer version. Pull the server copy so the
        // winner's row wins cleanly instead of silently keeping stale data.
        const stockChanged = !!prev && prev.stockQty !== stamped.stockQty;
        triggerToast(stockChanged
          ? 'Stock changed on another device — your stock adjustment was not saved. Close and reopen this item to review the latest quantity.'
          : 'This product was updated on another device — loading the latest version. Your edit was not saved.', 'error');
        // Keep it on the shelf. It used to be DELETED from this till's
        // catalogue and only came back if the refetch succeeded -- so on a weak
        // connection the item became unsellable on this phone, for a product
        // that plainly still exists.
        try {
          await fetchAllData();
        } catch {
          triggerToast('Could not load the newer version \u2014 this item is still sellable but may be out of date.', 'info');
        }
        return false;
      }
      if (prev) setProducts(list => list.map(p => p.id === stamped.id ? prev : p));
      const e = err as { code?: string; message?: string };
      const why = e?.code === 'MANAGER_REQUIRED'
        ? 'only a manager can change prices and stock'
        : (e?.message ? String(e.message).slice(0, 70) : 'changes reverted');
      triggerToast(`Not saved \u2014 ${why}`, 'error', {
        label: 'Try again',
        // Re-read the product and change only the fields she was editing.
        // Retrying the old snapshot wrote a stale stockQty back over a newer
        // one -- a silent rollback of a sale made in between.
        onClick: () => {
          const current = products.find(p => p.id === stamped.id);
          if (!current) { void handleUpdateProduct(stamped); return; }
          void handleUpdateProduct({
            ...current,
            cost: stamped.cost,
            price: stamped.price,
            lowStockThreshold: stamped.lowStockThreshold,
            updatedAt: stamped.updatedAt,
          });
        },
      });
      return false;
    }
    return true;
  };

  const handleDeleteProduct = async (productId: string) => {
    markDataChanged();
    const prev = products.find(p => p.id === productId);
    setProducts(prev => prev.filter(p => p.id !== productId));
    try { await productApi.remove(productId); markDataChanged(); } catch {
      markDataChanged();
      if (prev) setProducts(list => [prev, ...list]);
      triggerToast('Failed to delete product', 'error');
    }
  };

  const inflightSales = useRef(new Map<string, Promise<SaleSaveResult>>());
  const handleAddSale = async (newSale: Sale): Promise<SaleSaveResult> => {
    const inflight = inflightSales.current.get(newSale.id);
    if (inflight) return inflight;
    const run = (async (): Promise<SaleSaveResult> => {
    markDataChanged();
    const alreadyKnown = sales.some(s => s.id === newSale.id);
    // Where each product stood before this sale decremented it. The rollback
    // restores these exact figures: the decrement clamps at zero, so adding the
    // quantity back on would invent stock that was never on the shelf.
    const stockBefore = new Map<string, number>();
    const soldQty = (productId: string) => newSale.items
      .filter(item => item.productId === productId)
      .reduce((sum, item) => sum + item.qty, 0);
    if (!alreadyKnown) {
      setSales(prev => [newSale, ...prev]);
      setProducts(prevProducts => prevProducts.map(prod => {
        const qty = soldQty(prod.id);
        if (qty > 0 && !prod.isService) {
          stockBefore.set(prod.id, prod.stockQty);
          return { ...prod, stockQty: Math.max(0, prod.stockQty - qty) };
        }
        return prod;
      }));
    }
    try {
      const result = await saleApi.createWithStatus(newSale);
      const savedSale = result.data;
      markDataChanged();
      const mergedSale = { ...newSale, ...savedSale, id: newSale.id };
      setSales(prev => prev.some(s => s.id === newSale.id)
        ? prev.map(s => s.id === newSale.id ? mergedSale : s)
        : [mergedSale, ...prev]);
      if (Array.isArray(savedSale.stock) && savedSale.stock.length) {
        const committed = new Map(savedSale.stock.map((row) => [row.id, row.stockQty]));
        setProducts(prev => prev.map((product) => committed.has(product.id)
          ? { ...product, stockQty: committed.get(product.id)! }
          : product));
      }
      const fee = momoFeeFor(newSale.total, settings.momoFeePct, newSale.paymentMethod);
      if (fee > 0) {
        if (!expenseCategories.includes('MoMo Fees')) {
          setExpenseCategories(prev => (prev.includes('MoMo Fees') ? prev : [...prev, 'MoMo Fees']));
        }
        handleAddExpense({
          id: `exp-momofee-${newSale.id}`,
          timestamp: new Date().toISOString(),
          description: `MoMo fee · ${newSale.orderNumber}`,
          amount: fee,
          category: 'MoMo Fees',
        });
      }
      return {
        status: result.status,
        sale: { ...newSale, ...savedSale, id: newSale.id },
      };
    } catch (err) {
      markDataChanged();
      if (!alreadyKnown) {
        setSales(prev => prev.filter(s => s.id !== newSale.id));
        setProducts(prevProducts => prevProducts.map(prod => {
          const qty = soldQty(prod.id);
          // The exact figure from before the decrement. Adding qty back onto an
          // already-clamped 0 invented stock that was never on the shelf.
          if (qty > 0 && !prod.isService) {
            const was = stockBefore.get(prod.id);
            return { ...prod, stockQty: was != null ? was : prod.stockQty + qty };
          }
          return prod;
        }));
      }
      let message = 'Failed to save sale — not recorded. Refresh stock and retry.';
      if (err instanceof ApiError && err.code === 'INSUFFICIENT_STOCK') {
        message = 'Not enough stock — another till just sold the last one. Stock refreshed, try again.';
        fetchAllData();
      } else if (err instanceof ApiError && err.status === 401) {
        message = 'Not logged in — re-enter PIN and retry.';
      } else if (err instanceof ApiError && err.message) {
        message = err.message.slice(0, 120);
      }
      triggerToast(message, 'error');
      return { status: 'failed', sale: newSale, error: message };
    }
    })();
    inflightSales.current.set(newSale.id, run);
    try {
      return await run;
    } finally {
      inflightSales.current.delete(newSale.id);
    }
  };

  // Ask for approval before destructive actions (refund / delete a sale).
  // A manager action is authorised by the SERVER from the signed-in staff
  // credential, so when this device is not signed in as a manager there is
  // nothing a local 4-digit PIN can do — the write would be refused anyway.
  // We say so and open the seller switcher instead of collecting a PIN that
  // cannot work. (A shop with no staff accounts at all still passes: the till
  // token is the owner there.)
  const requirePin = async (message: string, managerOnly = false): Promise<boolean> => {
    if (isManager) return true;
    if (managerOnly && staffConfigured) {
      triggerToast('Only a manager can do this — sign in with a manager staff PIN', 'error', {
        label: 'Sign in',
        onClick: () => { setStaffVerifyError(null); setShowStaffSwitcher(true); },
      });
      setStaffVerifyError(null);
      setShowStaffSwitcher(true);
      return false;
    }
    if (!settings.hasPin) return true;
    const hash = localStorage.getItem('boss_pos_pin');
    if (!hash || hash.startsWith('fb_')) return true;
    const pin = await promptDialog({ title: 'Till PIN', message, secure: true, inputMode: 'numeric', placeholder: '4-digit PIN', validate: value => /^\d{4}$/.test(value) ? null : 'Enter the 4-digit till PIN.' });
    if (!pin) return false;
    if (await verifyPinAgainstHash(pin, hash)) return true;
    triggerToast('Wrong PIN — action cancelled', 'error');
    return false;
  };

  // Permanently delete a wrong order: manager sign-in + confirm, stock goes back in.
  const handleVoidSale = async (saleId: string) => {
    const sale = sales.find(s => s.id === saleId);
    if (!sale) return;
    if (sale.refunded || sale.voided) {
      triggerToast(`Already ${sale.voided ? 'deleted' : 'refunded'} — nothing left to delete`, 'info');
      return;
    }
    if (!(await requirePin(`Manager sign-in needed to delete ${sale.orderNumber}:`, true))) return;
    if (!(await confirmDialog({ title: 'Delete sale', message: `Delete ${sale.orderNumber} (${formatCurrency(sale.total)}) for good? The items go back into stock and it disappears from reports.`, confirmLabel: 'Delete', danger: true }))) return;
    // Tombstone FIRST so a stale boot cache can never resurrect it.
    addDeletedSale(saleId);
    try { logVoidDay(saleId); } catch {}
    setSales(prev => prev.filter(s => s.id !== saleId));
    setProducts(prev => prev.map(p => {
      if (p.isService) return p;
      // Every line for this product, exactly as the sale counted them. `find`
      // restored only the first, so two sizes of one item in a single sale lost
      // a pair on every refund.
      const qty = (sale.items || [])
        .filter(i => i.productId === p.id)
        .reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
      return qty > 0 ? { ...p, stockQty: p.stockQty + qty } : p;
    }));
    try { await saleApi.remove(saleId); } catch (err) {
      const code = (err as { code?: string })?.code;
      const status = (err as { status?: number })?.status;
      if (status === 404 || code === 'SALE_NOT_FOUND') {
        // The server never saw this sale (it never synced). There is nothing
        // to delete there — the local removal already stands, tombstone kept.
        triggerToast(`${sale.orderNumber} deleted on this till — it was never on the server`, 'info');
        return;
      }
      // Offline-queued deletes return optimistic success (no throw), so any
      // other throw is a REAL server rejection — restore + lift the tombstone.
      try {
        const s = readDeletedSales();
        s.delete(saleId);
        localStorage.setItem(DELETED_SALES_KEY, JSON.stringify([...s]));
      } catch {}
      setSales(prev => [sale, ...prev].sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      setProducts(prev => prev.map(p => {
        const it = sale.items.find(i => i.productId === p.id);
        return it && !p.isService ? { ...p, stockQty: Math.max(0, p.stockQty - it.qty) } : p;
      }));
      const reason = code === 'SESSION_CLOSED'
        ? 'that day’s books are closed — reopen the day first'
        : code === 'MANAGER_REQUIRED'
          ? 'only a signed-in manager can delete — enter the manager staff PIN again'
          : (err instanceof Error ? err.message.slice(0, 90) : 'not saved');
      triggerToast(`Failed to delete sale — order restored (${reason})`, 'error');
      return;
    }
    triggerToast(`${sale.orderNumber} deleted`, 'info');
  };

  const handleRefundSale = async (saleId: string, skipPin = false): Promise<boolean> => {
    const saleToRefund = sales.find(s => s.id === saleId);
    if (!saleToRefund) return false;
    if (saleToRefund.refunded || saleToRefund.voided) {
      triggerToast(`Already ${saleToRefund.voided ? 'deleted' : 'refunded'} — nothing left to refund`, 'info');
      return false;
    }
    if (!skipPin && !(await requirePin(`Manager sign-in needed to refund ${saleToRefund.orderNumber}:`, true))) return false;
    setSales(prev => prev.map(s => s.id === saleId ? { ...s, refunded: true, refundedAt: new Date().toISOString() } : s));
    setProducts(prevProducts => {
      return prevProducts.map(prod => {
        const soldItem = saleToRefund.items.find(item => item.productId === prod.id);
        if (soldItem && !prod.isService) {
          return { ...prod, stockQty: prod.stockQty + soldItem.qty };
        }
        return prod;
      });
    });
    try { await saleApi.refund(saleId); } catch (err) {
      const code = (err as { code?: string })?.code;
      const status = (err as { status?: number })?.status;
      if (status === 404 || code === 'SALE_NOT_FOUND') {
        // Never reached the server, so there is nothing to refund there.
        // Drop it locally (tombstoned) instead of keeping a phantom row.
        addDeletedSale(saleId);
        setSales(prev => prev.filter(s => s.id !== saleId));
        triggerToast(`${saleToRefund.orderNumber} removed on this till — it was never on the server`, 'info');
        return true;
      }
      setSales(prev => prev.map(s => s.id === saleId ? { ...s, refunded: false, refundedAt: undefined } : s));
      setProducts(prevProducts => {
        return prevProducts.map(prod => {
          const soldItem = saleToRefund.items.find(item => item.productId === prod.id);
          if (soldItem && !prod.isService) {
            return { ...prod, stockQty: prod.stockQty - soldItem.qty };
          }
          return prod;
        });
      });
      const reason = code === 'SESSION_CLOSED'
        ? 'that day’s books are closed — reopen the day first'
        : code === 'MANAGER_REQUIRED'
          ? 'only a signed-in manager can refund — enter the manager staff PIN again'
          : (err instanceof Error ? err.message.slice(0, 90) : 'not saved');
      triggerToast(`Failed to refund sale — stock unchanged (${reason})`, 'error');
      return false;
    }
    triggerToast(`${saleToRefund.orderNumber} refunded. Stock restored.`, 'info');
    return true;
  };

  // Partial return ("take back 1 of 3"): refund the whole sale, then re-ring
  // the kept lines as a linked balance sale. Reports stay exact because
  // refunded rows are excluded everywhere, and both halves stay in history.
  // Scale discounts + split legs by the kept ratio so the math still ties.
  const handleReturnItems = async (saleId: string, returns: { productId: string; variantId?: string; qty: number }[]) => {
    const sale = sales.find(s => s.id === saleId);
    if (!sale) return;
    if (sale.refunded || sale.voided) {
      triggerToast(`Already ${sale.voided ? 'deleted' : 'refunded'} — nothing left to return`, 'info');
      return;
    }
    const kept = computeKeptItems(sale.items, returns);
    const returnedQty = sale.items.reduce((a, i) => a + i.qty, 0) - kept.reduce((a, i) => a + i.qty, 0);
    if (returnedQty <= 0) return;
    const clamped = returns;
    const label = kept.length < sale.items.length || returnedQty > 0
      ? sale.items
          .map(item => {
            const kq = kept.find(k => `${k.productId}::${k.variantId || ''}` === `${item.productId}::${item.variantId || ''}`)?.qty ?? 0;
            const rq = Math.round((item.qty - kq) * 1000) / 1000;
            return rq > 0 ? `${item.productName} ×${rq}` : null;
          })
          .filter(Boolean)
          .join(', ')
      : '';
    if (!(await confirmDialog({ title: 'Return items', message: `Return ${label}?\n\n${sale.orderNumber} will be refunded and re-rung without ${clamped.length > 1 ? 'them' : 'it'}.`, confirmLabel: 'Return', danger: true }))) return;
    const refunded = await handleRefundSale(saleId);
    if (!refunded) return;
    if (kept.length === 0) return;
    const subtotal = kept.reduce((a, i) => a + i.lineTotal, 0);
    const discount = scaleKept(sale.discount || 0, subtotal, sale.subtotal);
    const total = Math.max(0, subtotal - discount);
    let splitTenders = sale.splitTenders;
    if (sale.paymentMethod === 'Split' && sale.splitTenders && sale.splitTenders.length > 0 && total > 0) {
      let assigned = 0;
      splitTenders = sale.splitTenders.map((l, i, arr) => {
        if (i === arr.length - 1) return { method: l.method, amount: Math.max(0, total - assigned) };
        const a = scaleKept(l.amount, subtotal, sale.subtotal);
        assigned += a;
        return { method: l.method, amount: a };
      }).filter(l => l.amount > 0);
    }
    const balance: Sale = {
      id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      // Temp numbers are renumbered to the canonical sequence server-side.
      orderNumber: `Temp #${Date.now()}`,
      timestamp: new Date().toISOString(),
      items: kept, subtotal, tax: 0, total,
      paymentMethod: sale.paymentMethod,
      splitTenders,
      customerName: sale.customerName,
      discount: discount > 0 ? discount : undefined,
      notes: `Balance re-ring of ${sale.orderNumber} (returned: ${label})`,
      staffName: activeStaff?.name || staffName?.trim() || sale.staffName,
      branch: sale.branch,
    };
    // The refund above already returned the money and restocked the items. If
    // this re-ring is refused the customer keeps the goods AND their money, and
    // the day is short the full sale — so say exactly that, and do not claim
    // the balance was rung.
    const reRinged = await handleAddSale(balance);
    if (reRinged && reRinged.status === 'failed') {
      triggerToast(`Returned ${label}, but the balance sale was refused — ring it again`, 'error');
      return;
    }
    triggerToast(`Returned ${label} — balance re-rung`, 'success');
  };

  // New-cashier safety net: undo your own just-made sale (≤60s old)
  // without a manager PIN. Anything older goes through the normal refund path.
  const handleUndoSale = async (saleId: string) => {
    const sale = sales.find(s => s.id === saleId);
    if (!sale) return;
    if (sale.refunded || sale.voided) {
      triggerToast(`Already ${sale.voided ? 'deleted' : 'refunded'} — nothing left to undo`, 'info');
      return;
    }
    const ageMs = Date.now() - Date.parse(sale.timestamp);
    if (!Number.isFinite(ageMs) || ageMs > 60_000) {
      triggerToast('Too late to undo — ask a manager to refund it instead', 'error');
      return;
    }
    await handleRefundSale(saleId, true);
  };

  const inflightExpenses = useRef(new Map<string, Promise<void>>());
  // Reopening a day must clear the server's close session as well, or every
  // write keeps being rejected after the till's own record is gone.
  const handleReopenDay = async () => {
    try {
      const session = await closeSessionApi.current();
      if (session?.id && session.status === 'closed') {
        await closeSessionApi.reopen(session.id, 'Reopened from the till to keep trading');
        triggerToast('Books reopened for today', 'success');
      }
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'CLOSE_SESSION_NOT_FOUND' || err.status === 404)) return;
      triggerToast('Could not reopen the books on the server — check the connection', 'error');
    }
  };

  // Filing the close: the evening briefing goes to the owner's in-app inbox
  // the moment the day is closed. Idempotent per day + department, and the
  // one story the till, the inbox and WhatsApp all tell.
  // Set by the send below, read by the screen that promised a summary. A local,
  // not state: it is written and read inside one call.
  let closeSummaryFailure = '';
  const handleCloseDayFinished = async (close: {
    businessDate: string;
    branch: string;
    location?: string;
    departments?: CloseSummaryDepartment[];
    cash: {
      collected: number;
      cashSales: number;
      phoneCollected?: number;
      openingCapital: number;
      drawerExpenses: number;
      expectedInDrawer: number;
      assigned: number;
      unassigned: number;
      countedCash?: number | null;
      variance?: number | null;
    };
    closedByName: string;
  }): Promise<{ id: string; body: string } | null> => {
    try {
      const dayTotals = closeTotals(close.businessDate, sales, expenses, creditPayments, creditEats);
      // A department close reports only that department's credit; a whole-shop
      // close (empty branch) reports the shop-wide day totals.
      const deptCredit = close.branch
        ? departmentCreditTotals(close.businessDate, close.branch, sales, products, creditPayments, creditEats, momoTransfers)
        : null;
      const awaiting = close.branch
        ? (deptCredit?.awaitingHandover ?? awaitingHandoverFor(close.businessDate, close.branch, momoTransfers))
        : awaitingHandoverFor(close.businessDate, '', momoTransfers);
      const payload = buildCloseSummaryPayload({
        shopName: settings.shopName || 'My Shop',
        businessDate: close.businessDate,
        branch: close.branch,
        location: close.location,
        departments: close.departments,
        tookToday: close.cash.collected,
        cashSales: close.cash.cashSales,
        phoneSales: close.cash.phoneCollected || 0,
        openingFloat: close.cash.openingCapital,
        drawerExpenses: close.cash.drawerExpenses,
        expectedInDrawer: close.cash.expectedInDrawer,
        assigned: close.cash.assigned,
        unassigned: close.cash.unassigned,
        counted: close.cash.countedCash ?? null,
        variance: close.cash.variance ?? null,
        creditGivenOut: deptCredit ? deptCredit.creditGivenOut : dayTotals.credit,
        creditCollectedBack: deptCredit ? deptCredit.creditCollectedCash : dayTotals.collectedCash,
        awaitingHandover: awaiting,
        closedByName: close.closedByName || activeStaff?.name || staffName || '',
        ownerName: settings.ownerName || '',
      });
      setCloseSummaryError('');
      const sent = await closeSummaryApi.send({
        businessDate: close.businessDate,
        branch: close.branch,
        channel: 'in_app',
        recipientRole: 'owner',
        recipientName: settings.ownerName || 'Owner',
        headline: payload.headline,
        body: payload.body,
        totals: payload.totals,
        clientWriteId: closeSummaryClientWriteId(close.businessDate, close.branch),
      });
      return { id: sent.id, body: payload.body };
    } catch (err) {
      // The drawer count reaches the server ONLY through this summary, so a
      // silent null left the day's numbers nowhere and told the cashier it would
      // "send on the next sync" — which a permanent 400/409 never would.
      const e = err as { code?: string; message?: string };
      closeSummaryFailure = e?.code === 'SESSION_CLOSED'
        ? 'that day\u2019s books are closed \u2014 reopen the day and send again'
        : (e?.message ? String(e.message).slice(0, 70) : 'no reason given');
      setCloseSummaryError(closeSummaryFailure);
      return null;
    }
  };

  // Committing tomorrow's plan: the server prices every line from the live
  // recipes and files the record; the same total becomes that department's
  // ingredient money so the kitchen works from what was just worked out.
  // Whoever closed the day can do this — the settings PUT gate is bypassed
  // by design, because this scoped, audited write IS the close action.
  const handleCommitProductionPlan = async (plan: {
    businessDate: string;
    category: string;
    lines: Array<{ productId: string; batchQty: number }>;
    overrideTotal?: number | null;
    note?: string;
  }) => {
    // No fixed clientWriteId here. The plan is one row per day + department +
    // branch and "recommit replaces", but the server answers a replayed write id
    // with the FIRST version and never upserts. A constant key made every later
    // commit look like a retry of the first one, so adjusted quantities and the
    // new ingredient money were accepted with a 200 and silently discarded while
    // the screen said the plan was committed. The id is generated per commit, so
    // an offline replay still carries the id it was queued with.
    const saved = await productionPlanApi.save({
      ...plan,
      branch: tillBranch || '',
    });
    setSettings(prev => ({
      ...prev,
      eodCapital: { ...(prev.eodCapital || {}), [plan.category]: saved.total },
    }));
    return saved;
  };

  // What the till has left for tomorrow's production: the capital set aside at
  // close, minus the batches already logged today. This is the number the
  // kitchen works against, so the drawer never quietly over-commits.
  const ingredientBudgetToday = useMemo(() => {
    const today = todayLocalKey();
    const setAside = Math.max(0, Number(settings.eodCapital?.Eatery || 0) + Math.max(0, Number(settings.eodCapital?.Drinks || 0)));
    if (setAside <= 0) return undefined;
    const spent = productionRegisters
      .filter(p => (p.category === 'Eatery' || p.category === 'Drinks') && p.date === today)
      .reduce((sum, p) => sum + (p.total || 0), 0);
    return Math.max(0, setAside - spent);
  }, [settings.eodCapital, productionRegisters]);

  // A batch that overspends the set-aside money still has to be funded. Record
  // the top-up as a real movement (to float / owner / manager) so the drawer
  // reconciliation stays honest instead of quietly going negative.
  // Over the money set aside, the cook said where it is coming from. Drawer and
  // phone line are already the shop's, so they are a LABEL on the expense and
  // nothing moves. Owner money is real money in, recorded as a hand-over the
  // owner confirms — which is the one that used to be impossible and is why
  // `reason` used to arrive as the word "undefined".
  const handleIngredientTopUp = async (amount: number, source: 'drawer' | 'momo' | 'owner' = 'drawer') => {
    const amt = Math.max(0, Math.round(amount));
    if (amt <= 0) return;
    const who = activeStaff?.name || staffName || 'Till';
    if (source === 'owner') {
      const recorded = await handleAddMomoTransfer({
        id: `mt-ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category: 'Eatery',
        amount: amt,
        comment: `Ingredients — owner handed this over`,
        createdAt: middayStamp(todayLocalKey()),
        to: 'float',
        direction: 'in',
        recipientName: settings.ownerName || 'Owner',
        recipientRole: 'owner',
        sentBy: who,
      } as never);
      if (recorded === false) {
        triggerToast("The owner's money was refused — record the batch, then retry", 'error');
        return;
      }
    }
    // Either way the kitchen now has this much more committed to ingredients, so
    // tomorrow's budget is honest rather than quietly short.
    setSettings(prev => ({
      ...prev,
      eodCapital: { ...(prev.eodCapital || {}), Eatery: Math.max(0, Number(prev.eodCapital?.Eatery || 0) + amt) },
    }));
  };

  // Resolves false when the server refused it, so a caller that bundled this
  // write with another (the kitchen's batch + its ingredients) can tell the
  // truth about which half landed.
  const handleAddExpense = async (newExpense: Expense): Promise<boolean> => {
    const inflight = inflightExpenses.current.get(newExpense.id);
    if (inflight) { await inflight; return true; }
    let written = true;
    const run = (async () => {
    // Stamp who recorded it (clocked-in seller wins) + default source drawer.
    const who = activeStaff?.name || staffName;
    const stamped = {
      ...newExpense,
      ...(who ? { staffName: who } : {}),
      ...((newExpense as Expense & { source?: string }).source
        ? {}
        : { source: 'drawer' }),
    } as Expense;
    setExpenses(prev => prev.some(e => e.id === stamped.id)
      ? prev.map(e => e.id === stamped.id ? stamped : e)
      : [stamped, ...prev]);
    try { await expenseApi.create(stamped); } catch (err) {
      setExpenses(prev => prev.filter(e => e.id !== newExpense.id));
      written = false;
      // The server knows why — an unknown category, a closed day, a bad amount.
      // "Failed to save expense" threw that away every single time.
      const e = err as { code?: string; message?: string; category?: string; suggestions?: string[] };
      const why = e?.code === 'INVALID_CATEGORY' && e.suggestions?.length
        ? `unknown category \u2014 did you mean \u201c${e.suggestions[0]}\u201d?`
        : e?.code === 'INVALID_CATEGORY'
          ? `unknown category \u201c${e.category || ''}\u201d`
          : e?.code === 'SESSION_CLOSED'
            ? 'that day\u2019s books are closed \u2014 reopen the day first'
            : e?.code === 'MANAGER_REQUIRED'
              ? 'only a manager can approve an expense'
              : (e?.message ? String(e.message).slice(0, 70) : 'not saved');
      triggerToast(`Expense not saved \u2014 ${why}`, 'error', {
        label: 'Try again',
        onClick: () => { void handleAddExpense(newExpense); },
      });
    }
    })();
    inflightExpenses.current.set(newExpense.id, run);
    try {
      await run;
    } finally {
      inflightExpenses.current.delete(newExpense.id);
    }
    return written;
  };

  const handleDeleteExpense = async (expenseId: string) => {
    const prev = expenses.find(e => e.id === expenseId);
    // Tombstone FIRST so the 30s background boot can't resurrect the row
    // while an offline-queued DELETE is still waiting to flush.
    addDeletedExpense(expenseId);
    setExpenses(prev => prev.filter(e => e.id !== expenseId));
    try { await expenseApi.remove(expenseId); return true; } catch (err) {
      removeDeletedExpense(expenseId);
      if (prev) setExpenses(list => [prev, ...list]);
      const why = err instanceof Error && /manager/i.test(err.message) ? err.message : 'Failed to delete expense';
      triggerToast(why, 'error');
      return false;
    }
  };

  // Many entries at once, for a batch typed in under the wrong day.
  const handleBulkMove = async (kind: BulkKind, ids: string[], day: string): Promise<boolean> => {
    if (!(await requirePin('Manager sign-in needed to change dates:', true))) return false;
    const list: { id: string; timestamp: string }[] = kind === 'sales' ? sales : expenses;
    const moves = list.filter(x => ids.includes(x.id)).map(x => ({ id: x.id, timestamp: moveToDay(x.timestamp, day) }));
    if (!(await confirmDialog({ title: 'Change date', message: `Move ${moves.length} ${kind === 'sales' ? 'sale(s)' : 'expense(s)'} to ${day.split('-').reverse().join('/')}? Reports for both days will change.`, confirmLabel: 'Move' }))) return false;
    try {
      const { moved } = await redateApi.move(kind, moves);
      const at = new Map(moved.map(m => [m.id, m.timestamp]));
      const apply = <T extends { id: string; timestamp: string }>(rows: T[]) => rows.map(r => at.has(r.id) ? { ...r, timestamp: at.get(r.id)! } : r);
      if (kind === 'sales') setSales(apply); else setExpenses(apply);
      triggerToast(`${moved.length} moved`, 'success');
      return true;
    } catch (err) {
      triggerToast(err instanceof Error && err.message ? err.message : 'Dates not changed', 'error');
      return false;
    }
  };

  const handleBulkDelete = async (kind: BulkKind, ids: string[]): Promise<boolean> => {
    if (!(await requirePin('Manager sign-in needed to delete:', true))) return false;
    const what = kind === 'sales' ? 'sale(s)? The items go back into stock.' : 'expense(s)?';
    if (!(await confirmDialog({ title: 'Delete for good', message: `Delete ${ids.length} ${what} This cannot be undone.`, confirmLabel: `Delete ${ids.length}`, danger: true }))) return false;
    let done = 0;
    let why = '';
    for (const id of ids) {
      try {
        if (kind === 'sales') { await saleApi.remove(id); addDeletedSale(id); } else { await expenseApi.remove(id); addDeletedExpense(id); }
        done += 1;
        if (kind === 'sales') setSales(prev => prev.filter(s => s.id !== id)); else setExpenses(prev => prev.filter(e => e.id !== id));
      } catch (err) {
        why = err instanceof Error ? err.message : '';
      }
    }
    if (kind === 'sales') fetchAllData().catch(() => {});
    triggerToast(done === ids.length ? `${done} deleted` : `${done} of ${ids.length} deleted. ${why}`.slice(0, 140), done === ids.length ? 'success' : 'error');
    return true;
  };

  const handleAddExpenseCategory = (name: string): boolean => {
    setExpenseCategories(prev => prev.includes(name) ? prev : [...prev, name]);
    return settingsPersistToServer;
  };

  // A rename changes the LABEL for future entries. It must not rewrite the
  // category on rows that already exist: there is no route to do that, so the
  // till used to relabel historical spend locally and every total drawn from it
  // was quietly wrong until a refresh put the old names back. The server also
  // refuses renaming a category that is already in use, and now says so.
  const handleUpdateExpenseCategory = (oldName: string, newName: string): boolean => {
    setExpenseCategories(prev => prev.map(c => c === oldName ? newName : c));
    return settingsPersistToServer;
  };

  // Same rule as a rename: existing rows keep the category they were written
  // with. Removing a label only stops it being offered for new entries.
  const handleDeleteExpenseCategory = (name: string): boolean => {
    setExpenseCategories(prev => {
      const filtered = prev.filter(c => c !== name);
      return filtered.includes('Miscellaneous') ? filtered : [...filtered, 'Miscellaneous'];
    });
    return settingsPersistToServer;
  };

  const handleAddSupplier = async (newSup: Supplier) => {
    setSuppliers(prev => [...prev, newSup]);
    try { await supplierApi.create(newSup); } catch {
      setSuppliers(prev => prev.filter(s => s.id !== newSup.id));
      triggerToast('Failed to save supplier — not added', 'error');
    }
  };

  const handleUpdateSupplier = async (updatedSup: Supplier) => {
    const prev = suppliers.find(s => s.id === updatedSup.id);
    setSuppliers(prev => prev.map(s => s.id === updatedSup.id ? updatedSup : s));
    try { await supplierApi.update(updatedSup); } catch {
      if (prev) setSuppliers(list => list.map(s => s.id === updatedSup.id ? prev : s));
      triggerToast('Failed to update supplier — changes reverted', 'error');
    }
  };

  const handleDeleteSupplier = async (supplierId: string): Promise<boolean> => {
    const prev = suppliers.find(s => s.id === supplierId);
    const prevProducts = products;
    const prevQuotes = supplierPrices;
    setSuppliers(prev => prev.filter(s => s.id !== supplierId));
    setProducts(prev => prev.map(p => p.supplierId === supplierId ? { ...p, supplierId: undefined } : p));
    setSupplierPrices(prev => prev.filter(q => q.supplierId !== supplierId));
    try { await supplierApi.remove(supplierId); return true; } catch {
      if (prev) setSuppliers(list => [...list, prev]);
      setProducts(prevProducts);
      setSupplierPrices(prevQuotes);
      triggerToast('Failed to delete supplier', 'error');
      return false;
    }
  };

  const handleUpsertQuote = async (supplierId: string, productId: string, price: number) => {
    const prev = supplierPrices;
    const at = new Date().toISOString();
    const optimistic: SupplierPrice = prev.find(q => q.supplierId === supplierId && q.productId === productId)
      ? { ...prev.find(q => q.supplierId === supplierId && q.productId === productId)!, price, updatedAt: at }
      : { id: `sp-local-${Date.now()}`, supplierId, productId, price, updatedAt: at };
    setSupplierPrices(list => {
      const rest = list.filter(q => !(q.supplierId === supplierId && q.productId === productId));
      return [...rest, optimistic];
    });
    try {
      const saved = await supplierPriceApi.upsert(supplierId, productId, price);
      setSupplierPrices(list => list.map(q =>
        q.supplierId === supplierId && q.productId === productId ? saved : q));
    } catch {
      setSupplierPrices(prev);
      triggerToast('Failed to save supplier price — not added', 'error');
    }
  };

  const handleDeleteQuote = async (quoteId: string) => {
    const prev = supplierPrices.find(q => q.id === quoteId);
    setSupplierPrices(list => list.filter(q => q.id !== quoteId));
    try { await supplierPriceApi.remove(quoteId); } catch {
      if (prev) setSupplierPrices(list => [...list, prev]);
      triggerToast('Failed to delete supplier price', 'error');
    }
  };

  const handleVerifyStaff = async (id: string, pin: string) => {
    setStaffVerifying(true);
    setStaffVerifyError(null);
    try {
      const s = await staffApi.verify(id, pin);
      await signInAsSeller({ id: s.id, name: String(s.name || ''), role: s.role === 'manager' ? 'manager' : 'cashier', token: s.token });
    } catch (err) {
      setStaffVerifyError(err instanceof Error ? err.message : 'Wrong PIN');
    } finally {
      setStaffVerifying(false);
    }
  };

  const handleSwitchStaff = async () => {
    if (!staffConfigured) {
      const name = await promptDialog({ title: 'Who is selling?', message: 'Cashier name for this phone', placeholder: 'e.g. Amina' });
      if (name) setStaffName(name);
      return;
    }
    setStaffVerifyError(null);
    setShowStaffSwitcher(true);
  };

  // The PIN is the till's to write, not the manager's to remember. It comes
  // back exactly once, here, and is never stored on the phone afterwards.
  const showNewPin = async (name: string, pin: string) => {
    await confirmDialog({
      title: `${name}'s PIN: ${pin}`,
      message: `Write it down and give it to ${name} now — it is shown once and cannot be read back. Anyone who knows it signs in as ${name}, so it is their key, not a shared one. If it is lost, press NEW PIN beside their name to write another.`,
      confirmLabel: 'I have written it down',
    });
  };

  const handleAddStaff = async (name: string, role: 'manager' | 'cashier') => {
    try {
      const created = await staffApi.create(name, role);
      setStaffList(prev => [...prev, created]);
      await showNewPin(name, created.pin || '');
    } catch (err) {
      triggerToast(err instanceof Error ? err.message.slice(0, 100) : 'Failed to add staff', 'error');
    }
  };

  const handleNewPin = async (id: string) => {
    const person = staffList.find(s => s.id === id);
    if (!person) return;
    const ok = await confirmDialog({
      title: `Write a new PIN for ${person.name}?`,
      message: `Their old PIN stops working the moment the new one is written. Tell ${person.name} the new number before they next open the till.`,
      confirmLabel: 'Write a new PIN',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await staffApi.newPin(id);
      await showNewPin(res.name || person.name, res.pin || '');
    } catch (err) {
      triggerToast(err instanceof Error ? err.message.slice(0, 100) : 'Could not write a new PIN', 'error');
    }
  };

  // Removing somebody from the till. Turns it off AND clears it: the spare
  // YAWE row was the reason the shop could not tell which PIN was which.
  const handleDeleteStaff = async (id: string) => {
    const person = staffList.find(s => s.id === id);
    if (!person) return;
    const isLastManager = person.role === 'manager' && !staffList.some(s => s.role === 'manager' && s.active && s.id !== id);
    if (isLastManager) {
      // The one action that would lock the whole shop out of everything. It used
      // to offer "turn off instead", which locks the shop out just the same.
      triggerToast(`${person.name} is the only manager. Make someone else a manager first, then remove them.`, 'error');
      return;
    }
    if (!(await confirmDialog({
      title: `Remove ${person.name}?`,
      message: `${person.name} will not be able to sign in at this till again. Their past sales keep their name, so reports do not change. This cannot be undone.`,
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    const prev = staffList;
    setStaffList(list => list.filter(s => s.id !== id));
    try {
      await staffApi.remove(id);
      triggerToast(`${person.name} removed from the till`, 'success');
      // If this phone was signed in as them, it is now nobody — and the
      // once-a-day shortcut must not keep offering a person who is gone.
      if (activeStaff?.id === id) {
        unlockAsTillOnly();
        forgetSellerToday();
        setSellerToday(null);
      }
    } catch (err) {
      setStaffList(prev);
      triggerToast(err instanceof Error ? err.message.slice(0, 100) : 'Could not remove that person', 'error');
    }
  };

  const handleUpdateStaff = async (id: string, patch: { name?: string; role?: 'manager' | 'cashier'; active?: boolean; pin?: string }) => {
    // Somebody taken off the till must not still be offered on the sign-in
    // screen as "sold earlier today".
    if (patch.active === false && sellerToday?.id === id) {
      forgetSellerToday();
      setSellerToday(null);
    }
    const prev = staffList;
    setStaffList(list => list.map(s => s.id === id ? { ...s, ...patch, pin: undefined } as StaffMember : s));
    try {
      const updated = await staffApi.update(id, patch);
      setStaffList(list => list.map(s => s.id === id ? updated : s));
    } catch (err) {
      setStaffList(prev);
      triggerToast(err instanceof Error ? err.message.slice(0, 100) : 'Failed to update staff', 'error');
    }
  };

  // Categories and spend categories live in the shop's settings, which a seller
  // cannot push. The local change is still useful — it is how this till labels
  // things today — but the screen must say it is phone-only instead of implying
  // the shop was changed.
  const settingsPersistToServer = !staffConfigured || activeRole === 'manager';

  const handleAddCategory = (name: string): boolean => {
    if (name === 'Drinks') {
      try { localStorage.removeItem(NO_DRINKS_KEY); } catch {}
    }
    setCategories(prev => prev.includes(name) ? prev : [...prev, name]);
    return settingsPersistToServer;
  };

  const handleUpdateCategory = (oldName: string, newName: string): boolean => {
    setCategories(prev => prev.map(c => c === oldName ? newName : c));
    setProducts(prev => prev.map(p => p.category === oldName ? { ...p, category: newName } : p));
    return settingsPersistToServer;
  };

  const handleDeleteCategory = (name: string) => {
    if (name === 'Drinks') {
      try { localStorage.setItem(NO_DRINKS_KEY, '1'); } catch {}
    }
    setProducts(prev => prev.map(p => p.category === name ? { ...p, category: 'Uncategorized' } : p));
    setCategories(prev => {
      const filtered = prev.filter(c => c !== name);
      return filtered.includes('Uncategorized') ? filtered : [...filtered, 'Uncategorized'];
    });
  };

  // A refused payment must SAY WHY. "Failed to sync" told us nothing, so the
  // next report could not be diagnosed — every message here names the cause and
  // what to do about it.
  const paymentSaveFailure = (err: unknown): string => {
    const e = err as { message?: string; code?: string };
    if (e?.code === 'SESSION_CLOSED') return 'That day\u2019s books are closed — reopen the day first';
    if (e?.code === 'MANAGER_REQUIRED') return 'Only a manager can credit a payment to someone else';
    if (e?.code === 'SALE_NOT_FOUND') return 'That sale is not on the server — refresh, then record the payment again';
    if (e?.code === 'OVERPAYMENT') return 'That is more than what is still owed — check the amount';
    if (e?.code === 'INVALID_SALE' || e?.code === 'INVALID_TARGET' || e?.code === 'INVALID_AMOUNT') return 'That payment is missing something — check the amount';
    if (/timeout|fetch failed|Failed to fetch|Load failed|NetworkError/i.test(String(e?.message || ''))) {
      return 'No connection — the payment is queued and will sync when you are back online';
    }
    // A 500 used to arrive as "Something went wrong on the server" with nothing
    // to act on and nowhere to look. The server sends a trace id with every
    // unhandled error; carrying it on screen turns "something broke" into one
    // line she can read down the phone.
    const trace = (err as { traceId?: string })?.traceId;
    return `Payment not recorded${e?.message ? ` \u2014 ${String(e.message).slice(0, 80)}` : ''}${trace ? ` \u00b7 ref ${trace}` : ''}`;
  };

  // Answers the same way the book-line path does: true only once the server
  // has it. A void here meant the ledger cleared the typed amount and said
  // "Payment recorded" for a payment the server had refused — the worst kind of
  // lie, because the money was still owed and nobody was told.
  const handlePayCredit = async (saleId: string, amount: number, paymentMethod: DebtPaymentMethod = 'Cash'): Promise<boolean> => {
    const payment: CreditPayment = {
      id: `cp-${Date.now()}`,
      saleId,
      amount,
      paymentMethod,
      createdAt: new Date().toISOString(),
    };
    setCreditPayments(prev => [payment, ...prev]);
    try {
      const { outcome } = await creditPaymentApi.create(payment);
      triggerToast(
        outcome.status === 'queued'
          ? `Payment of ${formatCurrency(amount)} saved on this phone \u2014 it will sync when you are back online`
          : `Payment of ${formatCurrency(amount)} recorded`,
        outcome.status === 'queued' ? 'info' : 'success',
      );
      return true;
    } catch (err) {
      setCreditPayments(prev => prev.filter(p => p.id !== payment.id));
      triggerToast(paymentSaveFailure(err), 'error');
      return false;
    }
  };

  // A closed business day is a real, common cause here: the till locks the
  // books on Close day, so credit entries after that are rejected by design.
  const creditSaveFailure = (err: unknown, eater: CreditEat): string => {
    const e = err as { message?: string; code?: string };
    if (e?.code === 'SESSION_CLOSED') return 'That day\u2019s books are closed — reopen the day to change it';
    if (e?.code === 'CREDIT_LIMIT_EXCEEDED') return `${eater.customerName} is over their credit limit — a manager must approve it`;
    if (e?.code === 'TOTAL_MISMATCH') return 'Quantity and price do not match the total — check the numbers';
    if (e?.code === 'INVALID_AMOUNT' || e?.code === 'INVALID_CREDIT_RECORD') return 'Enter a price and an item for the credit';
    if (e?.code === 'CREDIT_RECORD_NOT_SAVED') return 'The server did not store that credit — try again, and tell the manager if it repeats';
    if (e?.code === 'MANAGER_REQUIRED') return 'Only a manager can do that — ask them to sign in';
    if (/timeout|fetch failed|Failed to fetch|Load failed|NetworkError/i.test(String(e?.message || ''))) {
      return 'No connection — the credit is queued and will sync when you are back online';
    }
    return `Credit not saved${e?.message ? ` — ${String(e.message).slice(0, 80)}` : ' (no reason given — tell the manager)'}`;
  };

  // Resolves false when the server refused it, so the credit form keeps what
  // was typed instead of the cashier re-entering a debt someone is owed.
  const handleAddCreditEat = async (newEat: CreditEat): Promise<boolean> => {
    setCreditEats(prev => [newEat, ...prev]);
    try {
      await creditEatApi.create(newEat);
      return true;
    } catch (err) {
      // Queued writes come back as a success-shaped result, so a throw here is
      // a real rejection. Offline first-try goes through enqueue() and never
      // throws, which is why this branch is safe to surface.
      setCreditEats(prev => prev.filter(c => c.id !== newEat.id));
      triggerToast(creditSaveFailure(err, newEat), 'error');
      return false;
    }
  };

  const handlePayCreditEat = async (id: string, amount: number, paymentMethod: DebtPaymentMethod = 'Cash'): Promise<boolean> => {
    const prev = creditEats.find(c => c.id === id);
    const next = { ...(prev as CreditEat), paidAmount: (prev?.paidAmount || 0) + amount, paid: (prev?.paidAmount || 0) + amount >= (prev?.total || 0) };
    // Book collections are cash in hand too — record a payment leg so close
    // totals and the ledger see them (saleId namespaced, never collides).
    const leg: CreditPayment = { id: `cp-${Date.now()}`, saleId: `book:${id}`, amount, paymentMethod, createdAt: new Date().toISOString() };
    setCreditEats(cs => cs.map(c => c.id === id ? next : c));
    setCreditPayments(prevPs => [leg, ...prevPs]);
    try {
      const { outcome } = await creditEatApi.pay(id, amount, paymentMethod);
      triggerToast(
        outcome.status === 'queued'
          ? `Payment of ${formatCurrency(amount)} saved on this phone \u2014 it will sync when you are back online`
          : `Payment of ${formatCurrency(amount)} recorded`,
        outcome.status === 'queued' ? 'info' : 'success',
      );
      return true;
    } catch (err) {
      if (prev) setCreditEats(cs => cs.map(c => c.id === id ? prev : c));
      setCreditPayments(prevPs => prevPs.filter(p => p.id !== leg.id));
      triggerToast(paymentSaveFailure(err), 'error');
      return false;
    }
  };

  const handleSaveCustomer = async (c: CustomerProfile): Promise<boolean> => {
    const exists = customers.some(x => x.id === c.id);
    const stamped = { ...c, updatedAt: new Date().toISOString() };
    setCustomers(prev => exists ? prev.map(x => x.id === c.id ? stamped : x) : [stamped, ...prev]);
    try {
      if (exists) await customerApi.update(stamped);
      else await customerApi.create({ ...stamped, clientWriteId: `c-${c.id}-${Date.now()}` });
    } catch {
      const prev = customers.find(x => x.id === c.id);
      setCustomers(prevList => exists
        ? prevList.map(x => x.id === c.id ? (prev || x) : x)
        : prevList.filter(x => x.id !== c.id));
      triggerToast('Failed to sync profile — reverted', 'error');
      return false;
    }
    return true;
  };

  const handleDeleteCustomer = async (id: string) => {
    const prev = customers.find(c => c.id === id);
    setCustomers(list => list.filter(c => c.id !== id));
    try { await customerApi.remove(id); } catch {
      if (prev) setCustomers(list => [prev, ...list]);
      triggerToast('Failed to delete profile', 'error');
    }
  };

  // One-time migration: device-local profiles move to the server the first
  // time boot returns an empty directory.
  const migratedRef = useRef(false);
  useEffect(() => {
    if (migratedRef.current || authState !== 'ready') return;
    if (customers.length > 0) { migratedRef.current = true; return; }
    let local: CustomerProfile[] = [];
    try { local = loadCustomers(); } catch {}
    if (local.length === 0) { migratedRef.current = true; return; }
    migratedRef.current = true;
    (async () => {
      let moved = 0;
      for (const c of local) {
        try {
          await customerApi.create({ ...c, clientWriteId: `mig-${c.id}` });
          moved += 1;
        } catch {}
      }
      try { setCustomers(await customerApi.list()); } catch {}
      if (moved > 0) triggerToast(`Moved ${moved} regular${moved !== 1 ? 's' : ''} to the server — all tills see them now`, 'success');
    })();
  }, [authState, customers.length]);

  const handleAddProduction = async (p: ProductionRegister): Promise<boolean> => {
    setProductionRegisters(prev => [p, ...prev]);
    // Morning batch adds to sellable stock so the till can actually sell what
    // the kitchen made (previously production never touched stock, forcing
    // oversell guards to block legitimate chapati sales).
    if (p.productId && p.qty > 0) {
      setProducts(prev => prev.map(prod =>
        prod.id === p.productId && !prod.isService
          ? { ...prod, stockQty: (prod.stockQty || 0) + p.qty }
          : prod
      ));
    }
    try { await productionRegisterApi.create(p); return true; } catch (err) {
      setProductionRegisters(prev => prev.filter(x => x.id !== p.id));
      if (p.productId && p.qty > 0) {
        setProducts(prev => prev.map(prod =>
          prod.id === p.productId && !prod.isService
            ? { ...prod, stockQty: Math.max(0, (prod.stockQty || 0) - p.qty) }
            : prod
        ));
      }
      const e = err as { code?: string; message?: string };
      const why = e?.code === 'SESSION_CLOSED'
        ? 'that day\u2019s books are closed \u2014 reopen the day first'
        : (e?.message ? String(e.message).slice(0, 70) : 'not saved');
      triggerToast(`Batch not saved \u2014 ${why}`, 'error');
      return false;
    }
  };

  const handleDeleteProduction = async (id: string): Promise<boolean> => {
    const prev = productionRegisters.find(p => p.id === id);
    setProductionRegisters(prev => prev.filter(p => p.id !== id));
    // Mirror the add path: removing a batch takes it back out of sellable
    // stock, so deleting a wrong entry corrects the balance by itself.
    if (prev?.productId && prev.qty > 0) {
      setProducts(list => list.map(prod =>
        prod.id === prev.productId && !prod.isService
          ? { ...prod, stockQty: Math.max(0, (prod.stockQty || 0) - prev.qty) }
          : prod
      ));
    }
    try {
      await productionRegisterApi.remove(id);
      // The ingredients spend this batch auto-created is a SEPARATE row in
      // Expenses, and deleting the batch does not touch it — so the day's money
      // stays spent against a batch that no longer exists. It is not deleted
      // here on purpose: matching it by description could take out a real
      // expense. It is named instead, so nobody is left with a silent hole.
      const orphan = expenses.find(e => e.description === `Ingredients \u00b7 ${prev?.qty} \u00d7 ${prev?.item}` && e.linkedProductName === (prev?.item || ''));
      if (orphan && prev) {
        triggerToast(`Batch removed \u2014 the ${formatCurrency(orphan.amount)} ingredient spend is still in Spend`, 'info');
      }
      return true;
    } catch (err) {
      if (prev) setProductionRegisters(list => [prev, ...list]);
      if (prev?.productId && prev.qty > 0) {
        setProducts(list => list.map(prod =>
          prod.id === prev.productId && !prod.isService
            ? { ...prod, stockQty: (prod.stockQty || 0) + prev.qty }
            : prod
        ));
      }
      const e = err as { code?: string; message?: string };
      triggerToast(`Batch not deleted \u2014 ${e?.message ? String(e.message).slice(0, 70) : 'try again'}`, 'error');
      return false;
    }
  };

  const handleAddWastage = async (w: WastageLog): Promise<boolean> => {
    setWastageLogs(prev => [w, ...prev]);
    // Mirror the server: expired leaves the shelf now; remaining stays —
    // it IS tomorrow's opening stock.
    const touchesStock = w.productId && w.qty > 0 && w.reason !== 'remaining';
    if (touchesStock) {
      setProducts(prev => prev.map(prod =>
        prod.id === w.productId && !prod.isService
          ? { ...prod, stockQty: Math.max(0, (prod.stockQty || 0) - w.qty) }
          : prod
      ));
    }
    try { await wastageLogApi.create(w); return true; } catch (err) {
      setWastageLogs(prev => prev.filter(x => x.id !== w.id));
      if (touchesStock) {
        setProducts(prev => prev.map(prod =>
          prod.id === w.productId && !prod.isService
            ? { ...prod, stockQty: (prod.stockQty || 0) + w.qty }
            : prod
        ));
      }
      // The server knows WHY (not enough stock left, a closed day, a bad
      // number). "Failed to save loss" threw that away every time.
      const e = err as { code?: string; message?: string; shortBy?: number };
      const why = e?.code === 'INSUFFICIENT_STOCK'
        ? `only ${formatCurrency(Math.max(0, (w.qty || 0) - (e.shortBy || 0)))} left on the shelf — count the tray first`
        : e?.code === 'SESSION_CLOSED'
          ? 'that day\u2019s books are closed — reopen the day first'
          : (e?.message ? String(e.message).slice(0, 70) : 'not saved');
      triggerToast(`Loss not saved \u2014 ${why}`, 'error');
      return false;
    }
  };

  const handleDeleteWastage = async (id: string): Promise<boolean> => {
    const prev = wastageLogs.find(w => w.id === id);
    setWastageLogs(prev => prev.filter(w => w.id !== id));
    // Remaining rows never touched stock — only reverse expired removals.
    const touchedStock = prev?.productId && (prev.qty || 0) > 0 && prev.reason !== 'remaining';
    if (touchedStock && prev) {
      setProducts(list => list.map(prod =>
        prod.id === prev.productId && !prod.isService
          ? { ...prod, stockQty: (prod.stockQty || 0) + prev.qty }
          : prod
      ));
    }
    try { await wastageLogApi.remove(id); return true; } catch (err) {
      if (prev) setWastageLogs(list => [prev, ...list]);
      if (touchedStock && prev) {
        setProducts(list => list.map(prod =>
          prod.id === prev.productId && !prod.isService
            ? { ...prod, stockQty: Math.max(0, (prod.stockQty || 0) - prev.qty) }
            : prod
        ));
      }
      const e = err as { code?: string; message?: string };
      const why = e?.code === 'MANAGER_REQUIRED'
        ? 'only a manager can remove that entry'
        : e?.code === 'SESSION_CLOSED'
          ? 'that day\u2019s books are closed — reopen the day first'
          : (e?.message ? String(e.message).slice(0, 70) : 'not deleted');
      triggerToast(`Not deleted \u2014 ${why}`, 'error');
      return false;
    }
  };

  // Money out is a manager decision. Resolves false when the server refused it
  // so the close screen keeps the amounts instead of pretending they were
  // recorded — a silent rollback here is how a shift's takings go missing.
  const handleAddMomoTransfer = async (t: MomoTransfer): Promise<boolean> => {
    setMomoTransfers(prev => [t, ...prev]);
    try {
      await momoTransferApi.create(t);
      setMoneyOutBlocked(false);
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setMomoTransfers(prev => prev.filter(x => x.id !== t.id));
      if (code === 'MANAGER_REQUIRED') {
        setMoneyOutBlocked(true);
        triggerToast('Only a manager can move money out — sign in with your staff PIN', 'error', {
          label: 'Sign in',
          onClick: () => { setStaffVerifyError(null); setShowStaffSwitcher(true); },
        });
        return false;
      }
      if (code === 'SESSION_CLOSED') {
        triggerToast('That day’s books are already closed — reopen the day first', 'error', {
          label: 'Reopen day',
          onClick: () => { void handleReopenDay(); },
        });
        return false;
      }
      triggerToast(`Failed to save transfer — not added (${err instanceof Error ? err.message.slice(0, 80) : 'not saved'})`, 'error');
      return false;
    }
  };

  // A money move is the most destructive thing a seller can do from a phone, so
  // it answers like every other write: true only once the server has it. The
  // screen used to say "Entry deleted" the instant the row vanished locally,
  // which on a refusal was a UGX 200,000 move that was never removed and a
  // message saying it was.
  const handleDeleteMomoTransfer = async (id: string): Promise<boolean> => {
    const prev = momoTransfers.find(t => t.id === id);
    setMomoTransfers(prev => prev.filter(t => t.id !== id));
    try { await momoTransferApi.remove(id); return true; } catch (err) {
      if (prev) setMomoTransfers(list => [prev, ...list]);
      const code = (err as { code?: string })?.code;
      if (code === 'MANAGER_REQUIRED') {
        triggerToast('Only a manager can delete a money move — sign in with a manager PIN', 'error', {
          label: 'Sign in',
          onClick: () => { setStaffVerifyError(null); setShowStaffSwitcher(true); },
        });
      } else {
        triggerToast('Failed to delete transfer', 'error');
      }
      return false;
    }
  };

  const handleRepeatLastSale = () => {
    if (sales.length === 0) return;
    const lastSale = sales[0];
    const itemsToLoad: SaleItem[] = lastSale.items.map(item => {
      const liveProduct = products.find(p => p.id === item.productId);
      const availableStock = liveProduct ? liveProduct.stockQty : 999;
      const finalQty = Math.min(item.qty, availableStock);
      return { ...item, qty: finalQty, lineTotal: finalQty * item.unitPrice };
    }).filter(item => item.qty > 0);
    if (itemsToLoad.length === 0) {
      triggerToast('Could not repeat last sale - all items are currently out of stock!', 'error');
      return;
    }
    setCart(itemsToLoad);
    setActiveTab('sales');
    triggerToast(`Loaded items from previous ${lastSale.orderNumber}`, 'success');
  };

  // Single-category shops (most shops!) only see their own world in Close
  // day: segments come from products + book/production history, with Eatery
  // as a fallback only when there is nothing at all — never a phantom tab.
  const registersSegments = useMemo(() => {
    const cats = new Set<string>();
    products.forEach(p => { if (p.category) cats.add(p.category); });
    creditEats.forEach(e => { if (e.category) cats.add(e.category); });
    productionRegisters.forEach(r => { if (r.category) cats.add(r.category); });
    if (cats.size === 0) cats.add('Eatery');
    return Array.from(cats).sort();
  }, [products, creditEats, productionRegisters]);

  const closeOn = closeOptions(settings.closeOptions, settings.trades, {
    losses: wastageLogs.length > 0,
    plan: productionRegisters.length > 0,
    credit: creditEats.length > 0 || sales.some((s) => s.paymentMethod === 'Credit / Book'),
    bank: momoTransfers.some((m) => m.to === 'bank'),
    float: momoTransfers.some((m) => m.to === 'float'),
    manager: momoTransfers.some((m) => m.to === 'manager'),
  });

  const renderContent = () => {
    switch (activeTab) {
      case 'sales':
        return (
          <ErrorBoundary key="sales">
          {/* Selling comes first on a phone: once there is something to sell, the
              briefing and setup cards move under the products. They used to push
              the first product a full screen and a half down. */}
          <div className="flex flex-col">
          {sales.length === 0 && products.length > 0 && cart.length === 0 && (
            <p className="mb-3 rounded-2xl border border-gold-brand/40 bg-gold-brand/5 px-4 py-3 text-sm font-bold text-white">
              {settings.language === 'luganda' ? 'Koona + ku kintu kasitoma ky’agula.' : 'Tap + on what the customer is buying.'}
            </p>
          )}
          <div className={products.length > 0 ? 'order-last' : ''}>
          {isOn(settings.features, 'briefing') && sales.length > 0 && (
            <MorningBrief lang={settings.language} sales={sales} products={products} creditEats={creditEats} pendingCount={pendingCount} lastSyncedAt={lastSyncedAt}
              formatCurrency={formatCurrency} onNavigate={(t) => setActiveTab(t)} onSync={handleForceSync}
              dailyGoal={settings.dailyGoalNum} dailyGoalRevenue={settings.dailyGoalRevenue} expenses={expenses} momoTransfers={momoTransfers} eodCapital={settings.eodCapital}
              managerView={isManager || !staffConfigured} sellerName={activeStaff?.name || staffName} creditPayments={creditPayments} />
          )}
          {isManager && isOn(settings.features, 'setupChecklist') && !setupDismissed && sales.length > 0 && (() => {
            const installed = typeof window !== 'undefined' && (
              window.matchMedia('(display-mode: standalone)').matches ||
              (window.navigator as unknown as { standalone?: boolean }).standalone === true
            );
            // Slim carousel: one current step + Next, so setup never eats the
            // sell screen.
            const steps = [
              { key: 'stock', label: 'Add your first products', done: products.length > 0, act: () => setActiveTab('inventory') },
              { key: 'sale', label: 'Make your first sale', done: sales.length > 0 },
              { key: 'pin', label: 'Set a rescue PIN', done: !!settings.hasPin, act: () => setIsSettingsOpen(true) },
            ];
            const laterSteps = [
              { key: 'name', label: 'Name your shop', done: !!settings.shopName && settings.shopName !== 'My Shop', act: () => setIsSettingsOpen(true) },
              { key: 'install', label: installed ? 'App installed' : 'Install the app', done: installed, act: canInstall ? () => { void install(); } : undefined },
            ];
            const allSteps = [...steps, ...laterSteps];
            const doneCount = allSteps.filter(s => s.done).length;
            if (doneCount >= allSteps.length) return null;
            return (
              <div className="boss-card p-4 rounded-2xl border border-gold-brand/30 mb-4">
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="text-xs font-black text-white uppercase tracking-widest font-display">Get set up {doneCount}/{allSteps.length}</h3>
                  <button onClick={() => { try { localStorage.setItem('boss_pos_setup_done', '1'); } catch {} setSetupDismissed(true); }}
                    aria-label="Dismiss setup checklist"
                    className="p-1 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden mb-3">
                  <div className="h-full bg-gold-brand transition-all" style={{ width: `${Math.round((doneCount / allSteps.length) * 100)}%` }} />
                </div>
                <div className="space-y-1.5">
                  {(() => {
                    const pool = steps.filter(s => !s.done);
                    const focusList = pool.length > 0 ? pool : laterSteps.filter(s => !s.done);
                    if (focusList.length === 0) return null;
                    const focus = focusList[setupIdx % focusList.length];
                    const next = focusList[(setupIdx + 1) % focusList.length];
                    return (
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-black bg-[#0A0A0A] text-zinc-500 border border-white/10">•</span>
                        <span className="flex-1 min-w-0 text-xs font-bold text-zinc-100 leading-snug">{focus.label}</span>
                        {focus.act && (
                          <button onClick={focus.act}
                            className="h-8 px-3 bg-gold-brand/10 border border-gold-brand/40 text-gold-brand rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-gold-brand/20 transition-all cursor-pointer shrink-0">
                            Go
                          </button>
                        )}
                        {focusList.length > 1 && (
                          <button onClick={() => setSetupIdx(i => i + 1)}
                            title={`Next: ${next.label}`} aria-label={`Next setup step: ${next.label}`}
                            className="w-8 h-8 rounded-lg bg-[#0A0A0A] border border-white/10 text-zinc-400 hover:text-gold-brand hover:border-gold-brand/40 flex items-center justify-center shrink-0 transition-all cursor-pointer">
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  <details className="pt-1">
                    <summary className="text-[10px] font-black text-zinc-500 uppercase tracking-widest cursor-pointer hover:text-zinc-300 touch-target">
                      Later ({laterSteps.filter(s => s.done).length}/{laterSteps.length})
                    </summary>
                    <div className="space-y-1.5 pt-1.5">
                      {laterSteps.map(s => (
                        <div key={s.key} className="flex items-center gap-2">
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-black ${
                            s.done ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-600/40' : 'bg-[#0A0A0A] text-zinc-500 border border-white/10'
                          }`}>{s.done ? '✓' : '•'}</span>
                          <span className={`flex-1 min-w-0 text-xs font-bold uppercase tracking-wider truncate ${s.done ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>{s.label}</span>
                          {!s.done && s.act && (
                            <button onClick={s.act}
                              className="h-8 px-3 bg-gold-brand/10 border border-gold-brand/40 text-gold-brand rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-gold-brand/20 transition-all cursor-pointer shrink-0">
                              Go
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                </div>
              </div>
            );
          })()}
          </div>
          <Sales 
            creditPayments={creditPayments}
            products={products} onAddSale={handleAddSale}
            onUpdateProduct={handleUpdateProduct}
            formatCurrency={formatCurrency} cart={cart} setCart={setCart}
            triggerToast={triggerToast} settings={settings}
            onAddExpense={handleAddExpense} expenseCategories={expenseCategories}
            isQuickSale={isQuickSale} setIsQuickSale={setIsQuickSale}
            categories={categories}
            staffName={activeStaff?.name || staffName} setStaffName={setStaffName}
            onSaveCustomProduct={handleSaveCustomProduct}
             staffConfigured={staffConfigured} onOpenStaffSwitcher={handleSwitchStaff}
             tillBranch={tillBranch}
             draftScope={draftScope}
             cartDraftReady={cartDraftReady}
             productionRegisters={productionRegisters}
            onAddProduction={handleAddProduction} onDeleteProduction={handleDeleteProduction}
            salesHistory={sales} wastageLogs={wastageLogs}
            onUndoSale={handleUndoSale}
            hideProfit={staffConfigured && !isManager}
            onGoToStock={() => setActiveTab('inventory')}
            onGoClose={() => setActiveTab('registers')}
            creditEats={creditEats}

            ingredientBudgetToday={ingredientBudgetToday}
            onRecordIngredientTopUp={handleIngredientTopUp}
            hideMoney={!!settings.blindClose && !isManager}
            simple={isSimpleNav}
            onRequirePin={(msg) => requirePin(msg, true)}
            canEditPrices={isManager}
            onRequestManagerSignIn={() => { setStaffVerifyError(null); setShowStaffSwitcher(true); }}
            showTradeQuestion={!tradesAsked}
            availableDepartments={departmentKeys}
            onSaveTrades={(trades) => {
              setTradesAsked(true);
              try { localStorage.setItem('boss_pos_trades_asked', '1'); } catch {}
              setSettings(prev => ({ ...prev, trades }));
              triggerToast('Till set up for your shop', 'success');
            }}
            onDismissTradeQuestion={() => {
              setTradesAsked(true);
              try { localStorage.setItem('boss_pos_trades_asked', '1'); } catch {}
            }}
            customers={customers}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
          />
          </div>
          </ErrorBoundary>
        );
      case 'inventory':
        return (
          <ErrorBoundary key="inventory">
          <Suspense fallback={<div className="flex items-center justify-center min-h-[50vh]"><div className="w-8 h-8 border-2 border-gold-brand border-t-transparent rounded-full animate-spin" /></div>}>
          <Inventory 
            products={products} suppliers={suppliers} supplierPrices={supplierPrices}
            sales={sales}
            shopName={settings.shopName}
            categories={categories}
            onAddProduct={handleAddProduct} onUpdateProduct={handleUpdateProduct}
            onDeleteProduct={handleDeleteProduct}
            onUpsertQuote={handleUpsertQuote} onDeleteQuote={handleDeleteQuote}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onAddExpense={handleAddExpense}
            formatCurrency={formatCurrency} triggerToast={triggerToast}
            hideCost={staffConfigured && !isManager}
          />
          </Suspense>
          </ErrorBoundary>
        );
      case 'expenses':
        return (
          <ErrorBoundary key="expenses">
          <Suspense fallback={<div className="flex items-center justify-center min-h-[50vh]"><div className="w-8 h-8 border-2 border-gold-brand border-t-transparent rounded-full animate-spin" /></div>}>
          <Expenses 
            expenses={expenses} expenseCategories={expenseCategories}
            products={products}
            onAddExpense={handleAddExpense} onDeleteExpense={handleDeleteExpense}
            onFixMany={isManager ? () => setBulkKind('expenses') : undefined}
            onAddExpenseCategory={handleAddExpenseCategory}
            onUpdateExpenseCategory={handleUpdateExpenseCategory}
            onDeleteExpenseCategory={handleDeleteExpenseCategory}
            onUpdateProduct={handleUpdateProduct}
            formatCurrency={formatCurrency} triggerToast={triggerToast}
            lang={settings.language}
          />
          </Suspense>
          </ErrorBoundary>
        );
      case 'registers':
        return (
          <ErrorBoundary key="registers">
          <Suspense fallback={<div className="flex items-center justify-center min-h-[50vh]"><div className="w-8 h-8 border-2 border-gold-brand border-t-transparent rounded-full animate-spin" /></div>}>
          <CategoryRegister
            phoneFor={phoneFor}
            closeOn={closeOn}
            segments={registersSegments}
            salesOpen={tabOpen('analytics')}
            products={products}
            sales={sales}
            expenses={expenses}
            creditEats={creditEats}
            creditPayments={creditPayments}
            onPayCredit={handlePayCredit}
            productionRegisters={productionRegisters}
            wastageLogs={wastageLogs}
            momoTransfers={momoTransfers}
            onAddCreditEat={handleAddCreditEat}
            onPayCreditEat={handlePayCreditEat}
            onAddWastage={handleAddWastage}
            onDeleteWastage={handleDeleteWastage}
            onAddMomoTransfer={handleAddMomoTransfer}
            onDeleteMomoTransfer={handleDeleteMomoTransfer}
            staffName={staffName || undefined}
            shopName={settings.shopName}
            ownerName={settings.ownerName || ''}
            staff={staffList}
            eodCapital={settings.eodCapital}
            onSetEodCapital={(cat, value) => setSettings(prev => ({ ...prev, eodCapital: { ...(prev.eodCapital || {}), [cat]: value } }))}
            formatCurrency={formatCurrency} triggerToast={triggerToast}
            onBack={() => setActiveTab('analytics')}
            onReopenDay={handleReopenDay}
            creditBookName={settings.creditBookName || 'Credit book'}
            closeSummaryError={closeSummaryError}
            canManageMoneyOut={isManager}
            cashierHandover={!!settings.cashierHandover}
            onRequestManagerSignIn={() => { setStaffVerifyError(null); setShowStaffSwitcher(true); }}
            moneyOutBlocked={moneyOutBlocked}
            onCloseDayFinished={handleCloseDayFinished}
            onShareCloseSummary={handleShareCloseSummary}
            onCommitProductionPlan={handleCommitProductionPlan}
            branch={tillBranch}
            ownerPhone={settings.ownerPhone || ''}
            closeSummaryAuto={settings.closeSummaryAuto !== false}
            lang={settings.language}
            onPrintClose={() => printDailyClose(todayLocalKey(), sales, expenses, products, staffConfigured && !isManager)}
            onSendClose={() => {
              const url = supplierWhatsAppUrl(settings.ownerPhone, buildCloseSummary(settings.shopName, closeTotals(todayLocalKey(), sales, expenses, creditPayments, creditEats), activeStaff?.name || staffName || undefined, staffConfigured && !isManager));
              if (!url) { triggerToast('Enter a valid owner number first', 'error'); return; }
              window.open(url, '_blank', 'noopener');
            }}
            features={settings.features}
            pastClose={isPastClose(settings)}
            blind={!!settings.blindClose && !isManager}
            hideCost={staffConfigured && !isManager}
            notifyOwner={settings.closeNotifyOwner !== false}
          />
          </Suspense>
          </ErrorBoundary>
        );
      case 'analytics':
        return (
          <ErrorBoundary key="analytics">
          <Suspense fallback={<div className="flex items-center justify-center min-h-[50vh]"><div className="w-8 h-8 border-2 border-gold-brand border-t-transparent rounded-full animate-spin" /></div>}>
          <Analytics 
            onFixMany={isManager ? () => setBulkKind('sales') : undefined}
            phoneFor={phoneFor}
            sales={sales} expenses={expenses} products={products}
            suppliers={suppliers} supplierPrices={supplierPrices}
            creditPayments={creditPayments}
            eodCapital={settings.eodCapital}
            creditEats={creditEats}
            onPayCreditEat={handlePayCreditEat}
            onAddCreditEat={handleAddCreditEat}
            creditBookName={settings.creditBookName || 'Credit book'}
            lang={settings.language}
            debtAreas={registersSegments}
            momoTransfers={momoTransfers}
            customers={customers}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            expenseCategories={expenseCategories}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            onAddExpenseCategory={handleAddExpenseCategory}
            onUpdateExpenseCategory={handleUpdateExpenseCategory}
            onDeleteExpenseCategory={handleDeleteExpenseCategory}
            onAddSupplier={handleAddSupplier} onUpdateSupplier={handleUpdateSupplier}
            onUpdateProduct={handleUpdateProduct}
            onDeleteSupplier={handleDeleteSupplier}
            onPayCredit={handlePayCredit}
            formatCurrency={formatCurrency} triggerToast={triggerToast}
            showSuppliers={showSuppliers} setShowSuppliers={setShowSuppliers}
            onNavigate={(tab) => setActiveTab(tab)}
            onRepeatLastSale={handleRepeatLastSale} onRefundSale={handleRefundSale}
            onReturnItems={handleReturnItems}
            onVoidSale={handleVoidSale}
            settings={settings}
            isManager={isManager}
            staffName={activeStaff?.name || staffName}
            onSalesChanged={() => { fetchAllData().catch(() => {}); }}
          />
          </Suspense>
          </ErrorBoundary>
        );
      default:
        return (
          <ErrorBoundary key="sales-fallback">
          <Sales 
            creditPayments={creditPayments}
            products={products} onAddSale={handleAddSale}
            onUpdateProduct={handleUpdateProduct}
            formatCurrency={formatCurrency} cart={cart} setCart={setCart}
            triggerToast={triggerToast} settings={settings}
            onAddExpense={handleAddExpense} expenseCategories={expenseCategories}
            isQuickSale={isQuickSale} setIsQuickSale={setIsQuickSale}
            categories={categories}
            staffName={activeStaff?.name || staffName} setStaffName={setStaffName}
            onSaveCustomProduct={handleSaveCustomProduct}
             staffConfigured={staffConfigured} onOpenStaffSwitcher={handleSwitchStaff}
             tillBranch={tillBranch}
             draftScope={draftScope}
             cartDraftReady={cartDraftReady}
             productionRegisters={productionRegisters}
            onAddProduction={handleAddProduction} onDeleteProduction={handleDeleteProduction}
            salesHistory={sales} wastageLogs={wastageLogs}
            onUndoSale={handleUndoSale}
            hideProfit={staffConfigured && !isManager}
            onGoToStock={() => setActiveTab('inventory')}
            onGoClose={() => setActiveTab('registers')}
            creditEats={creditEats}
            ingredientBudgetToday={ingredientBudgetToday}
            onRecordIngredientTopUp={handleIngredientTopUp}
            hideMoney={!!settings.blindClose && !isManager}
            simple={isSimpleNav}
            onRequirePin={(msg) => requirePin(msg, true)}
            canEditPrices={isManager}
            onRequestManagerSignIn={() => { setStaffVerifyError(null); setShowStaffSwitcher(true); }}
            customers={customers}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
          />
          </ErrorBoundary>
        );
    }
  };

  const handleRetry = () => window.location.reload();

  // Hidden super-agent console: not linked anywhere in the till UI, needs
  // the server SUPER_ADMIN_SECRET. Bypasses the till lock on purpose.
  // Marketer portal shares the bypass: <url>#marketer-BOSS-XXXX (code is secret).
  if (typeof window !== 'undefined' && (window.location.hash === '#admin' || window.location.hash.startsWith('#marketer-'))) {
    return <AdminDashboard />;
  }

  if (authState === 'locked') {
    return <PinGate onUnlock={handleUnlock} shopName={settings.shopName}
      stickyName={activeStaff?.name || staffName || sellerToday?.name || null}
      candidates={unlockCandidates} onPickPerson={handleUnlockPickPerson} />;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#0A0A0A]">
        <div className="text-center">
          {apiError ? (
            <>
              <div className="w-16 h-16 rounded-full bg-rose-950/30 border border-rose-500/30 flex items-center justify-center mx-auto mb-4">
                <span className="text-3xl">!</span>
              </div>
              <p className="text-sm font-black text-rose-400 uppercase tracking-widest mb-2">Connection Error</p>
              <p className="text-xs text-zinc-500 mb-4 max-w-xs">Could not reach the server. Check your connection and try again.</p>
              <button onClick={handleRetry}
                className="px-6 h-11 bg-gold-brand text-black font-black uppercase tracking-widest text-xs rounded-xl hover:opacity-90 transition-all">
                Retry
              </button>
            </>
          ) : (
            <>
              <div className="w-12 h-12 border-4 border-gold-brand/20 border-t-gold-brand rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Loading...</p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div 
      className={`flex flex-col min-h-screen pb-24 text-zinc-100 bg-[#0A0A0A] relative ${theme === 'dark' ? 'dark-theme' : ''}`}
      style={{
        '--color-gold-brand': THEME_MAP.get(settings.themeId)?.brand ?? '#ffcc00',
        '--color-gold-medium': THEME_MAP.get(settings.themeId)?.medium ?? '#f1c100',
        '--color-gold-light': THEME_MAP.get(settings.themeId)?.light ?? '#ffedc3',
      } as Record<string, string>}
    >
      <header className="bg-[#141414] border-b border-white/5 sticky top-0 z-50 flex justify-between items-center gap-2 px-3 sm:px-4 py-2 h-14 w-full overflow-hidden">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 lg:flex-none">
          <h1 className="text-sm md:text-base font-black text-gold-brand uppercase tracking-tighter font-display truncate min-w-0 lg:shrink-0">
            {settings.shopName}
          </h1>
          {SCREEN_TITLES[activeTab] && (
            <span aria-current="page" title={SCREEN_TITLES[activeTab]?.hint} className="text-[10px] font-black uppercase tracking-widest text-zinc-300 bg-white/5 border border-white/10 rounded-full px-2 py-0.5 shrink-0 whitespace-nowrap cursor-help hidden lg:inline-block">
              {SCREEN_TITLES[activeTab].title}
            </span>
          )}
          {settings.vibe && (
            <span className="hidden lg:inline-block text-[8px] bg-gold-brand/10 text-gold-brand font-extrabold px-2 py-0.5 rounded-full uppercase tracking-widest font-sans">
              {settings.vibe}
            </span>
          )}
          {/* This was an 8px digit with the word hidden on phones, so on a
              cheap Android the only sign that sales were still queued was a
              smudge. And the offline banner beside it is driven by
              navigator.onLine, which this app's own comment says "lies on old
              devices" — so the one signal a seller needs was the one that
              could not be trusted. The queue itself is the truth. */}
          {pendingCount > 0 ? (
            <span
              className="bg-amber-950/50 text-amber-300 font-extrabold px-2 py-1 rounded-full uppercase tracking-widest font-sans border border-amber-500/40 text-[10px] leading-none cursor-help"
              title={`${pendingCount} change(s) waiting for the server. They are saved on this phone and will go up on their own.`}
            >
              {pendingCount} waiting<span className="hidden sm:inline"> to send</span>
            </span>
          ) : isOnline === false ? (
            <span className="text-[10px] bg-rose-950/40 text-rose-300 font-extrabold px-2 py-1 rounded-full uppercase tracking-widest font-sans border border-rose-500/30">
              Offline
            </span>
          ) : lastSyncedAt ? (
            <span className="hidden lg:inline-block text-[8px] bg-emerald-950/40 text-emerald-400 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-widest font-sans border border-emerald-500/30" title="Latest server sync time">
              Synced {formatSyncedAgo(lastSyncedAt)}
            </span>
          ) : null}
          {cart.length > 0 && (
            <button onClick={() => setActiveTab('sales')} title="Go to cart"
              aria-label={`Cart total ${formatCurrency(cart.reduce((s, i) => s + i.lineTotal, 0))}. Go to sell screen.`}
              className="hidden lg:inline-block text-[8px] bg-gold-brand/10 text-gold-brand font-extrabold px-2 py-0.5 rounded-full uppercase tracking-widest font-sans border border-gold-brand/30 hover:bg-gold-brand/20 transition-all cursor-pointer tabular-nums">
              Cart • {formatCurrency(cart.reduce((s, i) => s + i.lineTotal, 0))}
            </button>
          )}
          <button onClick={() => { setShowGlobalSearch(true); setGlobalQuery(''); }} aria-label="Search products, customers, sales"
            className="hidden lg:inline-block text-[10px] bg-white/5 text-zinc-400 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-widest font-sans border border-white/10 hover:bg-white/10 hover:text-white transition-all cursor-pointer">
            🔍
          </button>
          <button onClick={() => setShowHelp(true)} aria-label="Help and guide"
            className="hidden lg:inline-block text-[10px] bg-white/5 text-zinc-400 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-widest font-sans border border-white/10 hover:bg-white/10 hover:text-white transition-all cursor-pointer">
            ?
          </button>
          {openTill && (
            <button onClick={() => setIsSettingsOpen(true)}
              title="No PIN is set — anyone can open this till. Tap to set one."
              aria-label="No PIN set — anyone can open this till. Tap to set one."
              className="hidden sm:inline-block text-[10px] bg-rose-950/60 text-rose-300 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-widest font-sans border border-rose-500/40 cursor-pointer">
              No PIN set
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {canInstall && (
            <button onClick={() => { void install(); }}
              className="hidden sm:block h-7 px-2 sm:px-3 bg-gold-brand text-black font-black text-[10px] rounded-lg uppercase tracking-wider hover:opacity-90 transition-all cursor-pointer shrink-0">
              Install<span className="hidden sm:inline"> app</span>
            </button>
          )}
          <button onClick={() => setShowTillCheck(true)}
            title="Check this till — connection, and anything still waiting to save"
            aria-label="Check this till"
            className="hidden lg:flex h-8 w-8 rounded-lg border border-white/10 text-zinc-400 hover:text-gold-brand hover:border-gold-brand/40 items-center justify-center shrink-0 cursor-pointer">
            <Wrench className="w-4 h-4" />
          </button>
          {/* Phones and tablets: initials open one menu (seller, search, settings) so the
              shop name has room. */}
          <button type="button" onClick={() => setShowPhoneMenu((v) => !v)} aria-haspopup="menu" aria-expanded={showPhoneMenu}
            aria-label={`Menu. ${activeStaff ? `${activeStaff.name}, ${isManager ? 'manager' : 'cashier'}` : staffName || 'no seller signed in'}`}
            className="lg:hidden flex items-center gap-1.5 min-h-10 px-2.5 bg-[#0A0A0A] border border-white/5 rounded-xl text-xs font-black uppercase text-zinc-200 shrink-0 cursor-pointer">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeStaff ? 'bg-emerald-400' : 'bg-amber-500'}`} />
            {(activeStaff?.name || staffName || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('')}
            {staffConfigured && (
              <span className={`text-[8px] ${isManager ? 'text-emerald-400' : activeStaff ? 'text-zinc-500' : 'text-amber-400'}`}>
                {isManager ? 'MGR' : activeStaff ? 'CSH' : 'TILL'}
              </span>
            )}
            <ChevronDown className="w-3 h-3 text-zinc-500" />
          </button>
          <button onClick={handleSwitchStaff}
            title={staffConfigured
              ? `Signed in as ${activeStaff?.name || 'nobody'} · ${isManager ? 'Manager — money out, voids, prices' : activeStaff ? 'Cashier — selling only' : 'Till PIN only — manager actions need a manager staff PIN'}`
              : 'Who is selling'}
            aria-label={staffConfigured
              ? `Switch seller. Currently ${activeStaff ? `${activeStaff.name}, ${isManager ? 'manager' : 'cashier'}` : 'till PIN only, no seller signed in'}`
              : 'Set seller name'}
            className="hidden lg:flex items-center gap-1.5 h-7 px-2 sm:px-2.5 bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 rounded-lg text-[10px] font-black uppercase tracking-wider text-zinc-300 hover:text-gold-brand transition-all cursor-pointer min-w-0">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeStaff ? 'bg-emerald-400' : 'bg-amber-500'}`} />
            <span className="max-w-[56px] min-[400px]:max-w-[90px] sm:max-w-[120px] truncate">{activeStaff?.name || staffName || 'Till only'}</span>
            {/* Who this phone is signed in as, in words. "Till only" is the one
                people misread as a manager, so it is spelled out, not hidden. */}
            {staffConfigured && (
              <span className={`text-[8px] shrink-0 ${isManager ? 'text-emerald-400' : activeStaff ? 'text-zinc-500' : 'text-amber-400'}`}>
                {isManager ? 'MGR' : activeStaff ? 'CSH' : 'TILL'}
              </span>
            )}
          </button>
          <NotificationsBell onNavigate={(t) => setActiveTab(t)} />
          {isManager && (
            <button onClick={() => { refreshCloseSummaries(); setShowSummaryInbox(true); }}
              className={`relative min-h-10 min-w-10 items-center justify-center bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 text-zinc-400 hover:text-gold-brand rounded-xl transition-all cursor-pointer shrink-0 ${unreadSummaries.length > 0 ? 'flex' : 'hidden lg:flex'}`}
              title={unreadSummaries.length > 0 ? `${unreadSummaries.length} unread close ${unreadSummaries.length === 1 ? 'summary' : 'summaries'}` : 'Close summaries'}
              aria-label={unreadSummaries.length > 0 ? `Close summaries, ${unreadSummaries.length} unread` : 'Close summaries'}>
              <Mail className="w-4 h-4" />
              {unreadSummaries.length > 0 && (
                <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 bg-gold-brand text-black text-[9px] font-black min-w-4 h-4 px-1 rounded-full flex items-center justify-center border border-[#0F0F0F]">
                  {unreadSummaries.length > 9 ? '9+' : unreadSummaries.length}
                </span>
              )}
            </button>
          )}
          <button onClick={() => {
            const next = theme === 'light' ? 'dark' : 'light';
            setTheme(next);
            try { localStorage.setItem(THEME_KEY, next); } catch {}
          }} className="hidden lg:block p-1.5 bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 text-zinc-400 hover:text-gold-brand rounded-xl transition-all cursor-pointer shrink-0" title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} aria-label="Toggle dark mode">
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button onClick={() => setIsSettingsOpen(true)} aria-label="Settings" className="hidden lg:flex min-h-10 min-w-10 items-center justify-center bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 text-zinc-400 hover:text-gold-brand rounded-xl transition-all cursor-pointer shrink-0" title="Settings" id="settings-gear-btn">
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>
      {showPhoneMenu && (
        <div className="lg:hidden fixed inset-0 z-[60]" onClick={() => setShowPhoneMenu(false)}>
          <div role="menu" className="absolute right-3 top-14 w-56 bg-[#141414] border border-white/10 rounded-2xl p-1.5 shadow-2xl">
            <p className="px-3 py-2 text-xs font-bold text-zinc-400 break-words">{activeStaff?.name || staffName || 'No seller signed in'}</p>
            {[
              { label: staffConfigured ? 'Switch seller' : 'Set seller name', act: () => { void handleSwitchStaff(); } },
              { label: 'Search', act: () => { setShowGlobalSearch(true); setGlobalQuery(''); } },
              { label: 'Settings', act: () => setIsSettingsOpen(true) },
            ].map((item) => (
              <button key={item.label} role="menuitem" type="button" onClick={item.act} className="w-full h-11 px-3 text-left text-sm font-bold text-white rounded-xl hover:bg-white/5 cursor-pointer">{item.label}</button>
            ))}
          </div>
        </div>
      )}

      <main className="flex-1 px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))] max-w-7xl mx-auto w-full">
        <CloseReminderBar
          hours={settings}
          leadMinutes={settings.closeReminderLeadMin}
          soundOn={settings.closeReminderSound !== false}
          onStartClose={() => setActiveTab('registers')}
          onDismiss={() => {}}
        />
        {pendingHandoffs.length > 0 && (
          <HandoverPrompt
            pending={pendingHandoffs}
            summary={handoffSummary}
            currentStaffName={activeStaff?.name || staffName}
            formatCurrency={formatCurrency}
            onConfirm={confirmHandoff}
            onDismiss={() => {}}
          />
        )}
        {showSummaryInbox && (
          <CloseSummaryInbox
            summaries={closeSummaries}
            formatCurrency={formatCurrency}
            triggerToast={triggerToast}
            onRead={handleReadCloseSummary}
            onShare={handleShareCloseSummary}
            onClose={() => {
              markSummariesSeen(closeSummaries.map(s => s.id));
              setShowSummaryInbox(false);
              refreshCloseSummaries();
            }}
          />
        )}
        {!isOnline && (
          <div role="status" className="rounded-2xl border border-amber-500/30 bg-amber-950/25 px-4 py-3 mb-4 flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" aria-hidden="true" />
            <p className="text-xs font-bold text-amber-200 leading-snug">
              You're offline — keep selling.
              {pendingCount > 0
                ? ` ${pendingCount} change${pendingCount !== 1 ? 's' : ''} will sync when you're back.`
                : " Everything syncs when you're back."}
            </p>
          </div>
        )}
        {renderContent()}
        {!installDismissed && activeTab === 'sales' && sales.length > 0 && <InstallApp onClose={dismissInstall} />}
      </main>

      {updateAvailable && (
        <div className="fixed top-0 inset-x-0 z-[70] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-2 bg-gold-brand text-black shadow-lg">
          <span className="text-xs font-black uppercase tracking-wider truncate">
            New version available{updateServerShort ? ` (${updateServerShort})` : ''} — tap to upgrade
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={handleCheckUpdate} disabled={updatingApp}
              className="h-8 px-3 bg-black/15 rounded-lg text-[10px] font-black uppercase tracking-wider disabled:opacity-60">
              {updatingApp ? 'Upgrading…' : 'Upgrade now'}
            </button>
            <button onClick={() => setUpdateAvailable(false)} aria-label="Dismiss update notice"
              className="h-8 w-8 grid place-items-center rounded-lg bg-black/15 text-xs font-black">
              ×
            </button>
          </div>
        </div>
      )}

      {/* Bottom nav sits at z-40 (below every modal/sheet/backdrop) so no
          form footer can ever hide behind it. Page content has no z-index,
          so the nav still floats above scrolling content.
          Simple mode (#25): beginners get Sell / Money / More. Stock,
          Spending, Sales and Close day live under Money/More until the shop
          has made 20 sales. */}
      {isSimpleNav ? (
      <nav id="bottom-nav" aria-label="Simple menu" className="fixed bottom-0 inset-x-0 w-full z-40 flex justify-around items-center h-[calc(4rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-[#141414] border-t border-white/5 shadow-[0_-4px_20px_rgba(0,0,0,0.5)]">
        <button onClick={() => { setActiveTab('sales'); setShowMore(false); }} aria-label={t(settings.language, 'sell')} className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${activeTab === 'sales' ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`} aria-current={activeTab === "sales" ? "page" : undefined} id="sales-nav-btn">
          <div className="relative">
            <ShoppingCart className="w-5 h-5 mb-1" />
            {cart.length > 0 && (
              <span className="absolute -top-1.5 -right-2 bg-gold-brand text-black text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-[#0F0F0F]">
                {cart.reduce((sum, item) => sum + item.qty, 0)}
              </span>
            )}
          </div>
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, 'sell')}</span>
        </button>
        <button onClick={() => { setActiveTab(isManager ? 'analytics' : 'expenses'); setShowMore(false); }} aria-label={isManager ? 'Money' : 'Spend'}
          className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${activeTab === 'analytics' || activeTab === 'expenses' ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`}
          aria-current={activeTab === 'analytics' || activeTab === 'expenses' ? 'page' : undefined} id="money-nav-btn">
          <Wallet className="w-5 h-5 mb-1" />
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, isManager ? 'money' : 'spend')}</span>
        </button>
        <button onClick={() => setShowMore(true)} aria-label="More options" aria-expanded={showMore}
          className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${showMore || (activeTab !== 'sales' && activeTab !== 'analytics' && activeTab !== 'expenses') ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`} id="more-nav-btn">
          <Ellipsis className="w-5 h-5 mb-1" />
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, 'more')}</span>
        </button>
      </nav>
      ) : (
      <nav id="bottom-nav" className="fixed bottom-0 inset-x-0 w-full z-40 flex justify-around items-center h-[calc(4rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-[#141414] border-t border-white/5 shadow-[0_-4px_20px_rgba(0,0,0,0.5)]">
        <button onClick={() => setActiveTab('sales')} aria-label={t(settings.language, 'sell')} className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${activeTab === 'sales' ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`} aria-current={activeTab === "sales" ? "page" : undefined} id="sales-nav-btn">
          <div className="relative">
            <ShoppingCart className="w-5 h-5 mb-1" />
            {cart.length > 0 && (
              <span className="absolute -top-1.5 -right-2 bg-gold-brand text-black text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-[#0F0F0F]">
                {cart.reduce((sum, item) => sum + item.qty, 0)}
              </span>
            )}
          </div>
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, 'sell')}</span>
        </button>
        {tabOpen('inventory') && (
        <button onClick={() => setActiveTab('inventory')} aria-label={t(settings.language, 'stock')} className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${activeTab === 'inventory' ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`} aria-current={activeTab === "inventory" ? "page" : undefined} id="inventory-nav-btn">
          <Package className="w-5 h-5 mb-1" />
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, 'stock')}</span>
        </button>
        )}
        <button onClick={() => { setActiveTab('expenses'); }} aria-label={t(settings.language, 'spend')} className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${activeTab === 'expenses' ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`} aria-current={activeTab === "expenses" ? "page" : undefined} id="expenses-nav-btn">
          <Wallet className="w-5 h-5 mb-1" />
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, 'spend')}</span>
        </button>
        {tabOpen('analytics') && (
        <button onClick={() => { setActiveTab('analytics'); setShowSuppliers(false); }} aria-label={t(settings.language, 'salesTab')} className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${activeTab === 'analytics' ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`} aria-current={activeTab === "analytics" ? "page" : undefined} id="analytics-nav-btn">
          <ReceiptText className="w-5 h-5 mb-1" />
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, 'salesTab')}</span>
        </button>
        )}
        {/* Close day follows the manager's cashier doors — blind hides totals. */}
        {tabOpen('registers') && (
        <button onClick={() => setActiveTab('registers')} aria-label={t(settings.language, 'closeDay')} className={`flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 select-none transition-all active:scale-95 ${activeTab === 'registers' ? 'text-gold-brand font-black' : 'text-zinc-500 hover:text-zinc-300'}`} aria-current={activeTab === "registers" ? "page" : undefined} id="registers-nav-btn">
          <LayoutGrid className="w-5 h-5 mb-1" />
          <span className="max-w-full truncate text-[11px] sm:text-xs font-bold uppercase sm:tracking-wider">{t(settings.language, 'closeDay')}</span>
        </button>
        )}
      </nav>
      )}

      {/* More sheet (simple mode): Stock / Spending / Reports / Close day. */}
      {isSimpleNav && showMore && (
        <div className="fixed inset-0 z-[80] flex flex-col" role="dialog" aria-label="More options">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowMore(false)} />
          <div className="relative mt-auto bg-[#141414] border-t border-zinc-800 rounded-t-3xl max-h-[80vh] flex flex-col shadow-2xl animate-slide-up">
            <div className="flex justify-center pt-2 pb-1">
              <div className="w-10 h-1 rounded-full bg-zinc-700" />
            </div>
            <div className="flex items-center justify-between px-5 pb-3 border-b border-white/5">
              <h3 className="text-sm font-black text-white uppercase tracking-wider">{t(settings.language, 'more')}</h3>
              <button onClick={() => setShowMore(false)} aria-label="Close more options"
                className="p-1 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 transition-all cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-2">
              {tabOpen('inventory') && (
              <button onClick={() => { setActiveTab('inventory'); setShowMore(false); }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl border border-white/5 bg-[#0A0A0A] hover:border-gold-brand/40 text-left active:scale-[0.98] transition-all cursor-pointer min-h-[60px]">
                <Package className="w-5 h-5 text-gold-brand shrink-0" />
                <span><span className="block text-sm font-bold text-white">{t(settings.language, 'stock')}</span>
                <span className="block text-[11px] text-zinc-500 font-bold">Add products, check what's left</span></span>
              </button>
              )}
              <button onClick={() => { setActiveTab('expenses'); setShowMore(false); }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl border border-white/5 bg-[#0A0A0A] hover:border-gold-brand/40 text-left active:scale-[0.98] transition-all cursor-pointer min-h-[60px]">
                <Wallet className="w-5 h-5 text-gold-brand shrink-0" />
                <span><span className="block text-sm font-bold text-white">{t(settings.language, 'spend')}</span>
                <span className="block text-[11px] text-zinc-500 font-bold">Log what the shop spends</span></span>
              </button>
              {tabOpen('analytics') && !isManager && (
              <button onClick={() => { setActiveTab('analytics'); setShowSuppliers(false); setShowMore(false); }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl border border-white/5 bg-[#0A0A0A] hover:border-gold-brand/40 text-left active:scale-[0.98] transition-all cursor-pointer min-h-[60px]">
                <TrendingUp className="w-5 h-5 text-gold-brand shrink-0" />
                <span><span className="block text-sm font-bold text-white">{t(settings.language, 'salesTab')}</span>
                <span className="block text-[11px] text-zinc-500 font-bold">Today's summary and past sales</span></span>
              </button>
              )}
              {tabOpen('registers') && (
              <button onClick={() => { setActiveTab('registers'); setShowMore(false); }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl border border-white/5 bg-[#0A0A0A] hover:border-gold-brand/40 text-left active:scale-[0.98] transition-all cursor-pointer min-h-[60px]">
                <LayoutGrid className="w-5 h-5 text-gold-brand shrink-0" />
                <span><span className="block text-sm font-bold text-white">{t(settings.language, 'closeDay')}</span>
                <span className="block text-[11px] text-zinc-500 font-bold">Count today's money, finish the books</span></span>
              </button>
              )}
              <button onClick={() => { setIsSettingsOpen(true); setShowMore(false); }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl border border-white/5 bg-[#0A0A0A] hover:border-gold-brand/40 text-left active:scale-[0.98] transition-all cursor-pointer min-h-[60px]">
                <Settings className="w-5 h-5 text-gold-brand shrink-0" />
                <span><span className="block text-sm font-bold text-white">{t(settings.language, 'settings')}</span>
                <span className="block text-[11px] text-zinc-500 font-bold">Shop name, PIN, app options</span></span>
              </button>
              {!settings.menuMode && (
              <button onClick={() => setNav('full')}
                className="w-full p-4 rounded-2xl border border-gold-brand/30 bg-gold-brand/5 text-gold-brand text-xs font-black uppercase tracking-widest hover:bg-gold-brand/10 active:scale-[0.98] transition-all cursor-pointer min-h-[52px]">
                Show full menu (5 tabs)
              </button>
              )}
            </div>
          </div>
        </div>
      )}

      {bulkKind && (
        <BulkFixModal
          startKind={bulkKind}
          formatCurrency={formatCurrency}
          onMove={handleBulkMove}
          onDelete={handleBulkDelete}
          onClose={() => setBulkKind(null)}
          rows={{
            sales: sales.filter(s => !s.voided && !s.refunded).map(s => ({ id: s.id, timestamp: s.timestamp, amount: s.total, by: s.staffName || '', label: s.items.map(i => `${i.productName} ×${i.qty}`).join(', ') || s.orderNumber })),
            expenses: expenses.map(e => ({ id: e.id, timestamp: e.timestamp, amount: e.amount, by: e.staffName || '', label: e.description })),
          }}
        />
      )}

      {welcoming && authState === 'ready' && (
        <Welcome onDone={(added) => {
          setWelcoming(false);
          fetchAllData().catch(() => {});
          if (added) triggerToast(pick(settings.language, 'Your shop is open. Tap an item to sell it.', 'Edduuka lyo liggule. Koona ku kintu okukitunda.'), 'success');
        }} />
      )}

      {tourVisible && (
        // The guide is non-critical: if it ever throws, it dies silently and
        // the till keeps selling (the per-tab boundary would nuke the screen).
        <ErrorBoundary key="tour" fallback={<></>}>
          <Suspense fallback={null}>
          <FirstSaleTour key={tourSession}
          lang={settings.language}
          onDone={() => setTourVisible(false)}
          onNavigate={(t) => setActiveTab(t)}
          signals={{
            cartCount: cart.reduce((s, i) => s + i.qty, 0),
            hasProducts: products.length > 0,
            salesCount: sales.length,
            activeTab,
          }} />
          </Suspense>
        </ErrorBoundary>
      )}

      {showGlobalSearch && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-start justify-center p-4 pt-16" role="dialog" aria-modal="true" aria-label="Search">
          <div className="bg-[#141414] border border-white/10 rounded-3xl w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200 max-h-[80vh] flex flex-col">
            <div className="p-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <input autoFocus type="text" value={globalQuery} onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Search products, customers, sales…"
                  className="flex-1 h-11 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none"
                  aria-label="Search" />
                <button onClick={() => setShowGlobalSearch(false)} aria-label="Close search"
                  className="p-2 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {globalQuery.trim().length < 2 ? (
                <p className="text-xs text-zinc-500 font-bold uppercase text-center py-8">Type at least 2 characters to search</p>
              ) : (() => {
                const q = globalQuery.trim().toLowerCase();
                const matchedProducts = products.filter(p => p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)).slice(0, 8);
                const matchedCustomers = customers.filter(c => (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q)).slice(0, 5);
                const matchedSales = sales.filter(s => (s.customerName || '').toLowerCase().includes(q) || (s.id || '').toLowerCase().includes(q)).slice(0, 5);
                const hasResults = matchedProducts.length > 0 || matchedCustomers.length > 0 || matchedSales.length > 0;
                if (!hasResults) return <p className="text-xs text-zinc-500 font-bold uppercase text-center py-8">No matches found</p>;
                return (
                  <>
                    {matchedProducts.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-black text-gold-brand uppercase tracking-wider">Products</p>
                        {matchedProducts.map(p => (
                          <button key={p.id} onClick={() => { setActiveTab('inventory'); setShowGlobalSearch(false); }}
                            className="w-full text-left flex items-center gap-3 p-3 rounded-xl bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 active:scale-[0.99] transition-all cursor-pointer min-h-[44px]">
                            <Package className="w-4 h-4 text-gold-brand shrink-0" />
                            <div className="min-w-0 flex-1">
                              <span className="block text-xs font-bold text-white truncate">{p.name}</span>
                              <span className="block text-[10px] text-zinc-500 font-bold">{p.category} • {formatCurrency(p.price)} • {p.stockQty} in stock</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {matchedCustomers.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-black text-gold-brand uppercase tracking-wider">Customers</p>
                        {matchedCustomers.map(c => (
                          <button key={c.id} onClick={() => { setActiveTab('sales'); setShowGlobalSearch(false); }}
                            className="w-full text-left flex items-center gap-3 p-3 rounded-xl bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 active:scale-[0.99] transition-all cursor-pointer min-h-[44px]">
                            <Users className="w-4 h-4 text-gold-brand shrink-0" />
                            <div className="min-w-0 flex-1">
                              <span className="block text-xs font-bold text-white truncate">{c.name}</span>
                              <span className="block text-[10px] text-zinc-500 font-bold">{c.phone || 'No phone'}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {matchedSales.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-black text-gold-brand uppercase tracking-wider">Recent sales</p>
                        {matchedSales.map(s => (
                          <button key={s.id} onClick={() => { setActiveTab('analytics'); setShowGlobalSearch(false); }}
                            className="w-full text-left flex items-center gap-3 p-3 rounded-xl bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 active:scale-[0.99] transition-all cursor-pointer min-h-[44px]">
                            <ReceiptText className="w-4 h-4 text-gold-brand shrink-0" />
                            <div className="min-w-0 flex-1">
                              <span className="block text-xs font-bold text-white truncate">{s.customerName || 'Walk-in'} • {formatCurrency(s.total)}</span>
                              <span className="block text-[10px] text-zinc-500 font-bold">{s.id} • {formatDate(s.timestamp)}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {showHelp && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Help and guide">
          <div className="bg-[#141414] border border-white/10 rounded-3xl w-full max-w-md p-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
            <div className="flex justify-between items-center pb-4 border-b border-white/5 mb-4">
              <h3 className="text-sm font-black text-white uppercase tracking-wider font-display">How to use this till</h3>
              <button onClick={() => setShowHelp(false)} aria-label="Close help"
                className="p-1 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
              <div className="space-y-2">
                <p className="text-xs font-black text-gold-brand uppercase tracking-wider">The 5 main screens</p>
                <div className="space-y-1.5">
                  {[
                    { name: 'Sell', desc: 'Add items to cart, complete the sale. This is where you spend most of your day.' },
                    { name: 'Stock', desc: 'What you have on the shelf. Add products, check quantities, set prices.' },
                    { name: 'Spend', desc: 'Money the shop spent — rent, supplies, wages. Log it so profit is honest.' },
                    { name: 'Sales', desc: 'What you sold and earned today. See your best sellers.' },
                    { name: 'Close day', desc: 'Count the money, check the tray, plan tomorrow. Do this at end of day.' },
                  ].map(s => (
                    <div key={s.name} className="flex gap-3 p-3 rounded-xl bg-[#0A0A0A] border border-white/5">
                      <span className="text-xs font-black text-gold-brand uppercase tracking-wider shrink-0 w-16">{s.name}</span>
                      <span className="text-[11px] text-zinc-400 font-bold leading-snug">{s.desc}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-black text-gold-brand uppercase tracking-wider">Quick tips</p>
                <ul className="space-y-1.5 text-[11px] text-zinc-400 font-bold leading-snug list-disc pl-4">
                  <li>Tap a product to add it to the cart. Tap again to add more.</li>
                  <li>The big gold button finishes the sale.</li>
                  <li>"Save bill" keeps a half-built sale under a name for later.</li>
                  <li>Red numbers mean low stock — restock in the Stock tab.</li>
                  <li>Everything works offline. Sales sync when you're back online.</li>
                  <li>To switch seller, search or open Settings on a phone, tap your initials at the top.</li>
                </ul>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-black text-gold-brand uppercase tracking-wider">Need more help?</p>
                <p className="text-[11px] text-zinc-400 font-bold leading-snug">
                  Settings → "Check this till" shows what's saved and what's waiting to sync.
                  Settings → "Update app" gets the newest version.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {showTillCheck && <TillCheck
        onClose={() => setShowTillCheck(false)}
        creditEats={creditEats}
        creditPayments={creditPayments}
      />}

      {/* Keyed by the message so each notice gets its own full four seconds —
          see Toast.tsx. An error also refuses to be overwritten by a routine
          background report ("Synced 3 offline changes" every three minutes),
          which used to replace the sentence explaining why her money was
          refused, inside its own four seconds. */}
      {toastMessage && <Toast key={toastMessage} message={toastMessage} type={toastType} action={toastAction} onClose={() => { toastMessageRef.current = null; toastTypeRef.current = 'success'; setToastMessage(null); setToastAction(undefined); }} />}

      {showStaffSwitcher && staffConfigured && (
        <StaffSwitcher
          staff={switcherStaff}
          today={sellerToday}
          mandatory={false}
          verifying={staffVerifying}
          error={staffVerifyError}
          onVerify={handleVerifyStaff}
          onClose={() => setShowStaffSwitcher(false)}
        />
      )}
      {staffConfigured && !activeStaff && !sellAsTillSession && (
        <StaffSwitcher
          staff={switcherStaff}
          today={sellerToday}
          mandatory={true}
          verifying={staffVerifying}
          error={staffVerifyError}
          onVerify={handleVerifyStaff}
          onSellAsTill={() => {
            // The explicit choice to be nobody: unlike the rescue door above,
            // this clears the name too, so nothing is attributed afterwards.
            setActiveStaffId(null);
            setStaffToken(null);
            setStaffName('');
            forgetSellerToday();
            setSellerToday(null);
            try {
              localStorage.removeItem('boss_pos_staff_id');
            } catch {}
            setSellAsTillSession(true);
            markUnlocked();
            setAuthState('ready');
            fetchAllData().catch(() => {});
          }}
          onClose={() => {}}
        />
      )}

      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-center justify-center p-4">
          <div className="bg-[#141414] border border-white/10 rounded-3xl w-full max-w-md p-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
            <div className="absolute -right-20 -top-20 w-48 h-48 rounded-full bg-gold-brand/5 blur-3xl pointer-events-none"></div>
            <div className="flex justify-between items-center pb-4 border-b border-white/5 mb-4">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-gold-brand" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider font-display">Settings</h3>
              </div>
              <button onClick={() => setIsSettingsOpen(false)} className="p-1 text-zinc-500 hover:text-white rounded-lg hover:bg-white/5 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            {/* Upkeep tools live behind "More settings"; a waiting update still shows. */}
            {(updateAvailable || showAdvancedSettings || (staffConfigured && !isManager)) && (
            <button onClick={handleCheckUpdate} disabled={updatingApp}
              className="w-full h-10 shrink-0 mb-4 bg-gold-brand/10 border border-gold-brand/30 text-gold-brand rounded-xl text-xs font-black uppercase tracking-wider hover:bg-gold-brand/20 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60">
              <RefreshCw className={`w-4 h-4 ${updatingApp ? 'animate-spin' : ''}`} /> {updatingApp ? 'Checking…' : 'Update app to newest version'}
            </button>
            )}
            <div className="space-y-4 flex-1 min-h-0 overflow-y-auto pr-1">
              {staffConfigured && !isManager ? (
                // Sellers get a limited Settings: accounts are created by a
                // manager, and shop-wide options stay out of reach. Only
                // device-local display choices remain.
                <div className="space-y-3">
                  <div className="rounded-2xl border border-gold-brand/30 bg-gold-brand/5 p-4">
                    <p className="text-xs font-black text-white uppercase tracking-widest">
                      Clocked in as {activeStaff?.name || staffName || 'seller'}
                    </p>
                    <p className="text-[11px] text-zinc-400 font-bold mt-1 leading-snug">
                      Shop settings are managed by a manager. Ask them to change prices, stock, PINs or staff accounts.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Who is selling</label>
                    <button onClick={handleSwitchStaff}
                      className="w-full h-12 bg-[#0A0A0A] border border-white/5 px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none flex items-center justify-between cursor-pointer">
                      <span>{activeStaff?.name || staffName || 'Tap to set seller'}</span>
                      <span className="text-[10px] text-gold-brand font-black uppercase">Switch</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={async () => {
                      const newTheme = theme === 'light' ? 'dark' : 'light';
                      setTheme(newTheme);
                      localStorage.setItem(THEME_KEY, newTheme);
                      if (newTheme === 'dark') {
                        document.documentElement.classList.add('dark');
                      } else {
                        document.documentElement.classList.remove('dark');
                      }
                      document.documentElement.classList.toggle('light-theme', newTheme === 'light');
                    }}
                      className="flex-1 h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-gold-brand/40 transition-all cursor-pointer">
                      {theme === 'light' ? 'Switch to Dark' : 'Switch to Light'}
                    </button>
                    <button onClick={toggleSimpleTill}
                      title="Attendant mode: hides discounts, quotes and parking on this phone"
                      className={`flex-1 h-10 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${simpleTill ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-gold-brand/40'}`}>
                      {simpleTill ? 'Simple: On' : 'Simple: Off'}
                    </button>
                    <button onClick={() => setBigText(v => !v)}
                      title="Bigger text and buttons on this phone, for sunlight and tired eyes. Other tills keep their own size."
                      className={`flex-1 h-10 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${bigText ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-gold-brand/40'}`}>
                      {bigText ? 'Big text: On' : 'Big text: Off'}
                    </button>
                  </div>
                </div>
              ) : (
              <>
              {/* Section doors: seven areas, one open at a time — jump via chips. */}
              {/* Wraps instead of scrolling. Eight doors needed roughly 600px of
                  strip inside a ~320px sheet, so only the first three were ever
                  visible and the rest were cut with no fade, no arrow and no
                  hint that the row moved — the PINs and Data doors were simply
                  invisible unless you happened to try scrolling sideways. */}
              <div className="grid grid-cols-3 gap-2 sm:hidden">
                <button type="button" onClick={() => { setIsSettingsOpen(false); setShowHelp(true); }}
                  className="h-11 rounded-xl border border-white/10 text-xs font-bold text-zinc-300 cursor-pointer">Help</button>
                <button type="button" onClick={() => { setIsSettingsOpen(false); setShowTillCheck(true); }}
                  className="h-11 rounded-xl border border-white/10 text-xs font-bold text-zinc-300 cursor-pointer">Check till</button>
                <button type="button" onClick={() => {
                    const next = theme === 'light' ? 'dark' : 'light';
                    setTheme(next);
                    try { localStorage.setItem(THEME_KEY, next); } catch {}
                  }}
                  className="h-11 rounded-xl border border-white/10 text-xs font-bold text-zinc-300 cursor-pointer">{theme === 'light' ? 'Dark screen' : 'Light screen'}</button>
              </div>
              {/* Search first. Eight doors, and to reach "Blind close" you had
                  to know which door it lived in — which is the whole problem
                  with a menu you have to remember. */}
              <div className="relative">
                <input value={settingsSearch} onChange={e => setSettingsSearch(e.target.value)}
                  placeholder="Find a setting — blind close, PIN, receipt…"
                  aria-label="Search settings"
                  className="w-full h-11 bg-[#0A0A0A] border border-white/10 text-white rounded-xl px-3 pr-9 text-sm font-bold outline-none focus:border-gold-brand" />
                {settingsSearch && (
                  <button onClick={() => setSettingsSearch('')} aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-zinc-500 hover:text-white cursor-pointer">
                    ×
                  </button>
                )}
              </div>
              {settingsResults.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest px-0.5">
                    {settingsResults.length} match{settingsResults.length !== 1 ? 'es' : ''}
                  </p>
                  {settingsResults.map(hit => (
                    <button key={hit.id} onClick={() => { openSettingsSection(hit.door); setSettingsSearch(''); }}
                      className="w-full text-left rounded-xl border border-white/10 bg-[#0A0A0A] px-3 py-2.5 min-h-[44px] active:scale-[0.99] transition-all cursor-pointer hover:border-gold-brand/40">
                      <span className="block text-xs font-black text-white uppercase tracking-wider">{hit.label}</span>
                      <span className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] text-zinc-500 font-medium leading-snug flex-1">{hit.text}</span>
                        <ScopeChip scope={hit.scope} />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
              <div className="grid grid-cols-3 gap-2">
                {orderedSections.map(s => {
                  if (s.key === 'online' && !isManager) return null;
                  const Icon = SETTINGS_ICONS[s.key] || Store;
                  return (
                    <button key={s.key} onClick={() => openSettingsSection(s.key)}
                      aria-current={settingsSection === s.key ? 'true' : undefined}
                      className={`min-w-0 h-20 px-1.5 flex flex-col items-center justify-center gap-1.5 rounded-xl text-xs font-bold border-2 transition-all active:scale-95 cursor-pointer ${settingsSection === s.key ? 'bg-gold-brand/15 border-gold-brand text-white' : 'bg-[#0A0A0A] border-white/5 text-zinc-300'}`}>
                      <Icon className="w-6 h-6 text-gold-brand" />
                      <span className="truncate max-w-full">{s.label}</span>
                    </button>
                  );
                })}
                {!showAdvancedSettings && settingsSearch.trim().length < 2 && (
                  <button onClick={() => { setShowAdvancedSettings(true); try { localStorage.setItem('boss_pos_show_advanced_settings', '1'); } catch {} }}
                    className="col-span-3 h-11 rounded-xl text-xs font-bold border border-dashed border-white/20 bg-transparent text-zinc-500 hover:text-zinc-300 transition-all active:scale-95 cursor-pointer truncate">
                    More settings
                  </button>
                )}
                {showAdvancedSettings && (
                  <button onClick={() => { setShowAdvancedSettings(false); try { localStorage.setItem('boss_pos_show_advanced_settings', '0'); } catch {} }}
                    className="col-span-3 h-11 rounded-xl text-xs font-bold border border-dashed border-white/20 bg-transparent text-zinc-500 hover:text-zinc-300 transition-all active:scale-95 cursor-pointer truncate">
                    Fewer settings
                  </button>
                )}
              </div>
              )}
              <SettingsSection id="set-shop" icon={Store} title="Shop" hint="Name, type, language, hours, branches"
                open={settingsSection === 'shop'} onToggle={() => toggleSettingsSection('shop')}>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Shop Name <SettingHelp label="Shop Name" text="Your shop's name. It shows at the top of every till, on receipts and on the daily close message." /></label>
                <input type="text" value={settings.shopName} onChange={(e) => setSettings(prev => ({ ...prev, shopName: e.target.value || 'My Shop' }))}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none" placeholder="e.g. Nakato Phone Shop" />
                <input type="text" value={settings.receiptFooter || ''} onChange={(e) => setSettings(prev => ({ ...prev, receiptFooter: e.target.value.slice(0, 120) || undefined }))}
                  title="Printed under every receipt (slogan, returns policy)"
                  className="mt-2 w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none" placeholder="Receipt footer, e.g. No returns after 3 days" />
                <p className="pt-2 text-xs text-zinc-400 font-bold uppercase tracking-wider">On your receipts</p>
                {([
                  ['shopPhone', 'Shop phone', '07XX XXX XXX', 'tel'],
                  ['shopLocation', 'Where the shop is', 'e.g. Kikuubo Lane, Shop 14', 'text'],
                  ['shopTin', 'TIN (if you have one)', '10 digits', 'numeric'],
                  ['momoMtnCode', 'MTN MoMo merchant code', 'For customers to pay you', 'numeric'],
                  ['momoAirtelCode', 'Airtel Money merchant code', 'For customers to pay you', 'numeric'],
                ] as const).map(([key, label, hint, mode]) => (
                  <label key={key} className="block">
                    <span className="block text-[11px] text-zinc-500 font-bold mb-1">{label}</span>
                    <input type="text" inputMode={mode} value={settings[key] || ''}
                      onChange={(e) => setSettings(prev => ({ ...prev, [key]: e.target.value.slice(0, 80) }))}
                      className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none" placeholder={hint} />
                  </label>
                ))}
                <div className="mt-2 flex items-center gap-2">
                  {settings.receiptLogoUrl ? (
                    <img src={settings.receiptLogoUrl} alt="Shop logo"
                      className="h-12 w-12 rounded-xl object-contain bg-white border border-white/10 shrink-0"
                      onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
                  ) : null}
                  <button onClick={() => logoInputRef.current?.click()} disabled={uploadingLogo}
                    className="flex-1 h-12 bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 text-zinc-300 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50">
                    {uploadingLogo ? 'Uploading…' : settings.receiptLogoUrl ? 'Change logo' : 'Add receipt logo'}
                  </button>
                  {settings.receiptLogoUrl ? (
                    <button onClick={() => setSettings(prev => ({ ...prev, receiptLogoUrl: '' }))}
                      className="h-12 px-4 bg-[#0A0A0A] border border-white/5 hover:border-rose-600/50 text-zinc-400 hover:text-rose-300 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer">
                      Remove
                    </button>
                  ) : null}
                </div>
                <input ref={logoInputRef} type="file" accept="image/*" className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingLogo(true);
                    try {
                      const url = await uploadImage(file);
                      setSettings(prev => ({ ...prev, receiptLogoUrl: url }));
                      triggerToast('Logo added — it prints on every receipt', 'success');
                    } catch {
                      triggerToast('Could not upload the logo — try a smaller photo', 'error');
                    } finally {
                      setUploadingLogo(false);
                    }
                  }} />
                <p className="text-[10px] text-zinc-600">Logo prints on receipts and the PNG share. Square photos work best.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Shop Type <SettingHelp label="Shop Type" text="Tells the till what you sell. Eatery unlocks recipes and morning production; tailoring, design, bookings and repairs add their order screens." /></label>
                <select value={settings.vibe} onChange={(e) => setSettings(prev => ({ ...prev, vibe: e.target.value }))}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none">
                  <option value="Phone & Accessories">Phone & Accessories</option>
                  <option value="Eatery & Food">Eatery & Food</option>
                  <option value="Bespoke Tailoring">Bespoke Tailoring</option>
                  <option value="General Store">General Store</option>
                </select>
                {settings.vibe !== 'General Store' && (
                  <button onClick={async () => {
                    const presets: Record<string, { cats: string[]; tailoring?: boolean; design?: boolean }> = {
                      'Eatery & Food': { cats: ['Eatery', 'Drinks'] },
                      'Phone & Accessories': { cats: ['Phones', 'Accessories', 'Airtime'] },
                      'Bespoke Tailoring': { cats: ['Tailoring'], tailoring: true },
                    };
                    const preset = presets[settings.vibe];
                    if (!preset) return;
                    if (!(await confirmDialog({ title: 'Set up shop', message: `Set this shop up for ${settings.vibe}?\n\nCategories become: ${preset.cats.join(', ')}.\nYour products stay — recategorize them in Stock afterwards.`, confirmLabel: 'Set up' }))) return;
                    try { localStorage.removeItem(NO_DRINKS_KEY); } catch {}
                    setCategories(preset.cats);
                    if (preset.tailoring) setSettings(prev => ({ ...prev, showTailoring: true }));
                    if (preset.design) setSettings(prev => ({ ...prev, showDesign: true }));
                    triggerToast(`Shop set for ${settings.vibe} — add your stock in Stock`, 'success');
                  }}
                    className="mt-2 w-full h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border bg-gold-brand/10 border-gold-brand/40 text-gold-brand hover:bg-gold-brand/20 active:scale-[0.98]">
                    Set up shop for {settings.vibe}
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Till language <SettingHelp label="Till language" text="Switches Sell, Expenses, Money, Sales and Close day between English and Luganda. Settings always stay in English." /></label>
                <select value={settings.language || 'english'} onChange={(e) => setSettings(prev => ({ ...prev, language: e.target.value as StoreSettings['language'] }))}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none">
                  <option value="english">English</option>
                  <option value="luganda">Luganda (sell screen)</option>
                </select>
                <p className="text-[10px] text-zinc-600">Luganda covers Sell, Expenses, Money, Sales and Close day. Settings stay in English.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Shop hours <SettingHelp label="Shop hours" text="Opening and closing times plus days off. End-of-day money nudges wait until after close — no more mid-day alarms for money that simply hasn't been assigned yet. Blank = nudge anytime (old behaviour)." /></label>
                <div className="flex gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] text-zinc-500 font-bold uppercase mb-1">Opens</p>
                    <input type="time" value={settings.openTime || ''}
                      onChange={(e) => setSettings(prev => ({ ...prev, openTime: e.target.value || undefined }))}
                      className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none tabular-nums" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] text-zinc-500 font-bold uppercase mb-1">Closes</p>
                    <input type="time" value={settings.closeTime || ''}
                      onChange={(e) => setSettings(prev => ({ ...prev, closeTime: e.target.value || undefined }))}
                      className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none tabular-nums" />
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500 font-bold uppercase mt-2 mb-1">Days off (no close flags)</p>
                <div className="flex gap-1.5">
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => {
                    const off = (settings.closedDays || []).includes(i);
                    return (
                      <button key={i} onClick={() => setSettings(prev => {
                        const cur = prev.closedDays || [];
                        return { ...prev, closedDays: off ? cur.filter(x => x !== i) : [...cur, i] };
                      })}
                        title={off ? 'Tap to mark open' : 'Tap to mark closed'}
                        className={`flex-1 h-10 rounded-xl text-xs font-black transition-all active:scale-95 cursor-pointer border ${off ? 'bg-rose-950/40 border-rose-600/50 text-rose-300' : 'bg-[#0A0A0A] border-white/5 text-zinc-500 hover:text-zinc-300'}`}>
                        {d}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-zinc-600">Close-out flags fire {settings.closeTime ? `after ${settings.closeTime}` : 'anytime until you set a closing time'}.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">
                  Closing reminder
                  <SettingHelp label="Closing reminder" text="How long before your closing time the till starts reminding the cashier to close the day. Set the pace that suits your business — leave it off if you close at different times each day." />
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[[0, 'Off'], [15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '60 min']].map(([mins, label]) => {
                    const value = Number(mins);
                    const active = (settings.closeReminderLeadMin || 0) === value;
                    return (
                      <button key={String(mins)} onClick={() => setSettings(prev => ({ ...prev, closeReminderLeadMin: value }))}
                        className={`h-11 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all active:scale-95 border ${
                          active ? 'bg-gold-brand border-gold-brand text-black' : 'bg-[#0A0A0A] border-white/5 text-zinc-400 hover:text-zinc-200'
                        }`}>
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <p className="text-[10px] text-zinc-600 font-bold uppercase">
                    {settings.closeReminderLeadMin
                      ? `The sell screen counts down and reminds ${settings.closeReminderLeadMin} min before ${settings.closeTime || 'close'}.`
                      : 'No reminder — the till never nudges the cashier.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <button onClick={() => setSettings(prev => ({ ...prev, closeReminderSound: prev.closeReminderSound === false }))}
                    className={`flex-1 h-11 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all active:scale-95 border ${
                      settings.closeReminderSound !== false ? 'bg-gold-brand border-gold-brand text-black' : 'bg-[#0A0A0A] border-white/5 text-zinc-400'
                    }`}>
                    Sound
                  </button>
                  <button onClick={() => setSettings(prev => ({ ...prev, closeSummaryAuto: prev.closeSummaryAuto === false }))}
                    className={`flex-1 h-11 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all active:scale-95 border ${
                      settings.closeSummaryAuto !== false ? 'bg-gold-brand border-gold-brand text-black' : 'bg-[#0A0A0A] border-white/5 text-zinc-400'
                    }`}>
                    Auto owner summary
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">
                  Owner
                  <SettingHelp label="Owner" text="The name shown when money is handed to the owner. Every shop sets its own — nothing is hardcoded." />
                </label>
                <input type="text" value={settings.ownerName || ''}
                  onChange={(e) => setSettings(prev => ({ ...prev, ownerName: e.target.value.slice(0, 60) || undefined }))}
                  placeholder="e.g. the owner of this shop"
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                <p className="text-[10px] text-zinc-600">Shown as "Given to Owner (name)" when recording a handover.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">
                  Credit book name
                  <SettingHelp label="Credit book name" text="What this shop calls its credit book on the Close-day screen. Every shop names its own — leave it empty for a plain 'Credit book'." />
                </label>
                <input type="text" value={settings.creditBookName || ''}
                  onChange={(e) => setSettings(prev => ({ ...prev, creditBookName: e.target.value.slice(0, 60) || undefined }))}
                  placeholder="e.g. Credit book"
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                <p className="text-[10px] text-zinc-600">Titles the credit section on Close day. Leave empty and it reads "Credit book".</p>
              </div>
              <div className="border-t border-white/5 pt-3 space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1">
                  <LayoutGrid className="w-3.5 h-3.5 text-gold-brand" /> Branches
                </label>
                <label className="block text-[10px] text-zinc-500 font-bold uppercase">This till belongs to</label>
                <select value={tillBranch} onChange={(e) => setTillBranch(e.target.value)}
                  className="w-full h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none">
                  <option value="">Main shop (no branch)</option>
                  {(settings.branches || []).map(b => <option key={b} value={b}>{b}</option>)}
                </select>
                {isManager ? (
                  <>
                    <label className="block text-[10px] text-zinc-500 font-bold uppercase pt-1">All branches (one per line or comma)</label>
                    <input type="text" value={(settings.branches || []).join(', ')} placeholder="e.g. Owino, Kikuubo"
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        branches: e.target.value.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 20),
                      }))}
                      className="w-full h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                    {(settings.branches || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {(settings.branches || []).map(b => (
                          <span key={b} className="flex items-center gap-1.5 bg-[#0A0A0A] border border-white/10 rounded-lg pl-2.5 pr-1.5 py-1 text-[11px] font-bold text-zinc-200">
                            {b}
                            <button
                              onClick={async () => {
                                if (!(await confirmDialog({ title: 'Delete branch', message: `Delete branch "${b}"? Old sales keep the name, new sales can't use it.`, confirmLabel: 'Delete', danger: true }))) return;
                                setSettings(prev => ({ ...prev, branches: (prev.branches || []).filter(x => x !== b) }));
                                if (tillBranch === b) setTillBranch('');
                                triggerToast(`Deleted branch "${b}"`, 'info');
                              }}
                              className="p-1 text-zinc-500 hover:text-rose-400 rounded cursor-pointer"
                              title={`Delete ${b}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                        <button
                          onClick={async () => {
                            if (!(await confirmDialog({ title: 'Clear branches', message: 'Clear ALL branches? Tills fall back to main shop.', confirmLabel: 'Clear all', danger: true }))) return;
                            setSettings(prev => ({ ...prev, branches: [] }));
                            setTillBranch('');
                            triggerToast('All branches cleared', 'info');
                          }}
                          className="text-[10px] font-black uppercase text-rose-400 hover:text-rose-300 px-2 py-1 cursor-pointer"
                        >
                          Clear all
                        </button>
                      </div>
                    )}
                    <p className="text-[10px] text-zinc-600 leading-relaxed">Each sale is stamped with its till's branch; Reports can filter per branch. Stock stays pooled across branches. Rename carefully — old sales keep the old name.</p>
                  </>
                ) : (
                  <p className="text-[10px] text-zinc-600 leading-relaxed">Branch list is managed by a manager. Your sales are stamped “{tillBranch || 'main shop'}”.</p>
                )}
              </div>
              </SettingsSection>
              <SettingsSection id="set-close" icon={LayoutGrid} title="Close day" hint="Where money goes, what to check"
                open={settingsSection === 'close'} onToggle={() => toggleSettingsSection('close')}>
                <CloseSettings on={closeOn} onChange={(choice) => setSettings(prev => ({ ...prev, closeOptions: { ...(prev.closeOptions || {}), ...choice } }))} />
              </SettingsSection>
              <SettingsSection id="set-selling" icon={ShoppingCart} title="Selling" hint="Modules, till control, payments, goals, rewards"
                open={settingsSection === 'selling'} onToggle={() => toggleSettingsSection('selling')}>
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Extra Modules <SettingHelp label="Extra Modules" text="Order screens for side businesses — tailoring, design & print, bookings, repairs. Off means hidden everywhere until you need them." /></label>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setSettings(prev => ({ ...prev, showTailoring: !prev.showTailoring }))}
                    className={`py-3 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 ${settings.showTailoring ? 'border-gold-brand bg-gold-brand/10 text-white' : 'bg-[#0A0A0A] border-transparent text-zinc-500 hover:text-zinc-300'}`}>
                    <Scissors className="w-3.5 h-3.5" /> Tailoring
                  </button>
                  <button onClick={() => setSettings(prev => ({ ...prev, showDesign: !prev.showDesign }))}
                    className={`py-3 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 ${settings.showDesign ? 'border-gold-brand bg-gold-brand/10 text-white' : 'bg-[#0A0A0A] border-transparent text-zinc-500 hover:text-zinc-300'}`}>
                    <Palette className="w-3.5 h-3.5" /> Design & Print
                  </button>
                  <button onClick={() => setSettings(prev => ({ ...prev, showBookings: !prev.showBookings }))}
                    className={`py-3 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 ${settings.showBookings ? 'border-gold-brand bg-gold-brand/10 text-white' : 'bg-[#0A0A0A] border-transparent text-zinc-500 hover:text-zinc-300'}`}>
                    <CalendarCheck className="w-3.5 h-3.5" /> Bookings
                  </button>
                  <button onClick={() => setSettings(prev => ({ ...prev, showRepairs: !prev.showRepairs }))}
                    className={`py-3 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 ${settings.showRepairs ? 'border-gold-brand bg-gold-brand/10 text-white' : 'bg-[#0A0A0A] border-transparent text-zinc-500 hover:text-zinc-300'}`}>
                    <Wrench className="w-3.5 h-3.5" /> Repairs
                  </button>
                </div>
                <p className="text-[10px] text-zinc-600">Turn on the order screens you actually use. Hidden until enabled.</p>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Till control <SettingHelp label="Till control" text="Master switches for helper features — fast sellers, cash shortcuts, briefing, checklist. Everything is ON by default; turn off what your shop doesn't use." /></label>
                <div className="space-y-1.5">
                  {FEATURES.map(f => {
                    const on = isOn(settings.features, f.key);
                    const flip = () => setSettings(prev => {
                      const feats = { ...(prev.features || {}) };
                      feats[f.key] = !isOn(prev.features, f.key as FeatureKey);
                      return { ...prev, features: feats };
                    });
                    return (
                      <button key={f.key} onClick={flip}
                        className="w-full flex items-center gap-3 bg-[#0A0A0A] border border-white/5 hover:border-gold-brand/40 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer">
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-black text-white uppercase tracking-wider">{f.label}</span>
                          <span className="block text-[10px] text-zinc-500 font-bold mt-0.5">{f.hint}</span>
                        </span>
                        <span className={`text-[10px] font-black uppercase px-2 py-1 rounded-lg border shrink-0 ${on ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}>
                          {on ? 'On' : 'Off'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setSettings(prev => ({ ...prev, features: {} }));
                      triggerToast('Till control reset — everything ON', 'success');
                    }}
                    className="flex-1 h-9 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-[10px] font-black uppercase tracking-wider hover:border-gold-brand/40 cursor-pointer"
                  >
                    Reset all ON
                  </button>
                  <button
                    onClick={() => {
                      try {
                        localStorage.removeItem('boss_api_cache_/api/boot');
                        localStorage.removeItem('boss_api_cache_/api/products');
                      } catch {}
                      triggerToast('Local cache cleared — reopen to reload', 'info');
                    }}
                    className="flex-1 h-9 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-[10px] font-black uppercase tracking-wider hover:border-gold-brand/40 cursor-pointer"
                  >
                    Clear cache
                  </button>
                </div>
                <p className="text-[10px] text-zinc-600">Everything is on by default — turn off what your shop doesn’t use. Choices sync to all tills.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Default Payment <SettingHelp label="Default Payment" text="The payment button pre-selected in every new cart. Cashiers can still switch per sale — this just saves a tap." /></label>
                <div className="grid grid-cols-4 gap-1">
                  {(['Cash', 'MTN MoMo', 'Airtel Money', 'Credit / Book'] as const).map(m => (
                    <button key={m} onClick={() => setSettings(prev => ({ ...prev, defaultPaymentMethod: m }))}
                      className={`py-2 rounded-lg text-[8px] font-bold border transition-all cursor-pointer ${settings.defaultPaymentMethod === m ? 'border-gold-brand bg-gold-brand/10 text-white font-extrabold' : 'bg-[#0A0A0A] border-transparent text-zinc-500 hover:text-zinc-300'}`}>
                      {m === 'Credit / Book' ? 'Credit' : m === 'MTN MoMo' ? 'MTN' : m === 'Airtel Money' ? 'Airtel' : m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">MoMo fee % (MTN/Airtel cut)</label>
                <input type="number" min="0" max="20" step="any" value={settings.momoFeePct || ''}
                  placeholder="0 = off"
                  onChange={(e) => setSettings(prev => ({ ...prev, momoFeePct: Math.min(20, Math.max(0, parseFloat(e.target.value) || 0)) || undefined }))}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                <p className="text-[10px] text-zinc-600">Each MoMo sale auto-books its fee as a MoMo Fees expense, so profit stays honest.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Seller commission % <SettingHelp label="Seller commission" text="Percent of their own sales each seller earns. Shown per seller in Reports — pay out at close." /></label>
                <input type="number" min="0" max="50" step="any" value={settings.commissionPct || ''}
                  placeholder="0 = off"
                  onChange={(e) => setSettings(prev => ({ ...prev, commissionPct: Math.min(50, Math.max(0, parseFloat(e.target.value) || 0)) || undefined }))}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Big discounts need PIN <SettingHelp label="Big discounts need PIN" text="Discounts above this amount need a manager to sign in at checkout — stops quiet friend-discounts. 0 = never ask." /></label>
                <input type="number" min="0" step="500" value={settings.discountPinAbove || ''}
                  placeholder="0 = never ask"
                  onChange={(e) => setSettings(prev => ({ ...prev, discountPinAbove: Math.max(0, parseFloat(e.target.value) || 0) || undefined }))}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between items-baseline">
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Daily Goal <SettingHelp label="Daily Goal" text="How many sales you aim for today. The sell screen shows progress — hit it and the till celebrates." /></label>
                  <span className="text-xs font-black text-gold-brand">{settings.dailyGoalNum} Sales</span>
                </div>
                <input type="range" min="5" max="30" value={settings.dailyGoalNum}
                  onChange={(e) => setSettings(prev => ({ ...prev, dailyGoalNum: parseInt(e.target.value) }))}
                  className="w-full accent-gold-brand cursor-pointer h-1.5 bg-[#0A0A0A] rounded-lg appearance-none mt-2" />
                <div className="flex items-center gap-2 mt-2">
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider shrink-0">UGX goal</label>
                  <input type="number" min="0" step="1000" value={settings.dailyGoalRevenue || ''}
                    placeholder="e.g. 300000 (optional)"
                    onChange={(e) => setSettings(prev => ({ ...prev, dailyGoalRevenue: Math.max(0, parseFloat(e.target.value) || 0) || undefined }))}
                    className="flex-1 min-w-0 h-10 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none tabular-nums" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">The grid <SettingHelp scope="phone" label="The grid" text="Sold-out items can sit on the till grid or stay off it. Off keeps the grid to things you can actually sell right now; sold-out items are still counted and still listed in Stock." /></label>
                <button onClick={() => {
                    const next = !showSoldOut;
                    setShowSoldOut(next);
                    try { localStorage.setItem('boss_pos_instock_only', next ? '0' : '1'); } catch {}
                    // The till screen is mounted underneath this dialog.
                    window.dispatchEvent(new Event('boss_pos_instock_pref'));
                  }}
                  className={`w-full h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border ${showSoldOut ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-[#0A0A0A] border-white/5 text-zinc-500 hover:text-zinc-300'}`}>
                  {showSoldOut ? 'Sold-out items on the grid: On' : 'Sold-out items on the grid: Off'}
                </button>
                <p className="text-[10px] text-zinc-600">Set once, for this phone. It was a chip above the products where nobody could tell what it did.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Regulars reward <SettingHelp label="Regulars reward" text="Every Nth visit from the same customer earns a one-tap percent discount at checkout. The till counts past sales by name and offers it — never applies it on its own." /></label>
                <div className="flex gap-2">
                  <input type="number" min="2" max="100" value={settings.loyaltyEveryN ?? 10}
                    onChange={(e) => setSettings(prev => ({ ...prev, loyaltyEveryN: Math.min(100, Math.max(2, Math.round(parseFloat(e.target.value) || 10))) }))}
                    aria-label="Reward every Nth visit"
                    className="w-20 h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold text-center focus:border-gold-brand outline-none" />
                  <input type="number" min="1" max="50" value={settings.loyaltyPct ?? 5}
                    onChange={(e) => setSettings(prev => ({ ...prev, loyaltyPct: Math.min(50, Math.max(1, Math.round(parseFloat(e.target.value) || 5))) }))}
                    aria-label="Reward discount percent"
                    className="w-20 h-12 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold text-center focus:border-gold-brand outline-none" />
                  <p className="text-[10px] text-zinc-600 self-center leading-snug">Every <b className="text-zinc-300">{settings.loyaltyEveryN ?? 10}th</b> visit earns <b className="text-zinc-300">{settings.loyaltyPct ?? 5}%</b> off — offered, never forced.</p>
                </div>
              </div>
              </SettingsSection>
              {isManager && (
              <SettingsSection id="set-online" icon={Globe} title="Online shop" hint="A page buyers can open"
                open={settingsSection === 'online'} onToggle={() => toggleSettingsSection('online')}>
                <ShopOnline products={products} formatCurrency={formatCurrency} notify={triggerToast}
                  logo={settings.receiptLogoUrl} opens={settings.openTime} closes={settings.closeTime}
                  onShopDetails={(change) => setSettings(prev => ({ ...prev, ...change }))}
                  onPhoto={(product, url) => handleUpdateProduct({ ...product, imageUrl: url })} />
              </SettingsSection>
              )}
              <SettingsSection id="set-staff" icon={Users} title="Staff" hint="Who sells, staff logins"
                open={settingsSection === 'staff'} onToggle={() => toggleSettingsSection('staff')}>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Who is selling <SettingHelp label="Who is selling" text="The name stamped on every sale, so Reports can show sales per seller. Each phone remembers its own seller." /></label>
                <button onClick={handleSwitchStaff}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 px-4 rounded-xl text-white font-bold focus:border-gold-brand outline-none flex items-center justify-between cursor-pointer">
                  <span>{activeStaff?.name || staffName || 'Tap to set seller'}</span>
                  <span className="text-[10px] text-gold-brand font-black uppercase">Switch</span>
                </button>
                <p className="text-[10px] text-zinc-600">Every sale is stamped with this name so Reports can show sales by seller.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Close-out <SettingHelp label="Close-out" text="No manager at close? Cashiers do the evening close blind: they count, move and log, but never see totals. The manager gets it all on WhatsApp instead." /></label>
                <button onClick={async () => {
                    // This one reaches every till in the shop and takes every
                    // total off every cashier's screen, and it sat one row above
                    // a near-identical-looking toggle, so a mis-tap produced
                    // exactly the combination the help text warns about.
                    if (!settings.blindClose) {
                      const ok = await confirmDialog({
                        title: 'Hide all totals from cashiers?',
                        message: 'Cashiers will stop seeing every figure on Close day — on every till in the shop, not just this one. They can still count, move money and log. Turn it back off here whenever you like.',
                        confirmLabel: 'Hide the totals',
                      });
                      if (!ok) return;
                    }
                    setSettings(prev => ({ ...prev, blindClose: !prev.blindClose }));
                  }}
                  title="Cashiers close without seeing any totals"
                  className={`w-full h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border ${settings.blindClose ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-[#0A0A0A] border-white/5 text-zinc-500 hover:text-zinc-300'}`}>
                  {settings.blindClose ? 'Blind close: On (cashiers never see totals)' : 'Blind close: Off'}
                </button>
                <button onClick={() => setSettings(prev => ({ ...prev, closeNotifyOwner: prev.closeNotifyOwner === false }))}
                  title="After closing, prompt a WhatsApp summary to the owner number"
                  className={`w-full h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border ${settings.closeNotifyOwner !== false ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-[#0A0A0A] border-white/5 text-zinc-500 hover:text-zinc-300'}`}>
                  {settings.closeNotifyOwner !== false ? 'WhatsApp owner after close: On' : 'WhatsApp owner after close: Off'}
                </button>
                <p className="text-[10px] text-zinc-600">Blind = count blind so figures can't be cooked to match. Needs the owner number (Money) for the WhatsApp message.</p>
              </div>
              <div className="border-t border-white/5 pt-3 space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">
                  <User className="w-3.5 h-3.5 text-gold-brand" /> Staff logins <SettingHelp label="Staff logins" text="PIN-checked accounts. Managers unlock everything; sellers (cashiers) only see Sell and Spend. Only a manager can add or change accounts." />
                </label>
                {!staffConfigured ? (
                  <>
                    <p className="text-[10px] text-zinc-600 leading-relaxed">One PIN per person. Each seller's own PIN opens the till and signs them in at once — cashiers sell, managers unlock everything.</p>
                    <StaffFirstSetup onAdd={handleAddStaff} managerFirst />
                  </>
                ) : isManager ? (
                  <>
                    {staffList.map(s => {
                      // Two rows with one name is how a seller ends up "set up in
                      // Settings" and unable to sign in: one of the two PINs is
                      // not the one she knows. Say so instead of showing two
                      // identical rows and a PIN button on each.
                      const twin = staffList.find(o => o.id !== s.id && o.name.trim().toLowerCase() === s.name.trim().toLowerCase());
                      return (
                      <div key={s.id} className="flex flex-wrap items-center gap-2 bg-[#0A0A0A] border border-white/5 rounded-xl px-3 py-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${s.active ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
                        <span className="basis-[calc(100%-1rem)] sm:basis-0 sm:flex-1 min-w-0 text-sm font-bold text-zinc-200 truncate">{s.name}</span>
                        {twin && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-1 rounded-lg border border-rose-500/50 text-rose-400" title={`There is more than one ${s.name} on this till. Only the active one can sign in. Turn the other one off or give it a different name.`}>
                            Set up twice
                          </span>
                        )}
                        <button onClick={async () => {
                            // Money out, voids, refunds and price edits are all
                            // gated on this, and it was a 9-pixel tap in a row of
                            // five 9-pixel taps — so the permission change that
                            // matters most in the app had the least friction.
                            const becoming = s.role === 'manager' ? 'cashier' : 'manager';
                            const ok = await confirmDialog({
                              title: `${s.name} becomes a ${becoming}`,
                              message: becoming === 'manager'
                                ? `${s.name} will be able to take money out, void sales, refund, change prices and see every report.`
                                : `${s.name} will lose money out, voids, refunds, price changes and reports. Selling and spending stay.`,
                              confirmLabel: `Make ${becoming}`,
                            });
                            if (ok) handleUpdateStaff(s.id, { role: becoming });
                          }}
                          className="text-[9px] font-black uppercase px-2 py-1 rounded-lg border border-gold-brand/40 text-gold-brand" title={s.role === 'manager' ? `Make ${s.name} a cashier` : `Make ${s.name} a manager`}>
                          {s.role === 'manager' ? 'Manager' : 'Cashier'}
                        </button>
                        {/* The till writes the PIN. Asking a manager to invent
                            one is how four people ended up sharing a number. */}
                        <button onClick={() => handleNewPin(s.id)}
                          className="text-[9px] font-black uppercase px-2 py-1 rounded-lg border border-zinc-700 text-zinc-400 hover:border-gold-brand/50 hover:text-gold-brand"
                          title={s.hasPin ? `Write ${s.name} a new PIN. Their old one stops working.` : `${s.name} cannot sign in until they have a PIN.`}>
                          {s.hasPin ? 'New PIN' : 'Give PIN'}
                        </button>
                        <button onClick={() => handleDeleteStaff(s.id)}
                          className="text-[9px] font-black uppercase px-2 py-1 rounded-lg border border-rose-900/60 text-rose-400/80 hover:border-rose-500 hover:text-rose-300"
                          title={`Remove ${s.name} from this till. Their past sales keep their name.`}>Del</button>
                        <button onClick={() => handleUpdateStaff(s.id, { active: !s.active })}
                          className="text-[9px] font-black uppercase px-2 py-1 rounded-lg border border-zinc-700 text-zinc-400" title={s.active ? 'Disable' : 'Enable'}>
                          {s.active ? 'On' : 'Off'}
                        </button>
                      </div>
                      );
                    })}
                    <ShopTrades
                      settings={settings}
                      availableDepartments={departmentKeys}
                      compact
                      onSave={(trades) => {
                        setTradesAsked(true);
                        try { localStorage.setItem('boss_pos_trades_asked', '1'); } catch {}
                        setSettings(prev => ({ ...prev, trades }));
                        triggerToast(trades.length ? 'Till set up for your shop' : 'Showing every department', 'success');
                      }}
                      onDismiss={() => {}}
                    />
                    <StaffFirstSetup onAdd={handleAddStaff} managerFirst={!staffList.some(s => s.role === 'manager' && s.active)} />
                    <p className="text-[10px] text-zinc-600 leading-relaxed">Cashiers can sell, record spending and close the day. No stock, reports or settings. Voids and refunds ask for a manager.</p>
                  </>
                ) : (
                  <p className="text-[10px] text-zinc-600 leading-relaxed">You are clocked in as {activeStaff?.name} (cashier). A manager can add staff here.</p>
                )}
              </div>
              </SettingsSection>
              {showAdvancedSettings && (
              <SettingsSection id="set-money" icon={Wallet} title="Money" hint="Owner number, sheets, EFRIS receipts"
                open={settingsSection === 'money'} onToggle={() => toggleSettingsSection('money')}>
              <details className="border-t border-white/5 pt-3 space-y-2">
                <summary className="text-xs text-zinc-400 font-bold uppercase tracking-wider cursor-pointer min-h-10 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5 text-emerald-400" /> Copy sales to Google Sheets (advanced)
                </summary>
                <input type="url" value={settings.sheetsUrl || ''} placeholder="Paste web-app URL (https://script.google.com/macros/s/...)"
                  onChange={(e) => setSettings(prev => ({ ...prev, sheetsUrl: e.target.value }))}
                  className="w-full h-12 bg-[#0A0A0A] border border-white/5 text-sm px-4 rounded-xl text-white font-bold focus:border-emerald-500 outline-none" />
                <button onClick={handleTestSheets}
                  className="w-full h-10 bg-emerald-950/30 border border-emerald-800/40 text-emerald-400 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-emerald-950/50 transition-all cursor-pointer">
                  Test Connection
                </button>
                {sheetStatus && (
                  <div className={`rounded-xl px-3 py-2 text-[10px] font-bold border ${sheetStatus.lastError ? 'border-rose-800/40 bg-rose-950/20 text-rose-300' : 'border-emerald-800/40 bg-emerald-950/20 text-emerald-300'}`}>
                    {sheetStatus.lastError ? (
                      <>Last sale/expense did NOT reach the sheet — {sheetStatus.lastError}</>
                    ) : sheetStatus.lastOkAt ? (
                      <>Sheet synced OK — last successful send {formatTime(sheetStatus.lastOkAt)}.</>
                    ) : (
                      <>Not connected yet — paste your URL and tap Test Connection.</>
                    )}
                  </div>
                )}
                <p className="text-[10px] text-zinc-600 leading-relaxed">Every sale and expense is added to the sheet automatically. To set up: create a Google Sheet → Extensions → Apps Script → paste the script from the repo (scripts/appsscript-sheet.gs) → Deploy → Web app → paste the <span className="text-zinc-400">/exec</span> URL here.</p>
              </details>
              {isManager && (
              <div className="border-t border-white/5 pt-3 space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1">
                  <ReceiptText className="w-3.5 h-3.5 text-gold-brand" /> URA EFRIS fiscal invoices
                </label>
                <p className="text-[11px] text-zinc-500 leading-relaxed">Only for shops URA has told to use EFRIS. Leave it Off if unsure. Practice makes test receipts that are not sent to URA.</p>
                {efrisForm ? (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {(['off', 'sandbox', 'provider'] as const).map(m => (
                        <button key={m} onClick={() => setEfrisForm(prev => prev ? { ...prev, mode: m, enabled: m !== 'off' } : prev)}
                          className={`py-2 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${efrisForm.mode === m ? 'border-gold-brand bg-gold-brand/10 text-white font-extrabold' : 'bg-[#0A0A0A] border-transparent text-zinc-500 hover:text-zinc-300'}`}>
                          {m === 'off' ? 'Off' : m === 'sandbox' ? 'Practice' : 'Live'}
                        </button>
                      ))}
                    </div>
                    {efrisForm.mode !== 'off' && (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <input type="text" value={efrisForm.tin} placeholder="Shop TIN"
                            onChange={(e) => setEfrisForm(prev => prev ? { ...prev, tin: e.target.value } : prev)}
                            className="h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                          <input type="text" value={efrisForm.deviceNo} placeholder="URA device number"
                            onChange={(e) => setEfrisForm(prev => prev ? { ...prev, deviceNo: e.target.value } : prev)}
                            className="h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <input type="text" value={efrisForm.branchCode} placeholder="Branch"
                            onChange={(e) => setEfrisForm(prev => prev ? { ...prev, branchCode: e.target.value } : prev)}
                            className="h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                          <input type="number" min="0" max="100" value={efrisForm.vatRate} placeholder="VAT %"
                            onChange={(e) => setEfrisForm(prev => prev ? { ...prev, vatRate: Number(e.target.value) } : prev)}
                            className="h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                          <input type="text" value={efrisForm.goodsPrefix} placeholder="Goods code prefix"
                            onChange={(e) => setEfrisForm(prev => prev ? { ...prev, goodsPrefix: e.target.value } : prev)}
                            className="h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                        </div>
                        {efrisForm.mode === 'provider' && (
                          <>
                            <input type="url" value={efrisForm.providerBase} placeholder="Web address from your EFRIS provider"
                              onChange={(e) => setEfrisForm(prev => prev ? { ...prev, providerBase: e.target.value } : prev)}
                              className="w-full h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                            <input type="password" value={efrisToken} placeholder={efrisHasToken ? 'Token saved — enter a new one to replace' : 'Password from your EFRIS provider'}
                              onChange={(e) => setEfrisToken(e.target.value)}
                              className="w-full h-11 bg-[#0A0A0A] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                            <div className="rounded-xl border border-amber-800/30 bg-amber-950/20 p-3 space-y-1">
                              <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">Before going live</p>
                              <p className="text-[10px] text-zinc-400 font-bold leading-relaxed">1 · URA approved this TIN's device (1–2 days). 2 · Goods registered in EFRIS matching prefix “{efrisForm.goodsPrefix || 'BOSS'}”. 3 · Endpoint + token filled — your provider may bill separately. Try Practice first; filing never blocks a sale.</p>
                            </div>
                          </>
                        )}
                        <label className="flex items-center gap-2 text-xs text-zinc-300 font-bold cursor-pointer">
                          <input type="checkbox" checked={efrisForm.autoIssue}
                            onChange={(e) => setEfrisForm(prev => prev ? { ...prev, autoIssue: e.target.checked } : prev)}
                            className="w-4 h-4 accent-gold-brand" />
                          File every sale automatically
                        </label>
                        <button disabled={efrisSaving} onClick={async () => {
                          if (!efrisForm) return;
                          setEfrisSaving(true);
                          try {
                            const res = await efrisApi.save(efrisForm, efrisToken || undefined);
                            setEfrisForm(res.config);
                            setEfrisHasToken(res.hasToken);
                            setEfrisToken('');
                            setSettings(prev => ({ ...prev, efris: res.config }));
                            triggerToast(res.config.enabled ? `EFRIS enabled (${res.config.mode})` : 'EFRIS disabled', 'success');
                          } catch (err) {
                            triggerToast(err instanceof Error ? err.message.slice(0, 100) : 'Failed to save EFRIS settings', 'error');
                          } finally {
                            setEfrisSaving(false);
                          }
                        }}
                          className="w-full h-10 bg-gold-brand/10 border border-gold-brand/40 text-gold-brand rounded-xl text-xs font-black uppercase tracking-wider hover:bg-gold-brand/20 transition-all cursor-pointer disabled:opacity-50">
                          {efrisSaving ? 'Saving…' : 'Save EFRIS settings'}
                        </button>
                      </>
                    )}
                    <p className="text-[10px] text-zinc-600 leading-relaxed">Practice needs nothing. Live needs URA's approval for this shop's TIN (1–2 days). A sale is never held up: if URA cannot be reached it is sent later.</p>
                  </>
                ) : (
                  <p className="text-[10px] text-zinc-600">Loading EFRIS settings…</p>
                )}
              </div>
              )}
              <div className="border-t border-white/5 pt-3 space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Send the close to the owner</label>
                <button onClick={() => printDailyClose(new Date().toISOString().slice(0,10), sales, expenses, products)}
                  className="w-full h-10 bg-gold-brand/10 border border-gold-brand/30 text-gold-brand rounded-xl text-xs font-black uppercase tracking-wider hover:bg-gold-brand/20">
                  Print Daily Close (PDF)
                </button>
                <div className="border border-white/5 rounded-xl p-3 space-y-2 bg-[#0A0A0A]">
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Send close to owner</label>
                  <input type="tel" inputMode="tel" value={settings.ownerPhone || ''} placeholder="Owner WhatsApp (e.g. 0772...)"
                    onChange={(e) => setSettings(prev => ({ ...prev, ownerPhone: e.target.value.replace(/\D/g, '').slice(0, 12) || undefined }))}
                    className="w-full h-11 bg-[#141414] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                  <button onClick={() => {
                    const url = supplierWhatsAppUrl(settings.ownerPhone, buildCloseSummary(settings.shopName, closeTotals(todayLocalKey(), sales, expenses, creditPayments, creditEats), activeStaff?.name || staffName || undefined));
                    if (!url) { triggerToast('Enter a valid owner number first', 'error'); return; }
                    window.open(url, '_blank', 'noopener');
                  }} className="w-full h-10 bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-emerald-950/60">
                    WhatsApp today's close
                  </button>
                  <p className="text-[10px] text-zinc-600">Totals, cash vs MoMo, expenses, what is left — one message, no account needed.</p>
                </div>
                <div className="border border-white/5 rounded-xl p-3 space-y-2 bg-[#0A0A0A]">
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Customer community</label>
                  <input type="url" inputMode="url" value={settings.communityGroupUrl || ''} placeholder="Shop WhatsApp group invite link"
                    onChange={(e) => setSettings(prev => ({ ...prev, communityGroupUrl: e.target.value.trim().slice(0, 300) || undefined }))}
                    className="w-full h-11 bg-[#141414] border border-white/5 text-sm px-3 rounded-xl text-white font-bold focus:border-gold-brand outline-none" />
                  <p className="text-[10px] text-zinc-600">Paste the group's invite link once — regulars get a one-tap join message in their own chat.</p>
                </div>
              </div>
              </SettingsSection>
              )}
              {showAdvancedSettings && (
              <SettingsSection id="set-staff-doors" icon={LayoutGrid} title="Cashier access" hint="What cashiers may open — Sell and Spend always on"
                open={settingsSection === 'staff-doors'} onToggle={() => toggleSettingsSection('staff-doors')}>
              <div className="space-y-1">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Cashier can open <ScopeChip scope="shop" /> <SettingHelp label="Cashier access" text="Sell and Spend are always on. Tick what else cashiers may open: Close day for the evening close-out (blind mode hides every total), Stock and Sales only if you trust them with it. Cashiers need Sales to spot mistakes and ask for fixes." /></label>
                {([['registers', 'Close day'], ['inventory', 'Stock'], ['analytics', 'Sales']] as const).map(([tab, label]) => {
                  const doors = settings.cashierTabs ?? ['registers'];
                  const on = doors.includes(tab);
                  return (
                    <button key={tab} onClick={() => setSettings(prev => {
                      const cur = prev.cashierTabs ?? ['registers'];
                      return { ...prev, cashierTabs: on ? cur.filter(t => t !== tab) : [...cur, tab] };
                    })}
                      className={`w-full h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border flex items-center justify-between px-4 ${on ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-[#0A0A0A] border-white/5 text-zinc-500 hover:text-zinc-300'}`}>
                      <span>{label}</span>
                      <span>{on ? 'On' : 'Off'}</span>
                    </button>
                  );
                })}
                <p className="text-[10px] text-zinc-600">Blind close (under Staff) hides every total on Close day.</p>
              </div>
                <div className="space-y-1 pt-2 mt-1 border-t border-white/5">
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">Cashier hand-overs <ScopeChip scope="shop" /> <SettingHelp label="Cashier hand-overs" text="For shops with no manager in the building. Lets a cashier record that cash was handed to a NAMED manager, who confirms receipt on their own phone. It is a claim, not a movement: the cashier cannot move money to the owner, float or a bank, and cannot delete a claim." /></label>
                  <button onClick={() => setSettings(prev => ({ ...prev, cashierHandover: !prev.cashierHandover }))}
                    className={`w-full h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border flex items-center justify-between px-4 ${settings.cashierHandover ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-[#0A0A0A] border-white/5 text-zinc-500 hover:text-zinc-300'}`}>
                    <span>Cashier can record a hand-over to a manager</span>
                    <span>{settings.cashierHandover ? 'On' : 'Off'}</span>
                  </button>
                  <p className="text-[10px] text-zinc-500 leading-relaxed">
                    Not permission to move money. Float, owner and bank stay manager-only, and the claim sits
                    on the books as <span className="text-amber-300">not yet confirmed</span> until that manager accepts it.
                  </p>
                </div>
              </SettingsSection>
              )}
              <SettingsSection id="set-security" icon={User} title="PINs & lock" hint="Rescue PIN, auto-lock, manager sign-in, log out all"
                open={settingsSection === 'security'} onToggle={() => toggleSettingsSection('security')}>
              {isManager && (
              <div className="border-t border-white/5 pt-3 space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Security</label>
                <p className="text-[10px] text-zinc-500 uppercase font-bold">Rescue PIN (backup door)</p>
                <div className="flex gap-2">
                  <button onClick={async () => {
                    const newPin = await promptDialog({ title: settings.hasPin ? 'Change rescue PIN' : 'Set rescue PIN', message: settings.hasPin ? 'Enter the new 4-digit rescue PIN:' : 'Set a 4-digit rescue PIN for this shop:', secure: true, inputMode: 'numeric', placeholder: '4-digit PIN', validate: value => /^\d{4}$/.test(value) ? null : 'PIN must be 4 digits.' });
                    if (newPin) { try { await handleSetPin(newPin); } catch { triggerToast('Failed to save PIN', 'error'); } }
                  }}
                    className="flex-1 h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                    {settings.hasPin ? 'Change PIN' : 'Set PIN'}
                  </button>
                  {settings.hasPin && (
                    <button onClick={async () => { if (await confirmDialog({ title: 'Remove PIN', message: 'Remove PIN security?', confirmLabel: 'Remove', danger: true })) { try { await handleSetPin(''); } catch { triggerToast('Failed to remove PIN', 'error'); } } }}
                      className="h-10 px-3 bg-rose-950/20 border border-rose-800/30 text-rose-400 rounded-xl text-[10px] font-bold uppercase tracking-wider hover:bg-rose-950/40 transition-all cursor-pointer">
                      Remove
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-zinc-600">Auto-lock after idle:</p>
                <div className="flex gap-1.5">
                  {LOCK_OPTIONS.map(m => (
                    <button key={m} onClick={() => setSettings(prev => ({ ...prev, lockMinutes: m }))}
                      className={`flex-1 h-10 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${lockMinutesOf(settings) === m ? 'bg-gold-brand/15 border-gold-brand text-gold-brand' : 'bg-[#0A0A0A] border-white/5 text-zinc-500 hover:text-zinc-300'}`}>
                      {m === 0 ? 'Never' : `${m} min`}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-zinc-600">Never: the till stays open — choose it when you are the only one on it, and lock it yourself when you walk away. Shared phone? Keep 10. PIN is still required on load.</p>
                {/* One PIN per person. The rescue PIN below is the exception:
                    it opens the device when staff sign-in cannot, and grants
                    no manager rights. Manager authority is always the signed-in
                    staff account, checked by the server. */}
                <div className="rounded-xl border border-amber-800/30 bg-amber-950/15 p-3 space-y-1.5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">Manager approval</p>
                  <p className="text-[10px] text-zinc-400 leading-snug">
                    Money out, voids, refunds and price changes are allowed by whoever is <span className="text-white font-bold">signed in at the top bar</span>. Tap <span className="text-white font-bold">MGR / TILL</span> &rarr; choose a seller &rarr; enter their <span className="text-white font-bold">staff PIN</span>. Add a seller as Manager in Staff below. Unlocking the till with your own PIN signs you in, so most days you only type it once.
                  </p>
                  <p className="text-[10px] text-zinc-500 leading-snug">
                    Everyone signs in with <span className="text-white font-bold">their own staff PIN</span> &mdash; it opens the till and signs them in together. The rescue PIN above is the backup for a new phone or a broken sign-in: it opens the device but cannot move money or change prices.
                  </p>
                </div>
                <button onClick={handleRevokeAll}
                  className="w-full h-10 bg-rose-950/20 border border-rose-800/30 text-rose-400 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-rose-950/40 transition-all cursor-pointer">
                  Log out all devices
                </button>
                <p className="text-[10px] text-zinc-600">Use if a till is lost/stolen or shared. Ends the session everywhere instantly.</p>
                <MainShopLogin />
                {shopId() && (
                  <button onClick={async () => { if (!(await logOutOfShop())) triggerToast('Some sales are not sent yet. Connect to the internet first.', 'error'); }}
                    className="w-full h-10 border border-white/10 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer">
                    Log out of this shop
                  </button>
                )}
                <div className="rounded-xl border border-white/5 bg-[#0A0A0A] p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Why PIN keeps asking ({lockLog.length})</span>
                    {lockLog.length > 0 && (
                      <button onClick={() => { clearLockLog(); setLockLog([]); }}
                        className="text-[9px] font-black uppercase text-zinc-500 hover:text-white cursor-pointer">Clear</button>
                    )}
                  </div>
                  {isRapidRelock(lockLog) && (
                    <p className="text-[10px] font-bold text-amber-300">Locking repeatedly — {lockLog[0]?.reason} is the likely cause, not a wrong PIN.</p>
                  )}
                  {lockLog.length === 0 ? (
                    <p className="text-[10px] text-zinc-600">No recent locks recorded.</p>
                  ) : (
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {lockLog.slice(0, 5).map((e, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 text-[10px] font-bold">
                          <span className="text-zinc-300 truncate">{e.reason}</span>
                          <span className="text-zinc-600 shrink-0">{formatTime(e.at)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
</div>
              )}
              </SettingsSection>
              {showAdvancedSettings && (
              <SettingsSection id="set-look" icon={Palette} title="Look & feel" hint="Colours, text size, sounds, tour"
                open={settingsSection === 'look'} onToggle={() => toggleSettingsSection('look')}>
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1 flex-wrap">
                  <Palette className="w-3.5 h-3.5 text-gold-brand" /> Color Theme
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {THEMES_LIST.map(t => (
                    <button key={t.id} onClick={() => setSettings(prev => ({ ...prev, themeId: t.id }))}
                      className={`px-2.5 py-2 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${settings.themeId === t.id ? 'bg-white/5 text-white border-gold-brand' : 'bg-transparent text-zinc-500 border-white/5 hover:text-zinc-300'}`}
                      style={{ borderColor: settings.themeId === t.id ? t.brand : 'transparent' }}>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.brand }}></span>
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>
                <div className="flex gap-2">
                  <button onClick={async () => {
                    const newTheme = theme === 'light' ? 'dark' : 'light';
                    setTheme(newTheme);
                    localStorage.setItem(THEME_KEY, newTheme);
                    if (newTheme === 'dark') {
                      document.documentElement.classList.add('dark');
                    } else {
                      document.documentElement.classList.remove('dark');
                    }
                    document.documentElement.classList.toggle('light-theme', newTheme === 'light');
                  }}
                    className="flex-1 h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-gold-brand/40 transition-all cursor-pointer">
                    {theme === 'light' ? 'Switch to Dark' : 'Switch to Light'}
                  </button>
                  <button onClick={() => setSettings(prev => ({ ...prev, largeText: !prev.largeText }))}
                    title="Bigger text and buttons on this phone, for sunlight and tired eyes. Other tills keep their own size."
                    className={`flex-1 h-10 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${bigText ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-gold-brand/40'}`}>
                    {bigText ? 'Big text: On' : 'Big text: Off'}
                  </button>
                </div>
                <div className="flex gap-2">
                  {([['Sound', sound, toggleSound], ...(canVibrate() ? [['Vibration', vibrate, toggleVibrate]] : [])] as Array<[string, boolean, () => void]>).map(([name, on, toggle]) => (
                    <button key={name} onClick={toggle} aria-pressed={on}
                      className={`flex-1 h-11 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${on ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}`}>
                      {name}: {on ? 'On' : 'Off'}
                    </button>
                  ))}
                </div>
                {isManager && (
                <button onClick={() => setSettings(prev => ({ ...prev, menuMode: isSimpleNav ? 'full' : 'simple' }))}
                  title="Applies to every phone and computer in this shop. Simple shows Sell, Money and More. Full shows all five tabs."
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                  {isSimpleNav ? 'Menu on all devices: Simple' : 'Menu on all devices: Full (5 tabs)'}
                </button>
                )}
                <button onClick={replayTour}
                  title="Walk through the first sale again"
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                  Replay first-sale tour
                </button>
                <button onClick={toggleSimpleTill}
                  title="Attendant mode: hides discounts, quotes and parking on this phone"
                  className={`w-full h-10 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${simpleTill ? 'bg-gold-brand/15 border-gold-brand/50 text-gold-brand' : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-gold-brand/40'}`}>
                  {simpleTill ? 'Simple till: On' : 'Simple till: Off'}
                </button>
              </SettingsSection>
              )}
              {showAdvancedSettings && (
              <SettingsSection id="set-data" icon={Database} title="Data & sync" hint="Backups, sync queue, gaps, exports"
                open={settingsSection === 'data'} onToggle={() => toggleSettingsSection('data')}>
              {isManager && (
                <div className="border-t border-white/5 pt-3 space-y-2">
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Data</label>
                <div className="flex items-center justify-between text-[10px] text-zinc-500 font-bold">
                  <span>Server backup</span>
                  <span>{lastBackupAt ? `Last: ${formatDateTime(lastBackupAt)}` : 'Checking…'}</span>
                </div>
                <button onClick={handleRunBackupNow}
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                  Back up to server now
                </button>
                <div className="flex gap-2">
                  <button onClick={async () => {
                    const before = await outboxCountAsync();
                    const n = await flushOutbox();
                    await refreshOutboxState();
                    const after = await outboxCountAsync();
                    if (n > 0) triggerToast(`Force-synced ${n} change(s)`, 'success');
                    else if (after > 0) {
                      const items = await listOutboxItemsAsync();
                      const sample = items.filter(e => e.status === 'queued' || e.status === 'retrying' || e.status === 'blocked_auth').slice(0, 3).map(e => e.path).join(', ');
                      triggerToast(`Still ${after}/${before} queued (${sample || 'retry'}) — re-enter PIN if needed`, 'error');
                    } else triggerToast(before > 0 ? 'Queue now empty' : 'Nothing pending', 'info');
                    if (n > 0) fetchAllData();
                  }}
                    className="flex-1 h-10 bg-emerald-950/30 border border-emerald-800/40 text-emerald-400 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-emerald-950/50 transition-all cursor-pointer">
                    Force sync now
                  </button>
                  <button onClick={async () => {
                    if (!(await confirmDialog({ title: 'Clear queue', message: `Clear ALL ${outboxCountsState.total} saved sync items? This discards offline edits and their review details.`, confirmLabel: 'Clear all', danger: true }))) return;
                    await clearOutboxAsync();
                    await refreshOutboxState();
                    triggerToast('Queue cleared — refresh to pull latest', 'info');
                  }}
                    className="flex-1 h-10 bg-rose-950/30 border border-rose-800/40 text-rose-400 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-rose-950/50 transition-all cursor-pointer">
                    Clear queue
                  </button>
                </div>
                {outboxPreview.length > 0 && (
                  <div className="rounded-xl border border-amber-800/30 bg-amber-950/20 overflow-hidden">
                    <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300 border-b border-amber-800/20">Sent from this phone — {outboxCountsState.pending} waiting · {outboxCountsState.failed} failed · {outboxCountsState.synced} sent</div>
                    <div className="divide-y divide-white/5 max-h-48 overflow-y-auto">
                      {outboxPreview.map((e) => {
                        const ageMins = Math.max(0, Math.round((Date.now() - (e.statusAt || e.queuedAt)) / 60000));
                        const age = ageMins < 1 ? 'now' : ageMins < 60 ? `${ageMins}m` : `${Math.round(ageMins / 60)}h`;
                        const canRetry = e.status === 'failed' || e.status === 'blocked_auth' || e.status === 'retrying';
                        return (
                          <div key={e.id} className="px-3 py-2 text-[10px] font-bold">
                            <div className="flex items-center gap-2">
                              <span className={`shrink-0 px-1.5 py-0.5 rounded uppercase text-[8px] font-black ${e.status === 'failed' ? 'bg-rose-950 text-rose-300 border border-rose-800' : e.status === 'synced' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-amber-950 text-amber-300 border border-amber-800'}`}>
                                {({ synced: 'sent', queued: 'waiting', blocked_auth: 'sign in' } as Record<string, string>)[e.status] || e.status.replace('_', ' ')}
                              </span>
                              <span className="text-zinc-300 truncate min-w-0">{e.entityLabel || plainChange(e.path)}</span>
                              <span className="text-zinc-500 shrink-0 ml-auto">{age}</span>
                            </div>
                            {e.lastError && <p className="text-rose-300/80 mt-1 truncate">{e.lastError}</p>}
                            <div className="flex gap-2 mt-1">
                              {canRetry && <button onClick={async () => { await retryOutboxEntry(e.id); await refreshOutboxState(); }} className="text-[9px] font-black uppercase text-amber-300 hover:text-white cursor-pointer">Retry</button>}
                              <button onClick={async () => { await dismissOutboxEntryAsync(e.id); await refreshOutboxState(); }} className="text-[9px] font-black uppercase text-zinc-600 hover:text-rose-300 cursor-pointer">Dismiss</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button onClick={async () => {
                      const list = await listOutboxItemsAsync();
                      const oldest = list.find(e => e.status === 'queued' || e.status === 'retrying' || e.status === 'blocked_auth');
                      if (!oldest) return;
                      await dismissOutboxEntryAsync(oldest.id);
                      await refreshOutboxState();
                      triggerToast('Dismissed oldest sync item', 'info');
                    }} className="w-full h-7 text-[9px] font-black uppercase tracking-wider text-amber-400 hover:bg-amber-950/40">Drop the oldest waiting one</button>
                  </div>
                )}
                {syncReview.length > 0 && (
                  <div className="rounded-xl border border-rose-800/30 bg-rose-950/20 overflow-hidden">
                    <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-rose-300 border-b border-rose-800/20 flex items-center justify-between">
                      <span>Needs review — {syncReview.length} refused</span>
                      <button onClick={() => { clearSyncReview(); setSyncReview([]); }}
                        className="text-[9px] font-black uppercase text-zinc-500 hover:text-white cursor-pointer">Clear all</button>
                    </div>
                    <div className="divide-y divide-white/5 max-h-40 overflow-y-auto">
                      {syncReview.slice(0, 10).map((r) => {
                        const m = Math.round((Date.now() - r.at) / 60000);
                        const age = m < 1 ? 'now' : m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`;
                        return (
                          <div key={r.id} className="px-3 py-2 text-[10px] font-bold">
                            <div className="flex items-center gap-2">
                              <span className={`shrink-0 px-1.5 py-0.5 rounded uppercase text-[8px] font-black ${r.kind === 'stock' ? 'bg-amber-950 text-amber-300 border border-amber-800' : 'bg-rose-950 text-rose-300 border border-rose-800'}`}>
                                {r.kind === 'stock' ? 'sold out' : r.kind === 'conflict' ? 'race lost' : 'rejected'}
                              </span>
                              <span className="text-zinc-500 shrink-0 ml-auto">{age}</span>
                            </div>
                            <p className="text-zinc-200 mt-1 leading-snug">{r.summary}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                <p className="text-[10px] font-black text-gold-brand uppercase tracking-widest pt-2">This device &amp; data</p>
                <div>
                  <button onClick={async () => {
                    try {
                      const r = await reconcileApi.check();
                      setReconcileResult(r);
                      const issueCount = r.integrityIssues ?? r.totalMismatches;
                      if (issueCount === 0 && r.negativeStock.length === 0 && r.dupOrderNumbers.length === 0) triggerToast(`Check OK: ${r.salesChecked} sales checked`, 'success');
                      else triggerToast(`Review ${issueCount} sale issue(s) and ${r.negativeStock.length} negative stock row(s)`, 'error');
                    } catch { triggerToast('Check failed — try again', 'error'); }
                  }} className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40">Check gaps (read only)</button>
                  <p className="text-[10px] text-zinc-500 font-bold mt-1.5 leading-snug">Automatic repair is disabled until totals, split payments, stock and closed days can be reviewed and corrected together.</p>
                </div>
                {reconcileResult && (
                  <div className="rounded-xl border border-white/5 bg-[#0A0A0A] p-3 text-[10px] font-bold space-y-2">
                    <div className="text-zinc-300">{reconcileResult.salesChecked} sales checked — {reconcileResult.totalMismatches} total mismatches · {reconcileResult.integrityIssues ?? 0} with any integrity issue</div>
                    {reconcileResult.negativeStock.length > 0 && <div className="text-rose-300">{reconcileResult.negativeStock.slice(0,3).map(s=>`${s.name} (${s.qty})`).join(', ')}</div>}
                    {(reconcileResult.mismatches || []).slice(0, 20).map((m) => (
                      <div key={m.id} className="border-t border-white/5 pt-2">
                        <div className="text-zinc-200">{m.orderNumber} · stored {formatCurrency(m.storedTotal)} · expected {formatCurrency(m.expectedTotal)} · difference {formatCurrency(m.difference)}</div>
                        <div className="text-zinc-500">{m.issues.join(', ')} · discount {formatCurrency(m.discount)}{m.splitSum != null ? ` · split ${formatCurrency(m.splitSum)}` : ''}</div>
                      </div>
                    ))}
                    {reconcileResult.negativeStock.length===0 && (reconcileResult.integrityIssues ?? reconcileResult.totalMismatches)===0 && <div className="text-emerald-300">No gaps</div>}
                  </div>
                )}
                <button onClick={async () => {
                  try {
                    const b = await backupsApi.data();
                    if (!b.data) { triggerToast('No server backup yet — run one first', 'error'); return; }
                    const curProds = products.length;
                    const backupProds = backupTableRows(b.data, 'products');
                    const curSales = sales.length;
                    const backupSales = backupTableRows(b.data, 'sales');
                    const when = b.createdAt ? formatDateTime(b.createdAt) : 'unknown time';
                    triggerToast(`Backup ${b.id || ''} (${when}) — Products: ${backupProds} vs ${curProds} now, Sales: ${backupSales} vs ${curSales} now`, 'info');
                  } catch (err) { triggerToast((err as { message?: string })?.message || 'Backup diff failed', 'error'); }
                }} className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40">Compare with last backup</button>
                <button onClick={handleExportData}
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer flex items-center justify-center gap-2">
                  <Download className="w-4 h-4" /> Download Backup
                </button>
                <div>
                  <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Accountant exports (CSV)</label>
                  <div className="grid grid-cols-3 gap-2 mt-1.5">
                    {([
                      ['Sales', () => salesCsv(sales), 'sales'],
                      ['Stock', () => productsCsv(products), 'stock'],
                      ['Credit', () => creditCsv(creditEats), 'credit'],
                    ] as const).map(([label, build, kind]) => (
                      <button key={kind} onClick={() => {
                        try {
                          const slug = (settings.shopName || 'pos').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
                          const ok = downloadBlob(new Blob([build()], { type: 'text/csv' }), `${slug}-${kind}-${todayLocalKey()}.csv`);
                          triggerToast(ok ? `${label} CSV downloaded` : 'Download failed on this device', ok ? 'success' : 'error');
                        } catch {
                          triggerToast('Export failed', 'error');
                        }
                      }}
                        className="h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-[10px] font-black uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                        {label} CSV
                      </button>
                    ))}
                  </div>
                </div>
                <button onClick={() => restoreInputRef.current?.click()}
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer flex items-center justify-center gap-2">
                  <Download className="w-4 h-4 rotate-180" /> Restore from Backup
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    handleRestoreData(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <p className="text-[10px] text-zinc-600">Restore merges by record ID: rows in the file overwrite the same rows here, nothing is deleted, and PINs, tokens, order numbers and backup flags stay as they are. Download a fresh backup first. Product photos are not inside the file.</p>
              </div>
              )}
              </SettingsSection>
              )}
              {isManager && showAdvancedSettings && (
              <SettingsSection id="set-billing" icon={ReceiptText} title="Subscription" hint="Plan, how to pay, payment claims"
                open={settingsSection === 'billing'} onToggle={() => toggleSettingsSection('billing')}>
                <BillingPanel formatCurrency={formatCurrency} triggerToast={triggerToast} />
              </SettingsSection>
              )}
              {showAdvancedSettings && (<>
              <SyncProductsButton triggerToast={triggerToast} onSynced={() => {
                clearProductsCache();
                const apiCacheKey = `boss_api_cache_/api/products`;
                try { localStorage.removeItem(apiCacheKey); } catch {}
                try {
                  const keys = JSON.parse(localStorage.getItem('boss_api_cache_keys') || '[]');
                  const filtered = keys.filter((k: string) => k !== apiCacheKey);
                  localStorage.setItem('boss_api_cache_keys', JSON.stringify(filtered));
                } catch {}
                fetch('/api/products').then(r => r.json()).then((p: Product[]) => {
                  const enriched = enrichProductsWithIcons(p);
                  setProducts(enriched);
                  saveProducts(enriched);
                }).catch(()=>{});
              }} />
              <div className="border-t border-white/5 pt-3 space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Activity Log</label>
                <button onClick={() => setShowAudit(v => !v)}
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                  {showAudit ? 'Hide' : 'View'} recent activity ({auditEntries.length})
                </button>
                {showAudit && (
                  <div className="space-y-2">
                    <input type="text" value={auditFilter} onChange={e=>setAuditFilter(e.target.value)} placeholder="Filter by action or detail..." className="w-full h-9 bg-[#0A0A0A] border border-white/5 text-xs px-3 rounded-xl text-white placeholder-zinc-600 focus:border-gold-brand outline-none" />
                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {auditEntries.filter(e=> !auditFilter || e.action.toLowerCase().includes(auditFilter.toLowerCase()) || e.detail.toLowerCase().includes(auditFilter.toLowerCase())).map(entry => (
                        <div key={entry.id} className="flex items-start justify-between gap-2 bg-[#0A0A0A] border border-white/5 rounded-xl px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[10px] font-black text-gold-brand uppercase tracking-wider truncate">{entry.action}</p>
                            <p className="text-[9px] text-zinc-500 font-bold truncate">{entry.detail}</p>
                            {entry.requestId && <p className="text-[9px] text-zinc-600 font-mono truncate">trace {entry.requestId}</p>}
                          </div>
                          <span className="text-[9px] text-zinc-600 font-bold shrink-0">
                            {formatTime(entry.at)}
                          </span>
                        </div>
                      ))}
                      {auditEntries.filter(e=> !auditFilter || e.action.toLowerCase().includes(auditFilter.toLowerCase()) || e.detail.toLowerCase().includes(auditFilter.toLowerCase())).length === 0 && (
                        <p className="text-[10px] text-zinc-600 font-bold uppercase text-center py-2">No matching activity</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div className="border-t border-white/5 pt-3 space-y-2">
                <label className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Support</label>
                <div className="flex items-center justify-between text-[10px] text-zinc-500 font-bold">
                  <span>Server</span>
                  <span className={supportReport ? (supportReport.status === 'ready' ? 'text-emerald-300' : 'text-amber-300') : 'text-zinc-600'}>
                    {supportReport ? `${supportReport.status} · build ${supportReport.build} · up ${Math.round(supportReport.uptimeSeconds / 60)}m` : 'Checking…'}
                  </span>
                </div>
                {supportReport && !supportReport.database.ok && (
                  <p className="text-[10px] text-amber-300 font-bold">
                    Server database unreachable ({supportReport.database.error || 'error'}) — sales are being queued on this device
                    {supportReport.traceId ? ` · trace ${supportReport.traceId}` : ''}
                  </p>
                )}
                <div className="flex items-center justify-between text-[10px] text-zinc-500 font-bold">
                  <span>Error reports on this device</span>
                  <span>{clientErrors.length} kept</span>
                </div>
                {clientErrors.slice(0, 3).map(row => (
                  <div key={row.id} className="bg-[#0A0A0A] border border-white/5 rounded-xl px-3 py-2 text-[10px] font-bold">
                    <p className="text-zinc-300 truncate">{row.msg}</p>
                    <p className="text-[9px] text-zinc-600 font-bold">
                      {row.kind} · {formatDateTime(row.at)}
                      {row.sent ? ' · reported' : ' · waiting for signal'}
                      {row.traceId ? ` · trace ${row.traceId}` : ''}
                    </p>
                  </div>
                ))}
                <button onClick={async () => {
                  const summary = supportSummary({
                    serverBuild: supportReport?.build,
                    serverStatus: supportReport?.status,
                    traceId: supportReport?.traceId || clientErrors.find(r => r.traceId)?.traceId,
                    // The lock history is the first thing anyone diagnosing a
                    // "it keeps asking for my PIN" report needs, and QA.md
                    // promised it was attached. Now it is.
                    lockHistory: lockLog.slice(0, 5).map(l => l.reason).join(' | ') || 'none',
                    signedInAs: activeStaff ? `${activeStaff.name} (${isManager ? 'manager' : 'cashier'})` : 'till only',
                  });
                  // This button is how a problem report gets its context, so it
                  // must not come back empty on an older phone: the selection
                  // fallback is used when the clipboard API refuses.
                  const copied = await copyText(summary);
                  if (copied) {
                    triggerToast('Support details copied', 'success');
                  } else {
                    setSupportFallbackText(summary);
                    triggerToast('Copy blocked — the details are shown below so they can be pasted', 'error');
                  }
                }} className="w-full h-10 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-gold-brand/40 transition-all cursor-pointer">
                  Copy support details
                </button>
                {supportFallbackText && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold text-amber-300 uppercase">Copy was blocked — select and send these</p>
                    <textarea readOnly value={supportFallbackText} onFocus={(e) => e.currentTarget.select()}
                      className="w-full h-28 bg-[#0A0A0A] border border-white/5 text-[10px] text-zinc-400 rounded-xl p-2 font-mono outline-none" />
                    <button onClick={() => setSupportFallbackText('')}
                      className="h-8 px-3 bg-zinc-900 border border-zinc-800 text-zinc-400 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer">
                      Hide
                    </button>
                  </div>
                )}
              </div>
              </>)}
            </>)}
            </div>
            <button onClick={() => { setIsSettingsOpen(false); triggerToast("Settings saved!", "success"); }}
              className="w-full mt-6 h-11 shrink-0 bg-gold-brand text-black font-black uppercase tracking-widest rounded-2xl text-xs hover:opacity-90 active:scale-98 transition-all font-display">
              Done
            </button>
            {showAdvancedSettings && (
            <p className="text-center text-[9px] text-zinc-600 font-bold uppercase tracking-widest mt-2">
              Build {typeof __BUILD_COMMIT__ === 'string' && __BUILD_COMMIT__ !== 'dev' ? __BUILD_COMMIT__.slice(0, 7) : 'dev'}
            </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
