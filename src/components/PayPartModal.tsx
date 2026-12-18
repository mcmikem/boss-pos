import { useState } from 'react';
import type { SaleItem } from '../types';
import { billTotal, splitBillLines } from '../utils/openBills';

export default function PayPartModal({ items, formatCurrency, onClose, onConfirm }: {
  items: SaleItem[];
  formatCurrency: (v: number) => string;
  onClose: () => void;
  onConfirm: (payNow: SaleItem[], rest: SaleItem[]) => void;
}) {
  const [take, setTake] = useState<number[]>(() => items.map(() => 0));
  const { payNow, rest } = splitBillLines(items, take);
  const change = (index: number, by: number) =>
    setTake(prev => prev.map((n, i) => (i === index ? Math.min(items[i].qty, Math.max(0, n + by)) : n)));
  return (
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-end sm:items-center justify-center p-4" role="dialog" aria-label="Pay part of the bill">
      <div className="boss-card w-full max-w-md max-h-[85vh] flex flex-col p-4 gap-3 bg-zinc-950">
        <p className="text-sm font-black text-white uppercase tracking-wider">What is being paid now?</p>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {items.map((item, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="flex-1 min-w-0 text-xs font-bold text-white">{item.productName} <span className="text-zinc-500">of {item.qty}</span></span>
              <button type="button" onClick={() => change(i, -1)} aria-label={`Fewer ${item.productName}`}
                className="h-11 w-11 rounded-xl border border-white/10 text-zinc-300 font-black cursor-pointer">−</button>
              <span className="w-8 text-center text-sm font-black text-white tabular-nums">{take[i]}</span>
              <button type="button" onClick={() => change(i, 1)} aria-label={`More ${item.productName}`}
                className="h-11 w-11 rounded-xl border border-white/10 text-zinc-300 font-black cursor-pointer">+</button>
            </div>
          ))}
        </div>
        <p className="text-xs font-bold text-zinc-400">Paying {formatCurrency(billTotal(payNow))} • left on the bill {formatCurrency(billTotal(rest))}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className="h-12 rounded-xl border border-white/10 text-zinc-300 text-xs font-black uppercase cursor-pointer">Cancel</button>
          <button type="button" disabled={payNow.length === 0 || rest.length === 0} onClick={() => onConfirm(payNow, rest)}
            className="h-12 rounded-xl bg-gold-brand text-black text-xs font-black uppercase disabled:opacity-40 cursor-pointer">Pay these</button>
        </div>
      </div>
    </div>
  );
}
