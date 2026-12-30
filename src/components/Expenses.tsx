import { useState, useMemo, useEffect, useRef } from 'react';
import { Wallet, Coins, Plus, Trash2, X, Settings2, Hash, Check, Edit2, TrendingDown } from 'lucide-react';
import type { Expense, Product } from '../types';
import { t, pick } from '../utils/i18n';
import QuickExpenseModal from './QuickExpenseModal';
import ExpenseDetailModal from './ExpenseDetailModal';
import { localDayKey, localMonthKey, todayLocalKey, formatDate } from '../utils/dates';
import { pushNotice } from '../utils/notifications';
import { MoneyHero, MoneyStat } from './Design';

interface ExpensesProps {
  /** Managers only: change the date of, or delete, many entries at once. */
  onFixMany?: () => void;
  expenses: Expense[];
  expenseCategories: string[];
  products: Product[];
  onAddExpense: (expense: Expense) => void | boolean | Promise<void | boolean>;
  onDeleteExpense: (expenseId: string) => void | boolean | Promise<void | boolean>;
  onAddExpenseCategory: (name: string) => void | boolean | Promise<void | boolean>;
  onUpdateExpenseCategory: (oldName: string, newName: string) => void | boolean | Promise<void | boolean>;
  onDeleteExpenseCategory: (name: string) => void | boolean | Promise<void | boolean>;
  onUpdateProduct?: (p: Product) => void | boolean | Promise<void | boolean>;
  formatCurrency: (val: number) => string;
  triggerToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  lang?: unknown;
}

type TimeFilter = 'today' | 'week' | 'month' | 'all';

const FILTERS: { key: TimeFilter; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: '7 Days' },
  { key: 'month', label: 'This Month' },
  { key: 'all', label: 'All' },
];

const BREAKDOWN_COLORS = [
  'bg-rose-500',
  'bg-amber-500',
  'bg-emerald-500',
  'bg-blue-500',
  'bg-violet-500',
  'bg-cyan-500',
  'bg-pink-500',
  'bg-lime-500',
];

