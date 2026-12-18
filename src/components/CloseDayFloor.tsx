import { useEffect, useState } from 'react';
import type { Sale } from '../types';
import { billApi } from '../api';
import { billTotal, type OpenBill } from '../utils/openBills';
import { totalsBySeller } from '../utils/floor';

// Two things a restaurant checks before closing: tables that have not paid, and
// how much each person collected.
export default function CloseDayFloor({ sales, dayKey, branch, fmt }: {
  sales: Sale[]; dayKey: string; branch: string; fmt: (v: number) => string;
}) {
  const [bills, setBills] = useState<OpenBill[]>([]);
  useEffect(() => {
    let live = true;
    billApi.list(branch).then(list => { if (live && Array.isArray(list)) setBills(list); }).catch(() => {});
    return () => { live = false; };
  }, [branch]);
  const sellers = totalsBySeller(sales, dayKey);
  if (bills.length === 0 && sellers.length < 2) return null;
  return (
    <section className="space-y-2">
      {bills.length > 0 && (
        <div role="alert" className="boss-card p-4 border border-amber-600/40">
          <p className="text-xs font-black text-amber-400 uppercase tracking-wider">
            {bills.length} bill{bills.length === 1 ? '' : 's'} not paid • {fmt(bills.reduce((s, b) => s + billTotal(b.items), 0))}
          </p>
          <p className="mt-1 text-xs text-zinc-400 font-bold">{bills.map(b => b.name).join(', ')}. Collect or remove them on the Sell screen.</p>
        </div>
      )}
      {sellers.length >= 2 && (
        <div className="boss-card p-4 space-y-2">
          <p className="text-xs font-black text-zinc-400 uppercase tracking-wider">Sold today, by person</p>
          {sellers.map(s => (
            <div key={s.name} className="border-t border-white/5 pt-2">
              <div className="flex justify-between gap-2 text-sm font-black text-white">
                <span className="truncate">{s.name}</span><span className="tabular-nums shrink-0">{fmt(s.total)}</span>
              </div>
              <p className="text-[11px] text-zinc-500 font-bold">Cash {fmt(s.cash)} • Phone money {fmt(s.mobile)} • Credit {fmt(s.credit)}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
