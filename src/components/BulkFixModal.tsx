import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { localDayKey, todayLocalKey } from '../utils/dates';
import { entryDays } from '../utils/redate';

export type BulkKind = 'sales' | 'expenses';
export interface BulkRow { id: string; timestamp: string; label: string; amount: number; by: string }

interface Props {
  rows: Record<BulkKind, BulkRow[]>;
  startKind: BulkKind;
  formatCurrency: (n: number) => string;
  onMove: (kind: BulkKind, ids: string[], day: string) => Promise<boolean>;
  onDelete: (kind: BulkKind, ids: string[]) => Promise<boolean>;
  onClose: () => void;
}

export default function BulkFixModal({ rows, startKind, formatCurrency, onMove, onDelete, onClose }: Props) {
  const [kind, setKind] = useState<BulkKind>(startKind);
  const [onDay, setOnDay] = useState('');
  const [newDay, setNewDay] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const days = useMemo(() => entryDays(rows[kind]), [rows, kind]);
  const shown = useMemo(
    () => rows[kind]
      .filter(r => !onDay || localDayKey(r.timestamp) === onDay)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 500),
    [rows, kind, onDay],
  );
  // Only what is on screen is ever changed: a tick hidden by the filter does not count.
  const chosen = shown.filter(r => picked.has(r.id));
  const total = chosen.reduce((a, r) => a + r.amount, 0);
  const allTicked = shown.length > 0 && chosen.length === shown.length;

  const run = async (job: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    try {
      if (await job()) setPicked(new Set());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] bg-black/80 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label="Fix many entries">
      <div className="w-full sm:max-w-xl h-[92vh] sm:h-[85vh] flex flex-col bg-[#141414] border border-white/10 rounded-t-3xl sm:rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-white uppercase tracking-wider">Fix many entries</h2>
          <button onClick={onClose} aria-label="Close" className="touch-target p-2 text-zinc-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['sales', 'expenses'] as const).map(k => (
            <button key={k} onClick={() => { setKind(k); setOnDay(''); setPicked(new Set()); }} aria-pressed={kind === k}
              className={`h-11 rounded-xl text-xs font-black uppercase tracking-wider border cursor-pointer ${kind === k ? 'bg-gold-brand border-gold-brand text-black' : 'border-white/10 text-zinc-400'}`}>
              {k === 'sales' ? 'Sales' : 'Spending'}
            </button>
          ))}
        </div>
        <label className="block text-[11px] font-bold text-zinc-400 uppercase">
          Entries dated
          <select value={onDay} onChange={e => { setOnDay(e.target.value); setPicked(new Set()); }}
            className="mt-1 w-full h-11 bg-[#0A0A0A] border border-white/10 rounded-xl px-3 text-sm text-white">
            <option value="">Any day</option>
            {days.map(d => <option key={d.day} value={d.day}>{d.day.split('-').reverse().join('/')} — {d.count}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-3 px-3 py-2 text-xs font-black text-white uppercase cursor-pointer">
          <input type="checkbox" checked={allTicked} onChange={() => setPicked(allTicked ? new Set() : new Set(shown.map(r => r.id)))} className="w-5 h-5 accent-amber-400" />
          Tick all {shown.length}
        </label>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
          {shown.map(r => (
            <label key={r.id} className="flex items-center gap-3 bg-[#0A0A0A] rounded-xl px-3 py-2 cursor-pointer">
              <input type="checkbox" checked={picked.has(r.id)} className="w-5 h-5 accent-amber-400 shrink-0"
                onChange={() => setPicked(prev => { const next = new Set(prev); if (next.has(r.id)) next.delete(r.id); else next.add(r.id); return next; })} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-white truncate">{r.label}</span>
                <span className="block text-[11px] text-zinc-500 font-bold">{localDayKey(r.timestamp).split('-').reverse().join('/')}{r.by ? ` • ${r.by}` : ''}</span>
              </span>
              <span className="text-sm font-black text-white tabular-nums whitespace-nowrap">{formatCurrency(r.amount)}</span>
            </label>
          ))}
          {shown.length === 0 && <p className="text-center text-xs text-zinc-500 font-bold py-8">Nothing here</p>}
        </div>
        <div className="space-y-2 border-t border-white/10 pt-3">
          <p className="text-xs font-bold text-zinc-300">{chosen.length} ticked{chosen.length ? ` • ${formatCurrency(total)}` : ''}</p>
          <div className="flex gap-2">
            <input type="date" value={newDay} max={todayLocalKey()} onChange={e => setNewDay(e.target.value)} aria-label="Correct date"
              className="flex-1 min-w-0 h-11 bg-[#0A0A0A] border border-white/10 rounded-xl px-3 text-sm text-white" />
            <button disabled={busy || !chosen.length || !newDay || newDay > todayLocalKey()}
              onClick={() => run(() => onMove(kind, chosen.map(r => r.id), newDay))}
              className="h-11 px-4 rounded-xl bg-gold-brand text-black text-xs font-black uppercase tracking-wider disabled:opacity-40 cursor-pointer">
              Change date
            </button>
          </div>
          <button disabled={busy || !chosen.length} onClick={() => run(() => onDelete(kind, chosen.map(r => r.id)))}
            className="w-full h-11 rounded-xl border border-rose-800/60 text-rose-400 text-xs font-black uppercase tracking-wider disabled:opacity-40 cursor-pointer">
            {busy ? 'Working…' : `Delete ${chosen.length || ''} ticked`}
          </button>
        </div>
      </div>
    </div>
  );
}