export default function Expenses({
  expenses, expenseCategories, products,
  onAddExpense, onDeleteExpense,
  onAddExpenseCategory, onUpdateExpenseCategory, onDeleteExpenseCategory,
  onUpdateProduct,
  formatCurrency, triggerToast, lang, onFixMany,
}: ExpensesProps) {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [showQuickExpense, setShowQuickExpense] = useState(false);
  const [showCatManager, setShowCatManager] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [catNew, setCatNew] = useState('');
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [editingCatVal, setEditingCatVal] = useState('');
  const [deleteCatConfirm, setDeleteCatConfirm] = useState<string | null>(null);
  // Two-tap delete: the trash icon arms ("Sure?") before anything is removed,
  // so a stray tap can't silently wipe a receipt.
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const deleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (deleteTimer.current) clearTimeout(deleteTimer.current); }, []);

  // Rent is the forgotten expense: one gentle bell nudge per month until a
  // Rent-category expense lands in the current month.
  useEffect(() => {
    try {
      const month = localMonthKey(new Date().toISOString());
      const paid = expenses.some(e => localMonthKey(e.timestamp) === month && (e.category || '').toLowerCase() === 'rent');
      if (!paid) {
        pushNotice('info', 'Rent not logged yet this month',
          'Shops bleed quietly on rent. Log it below so profit stays honest.',
          `rent:${month}`);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const armDelete = (id: string) => {
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    setDeleteConfirmId(id);
    deleteTimer.current = setTimeout(() => setDeleteConfirmId(null), 4000);
  };

  const timeRange = useMemo(() => {
    switch (timeFilter) {
      case 'today': {
        const today = todayLocalKey();
        return { label: 'Today', filter: (ts: string) => localDayKey(ts) === today };
      }
      case 'week': {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - 7);
        return { label: 'Last 7 days', filter: (ts: string) => new Date(ts) >= cutoff };
      }
      case 'month': {
        const month = localMonthKey(new Date().toISOString());
        return { label: 'This month', filter: (ts: string) => localMonthKey(ts) === month };
      }
      default:
        return { label: pick(lang, 'All time', 'Ebiro byonna'), filter: () => true };
    }
  }, [timeFilter]);

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter(e => timeRange.filter(e.timestamp))
      .filter(e => !categoryFilter || e.category === categoryFilter)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [expenses, timeRange, categoryFilter]);

  const totalSpent = useMemo(() => {
    return filteredExpenses.reduce((acc, e) => acc + e.amount, 0);
  }, [filteredExpenses]);

  const categoryBreakdown = useMemo(() => {
    const map: { [key: string]: { total: number; count: number } } = {};
    filteredExpenses.forEach(e => {
      if (!map[e.category]) map[e.category] = { total: 0, count: 0 };
      map[e.category].total += e.amount;
      map[e.category].count += 1;
    });
    return Object.entries(map)
      .map(([category, data]) => ({ category, ...data }))
      .sort((a, b) => b.total - a.total);
  }, [filteredExpenses]);

  const topCategory = categoryBreakdown[0] || null;
  const maxCategoryTotal = categoryBreakdown[0]?.total || 1;

  const handleAddCat = () => {
    const name = catNew.trim();
    if (!name) { triggerToast('Category name is required', 'error'); return; }
    if (expenseCategories.includes(name)) { triggerToast('Category already exists', 'error'); return; }
    const written = onAddExpenseCategory(name);
    setCatNew('');
    // Spend categories are a shop setting. For a seller the label lands when
    // they next log an expense in it, but it is not saved for everyone — say so
    // rather than implying the shop changed.
    triggerToast(
      written === false
        ? `"${name}" added on this phone — the shop list is changed by a manager`
        : `Added "${name}" category`,
      written === false ? 'info' : 'success',
    );
  };

  const handleSaveEditCat = () => {
    if (!editingCat) return;
    const name = editingCatVal.trim();
    if (!name) { triggerToast('Category name is required', 'error'); return; }
    if (name !== editingCat && expenseCategories.includes(name)) { triggerToast('Category already exists', 'error'); return; }
    onUpdateExpenseCategory(editingCat, name);
    setEditingCat(null);
  };

  const handleDeleteCat = (name: string) => {
    const written = onDeleteExpenseCategory(name);
    setDeleteCatConfirm(null);
    triggerToast(written === false ? `Removed from this phone only — a manager changes the shop list` : `Deleted "${name}"`, 'info');
  };

  return (
    <div className="space-y-5" id="expenses-tab-content">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-rose-950/40 border border-rose-800/40 flex items-center justify-center">
            <Wallet className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white uppercase tracking-tight font-display">{t(lang, 'expenses')}</h2>
            <p className="text-xs text-zinc-500 font-bold">{timeRange.label} • {filteredExpenses.length} {filteredExpenses.length === 1 ? 'entry' : 'entries'}</p>
          </div>
        </div>
        <button onClick={() => setShowQuickExpense(true)}
          className="h-11 px-4 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer touch-target">
          <Plus className="w-4 h-4" /> {t(lang, 'logExpense')}
        </button>
      </div>

      {/* Time filter */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {FILTERS.map(f => (
          <button key={f.key} onClick={() => setTimeFilter(f.key)}
            className={`py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all border whitespace-nowrap cursor-pointer active:scale-95 shrink-0 min-h-[44px] ${
              timeFilter === f.key
                ? 'bg-gold-brand border-gold-brand text-black'
                : 'bg-[#141414]/60 border-white/5 text-zinc-400 hover:text-zinc-200'
            }`}>
            {pick(lang, f.label, ({ today: 'Leero', week: 'Ennaku 7', month: 'Omwezi guno', all: 'Byonna' } as const)[f.key])}
          </button>
        ))}
      </div>

      {/* Summary */}
      <section className="grid grid-cols-2 gap-3" aria-label="Spending at a glance">
        <div className="boss-card p-4 border-l-4 border-l-rose-500 flex flex-col justify-between">
          <MoneyHero
            label={t(lang, 'totalSpent')}
            value={formatCurrency(totalSpent)}
            sub={`${filteredExpenses.length} ${filteredExpenses.length === 1 ? 'entry' : 'entries'}`}
            tone="rose"
            title={formatCurrency(totalSpent)}
          />
        </div>
        <div className="boss-card p-4 border-l-4 border-l-amber-500 flex flex-col justify-between">
          {topCategory ? (
            <MoneyStat
              label={t(lang, 'topExpense')}
              value={topCategory.category}
              sub={`${formatCurrency(topCategory.total)} • ${topCategory.count}×`}
              tone="white"
            />
          ) : (
            <MoneyStat label={t(lang, 'topExpense')} value="—" />
          )}
        </div>
      </section>

      {/* What's taking most — tap a row to drill into that category */}
      <section className="boss-card p-5 rounded-2xl">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-widest flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-rose-400" /> {pick(lang, 'Where the money goes', 'Ssente gye zigenda')}
          </h3>
          <button onClick={() => setShowCatManager(true)}
            className="flex items-center gap-1 text-[10px] text-zinc-500 hover:text-gold-brand font-bold uppercase tracking-wider transition-colors cursor-pointer">
            <Settings2 className="w-3.5 h-3.5" /> {pick(lang, 'Manage Categories', 'Ebika')}
          </button>
        </div>
        {categoryBreakdown.length > 0 && <p className="text-xs text-zinc-500 mb-4">{pick(lang, 'Tap one to see only its receipts.', 'Koona ku kimu olabe lisiiti zaakyo.')}</p>}
        {categoryBreakdown.length === 0 ? (
          <div className="text-center py-8">
            <Coins className="w-10 h-10 text-zinc-700 mx-auto mb-2" />
            <p className="text-xs text-zinc-500 font-bold uppercase">No expenses in this period</p>
          </div>
        ) : (
          <div className="space-y-3">
            {categoryBreakdown.map((cat, idx) => {
              const pct = totalSpent > 0 ? Math.round((cat.total / totalSpent) * 100) : 0;
              const barPct = Math.max(6, Math.round((cat.total / maxCategoryTotal) * 100));
              const color = BREAKDOWN_COLORS[idx % BREAKDOWN_COLORS.length];
              const active = categoryFilter === cat.category;
              return (
                <button
                  key={cat.category}
                  onClick={() => setCategoryFilter(prev => (prev === cat.category ? null : cat.category))}
                  className={`w-full text-left rounded-xl px-2 py-1.5 -mx-2 transition-all cursor-pointer ${active ? 'bg-white/[0.04] ring-1 ring-gold-brand/40' : 'hover:bg-white/[0.02]'}`}
                  title={`Show only ${cat.category}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full ${color} shrink-0`}></span>
                      <span className="text-xs font-bold text-white uppercase truncate">{cat.category}{active ? ' ✓' : ''}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-black text-zinc-300 font-mono">{pct}%</span>
                      <span className="text-xs font-black text-rose-400 font-display">{formatCurrency(cat.total)}</span>
                    </div>
                  </div>
                  <div className="h-2 bg-zinc-900 rounded-full overflow-hidden">
                    <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${barPct}%` }} />
                  </div>
                  <p className="text-[10px] text-zinc-600 font-bold mt-0.5 uppercase">{pick(lang, `${cat.count} ${cat.count === 1 ? 'entry' : 'entries'} • tap to ${active ? 'show all' : 'filter'}`, `emirundi ${cat.count} • koona ${active ? 'olabe byonna' : 'olondemu'}`)}</p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* History — every row opens the full receipt as it was sent */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-widest">
            {t(lang, 'history')} ({categoryFilter || (timeFilter === 'all' ? pick(lang, 'all', 'byonna') : timeRange.label)}) • {t(lang, 'tapRowDetails')}
          </h3>
          {categoryFilter && (
            <button onClick={() => setCategoryFilter(null)}
              className="text-[10px] font-black uppercase text-gold-brand hover:text-gold-light cursor-pointer shrink-0 ml-2">
              Clear {categoryFilter} ✕
            </button>
          )}
          {onFixMany && (
            <button onClick={onFixMany}
              className="shrink-0 ml-2 h-11 px-3 bg-zinc-900 border border-zinc-800 text-zinc-300 font-black uppercase tracking-wider rounded-xl text-xs whitespace-nowrap hover:border-gold-brand/40 cursor-pointer">
              {pick(lang, 'Fix many', 'Golola bingi')}
            </button>
          )}
        </div>
        {filteredExpenses.length === 0 ? (
          <div className="boss-card p-6 text-center">
            <p className="text-zinc-500 text-xs font-bold uppercase">
              {categoryFilter ? `No ${categoryFilter} expenses in this period.` : 'No expenses recorded.'}
            </p>
            {categoryFilter ? (
              <button onClick={() => setCategoryFilter(null)}
                className="mt-3 h-11 px-5 border border-zinc-700 text-zinc-300 font-black uppercase tracking-wider rounded-xl text-xs hover:border-gold-brand hover:text-gold-brand active:scale-95 transition-all cursor-pointer">
                Show all
              </button>
            ) : (
              <button onClick={() => setShowQuickExpense(true)}
                className="mt-3 h-11 px-5 bg-gold-brand text-black font-black uppercase tracking-wider rounded-xl text-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer">
                Log your first expense
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredExpenses.slice(0, 100).map(exp => (
              <button key={exp.id} onClick={() => setSelectedExpense(exp)}
                className="w-full boss-card flex items-center justify-between p-4 rounded-xl group text-left hover:border-rose-500/30 transition-all cursor-pointer active:scale-[0.99]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 border border-rose-900/40 bg-rose-950/20 rounded flex items-center justify-center text-rose-400 shrink-0">
                    <Coins className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white uppercase truncate">{exp.description}</p>
                    <p className="text-xs text-zinc-500 font-bold mt-0.5 uppercase truncate">
                      {exp.category} • {formatDate(exp.timestamp)} • {exp.staffName ? exp.staffName : pick(lang, 'unattributed', 'tekimanyiddwa')} • {pick(lang, 'tap for receipt', 'koona olabe lisiiti')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <p className="text-sm font-black text-rose-400 font-display">-{formatCurrency(exp.amount)}</p>
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={deleteConfirmId === exp.id ? 'Tap again to confirm delete' : 'Delete expense'}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (deleteConfirmId !== exp.id) { armDelete(exp.id); return; }
                      if (deleteTimer.current) clearTimeout(deleteTimer.current);
                      setDeleteConfirmId(null);
                      // Wait for the server. "Deleted" used to be announced
                      // before the ask, so a refusal showed the row snapping
                      // back under a message saying it was gone.
                      if ((await onDeleteExpense(exp.id)) === false) return;
                      triggerToast('Deleted expense', 'info');
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      e.stopPropagation();
                      if (deleteConfirmId !== exp.id) { armDelete(exp.id); return; }
                      setDeleteConfirmId(null);
                      onDeleteExpense(exp.id);
                    }}
                    className={`px-2 py-1.5 text-[10px] font-black uppercase tracking-wider transition-all rounded-lg cursor-pointer touch-target ${
                      deleteConfirmId === exp.id
                        ? 'bg-rose-600 text-white'
                        : 'text-zinc-600 hover:text-rose-400 hover:bg-rose-950/30'
                    }`}
                  >
                    {deleteConfirmId === exp.id ? t(lang, 'sure') : <Trash2 className="w-3.5 h-3.5" />}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <ExpenseDetailModal
        expense={selectedExpense}
        formatCurrency={formatCurrency}
        onClose={() => setSelectedExpense(null)}
        onDelete={async (id) => { if ((await onDeleteExpense(id)) === false) return; triggerToast('Deleted expense', 'info'); }}
        lang={lang}
      />

      {/* Category manager */}
      {showCatManager && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="boss-card w-full max-w-md p-6 bg-zinc-950 border border-white/5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-white/5">
              <h3 className="text-sm font-black text-white uppercase tracking-wider font-display flex items-center gap-2">
                <Hash className="w-5 h-5 text-gold-brand" /> Expense Categories
              </h3>
              <button onClick={() => setShowCatManager(false)} className="p-1 text-zinc-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex gap-2">
              <input type="text" value={catNew} onChange={(e) => setCatNew(e.target.value)}
                placeholder="New category..." onKeyDown={(e) => e.key === 'Enter' && handleAddCat()}
                className="flex-1 bg-zinc-900 border border-zinc-800 text-gold-light rounded-xl h-10 px-3 text-xs focus:border-gold-brand focus:outline-none" />
              <button onClick={handleAddCat}
                className="h-10 px-4 bg-gold-brand hover:bg-gold-medium text-black font-black uppercase tracking-widest text-xs rounded-xl flex items-center gap-1.5 shadow-lg cursor-pointer">
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {expenseCategories.map(cat => (
                <div key={cat}
                  className="flex items-center justify-between bg-zinc-900/50 border border-zinc-800/60 rounded-xl px-3 py-2.5 group hover:border-zinc-700 transition-colors">
                  {editingCat === cat ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input type="text" value={editingCatVal} onChange={(e) => setEditingCatVal(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSaveEditCat()}
                        className="flex-1 bg-zinc-950 border border-gold-brand/40 text-gold-light rounded-lg h-8 px-2 text-xs focus:outline-none" autoFocus />
                      <button onClick={handleSaveEditCat} className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"><Check className="w-4 h-4" /></button>
                      <button onClick={() => setEditingCat(null)} className="p-1 text-zinc-500 hover:text-zinc-300 cursor-pointer"><X className="w-4 h-4" /></button>
                    </div>
                  ) : deleteCatConfirm === cat ? (
                    <div className="flex items-center justify-between flex-1">
                      <span className="text-xs font-bold text-rose-400 uppercase">Delete "{cat}"?</span>
                      <div className="flex gap-1.5">
                        <button onClick={() => setDeleteCatConfirm(null)}
                          className="px-2.5 h-7 text-[10px] font-bold border border-zinc-800 text-zinc-400 rounded-lg hover:bg-zinc-900 cursor-pointer">Cancel</button>
                        <button onClick={() => handleDeleteCat(cat)}
                          className="px-2.5 h-7 text-[10px] font-black bg-rose-600 text-white rounded-lg hover:bg-rose-500 uppercase cursor-pointer">Delete</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="text-xs font-bold text-zinc-300 uppercase tracking-wide">{cat}</span>
                      <div className="flex items-center gap-1">
                        <button onClick={() => { setEditingCat(cat); setEditingCatVal(cat); }}
                          className="p-1.5 text-zinc-500 hover:text-gold-brand rounded-lg hover:bg-zinc-800/50 transition-all cursor-pointer">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setDeleteCatConfirm(cat)}
                          className="p-1.5 text-zinc-500 hover:text-rose-400 rounded-lg hover:bg-zinc-800/50 transition-all cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="pt-2">
              <button onClick={() => setShowCatManager(false)}
                className="w-full h-11 border border-zinc-800 hover:bg-zinc-900 text-zinc-400 font-bold uppercase tracking-wider text-xs rounded-xl cursor-pointer">Done</button>
            </div>
          </div>
        </div>
      )}

      <QuickExpenseModal
        isOpen={showQuickExpense}
        onClose={() => setShowQuickExpense(false)}
        onAddExpense={onAddExpense}
        products={products}
        expenseCategories={expenseCategories}
        formatCurrency={formatCurrency}
        triggerToast={triggerToast}
        onUpdateProduct={onUpdateProduct}
      />
    </div>
  );
}
