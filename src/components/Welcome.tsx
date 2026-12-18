// The whole of onboarding: the owner checks their prices and starts selling.
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { productApi } from '../api';
import type { Product } from '../types';
import InstallApp from './InstallApp';

const FLAG = 'boss_pos_welcome';
export const needsWelcome = () => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } };
export const askWelcome = () => { try { localStorage.setItem(FLAG, '1'); } catch {} };

const box = 'h-12 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 text-base text-white outline-none focus:border-gold-brand min-w-0';
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 9);
const blank = () => ({ name: '', price: '', qty: '' });

export default function Welcome({ onDone }: { onDone: () => void }) {
  const [items, setItems] = useState<Product[] | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [added, setAdded] = useState([blank()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    productApi.list().then(setItems).catch(() => setItems([]));
  }, []);

  if (!items) return <div className="fixed inset-0 z-[150] bg-[#0A0A0A]" />;
  // A shop with nothing yet sells goods it has to count; the others start
  // with made-to-order things, which have no stock.
  const goods = items.length === 0;

  const finish = () => {
    try { localStorage.removeItem(FLAG); } catch {}
    onDone();
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      for (const p of items) {
        const price = Number(prices[p.id]);
        if (price > 0 && price !== p.price) await productApi.update({ ...p, price });
      }
      for (const row of added) {
        if (!row.name.trim() || !(Number(row.price) > 0)) continue;
        await productApi.create({
          id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          name: row.name.trim(), category: items[0]?.category || 'General', price: Number(row.price), cost: 0,
          stockQty: goods ? Number(row.qty) || 0 : 0, lowStockThreshold: goods ? 3 : 0, isService: !goods,
        });
      }
      finish();
    } catch {
      setError('Not saved. Check your internet and try again.');
      setBusy(false);
    }
  };

  const change = (i: number, key: 'name' | 'price' | 'qty', value: string) =>
    setAdded((rows) => rows.map((r, n) => (n === i ? { ...r, [key]: value } : r)));

  return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-[#0A0A0A]">
      <div className="flex-1 overflow-y-auto px-4 pt-6 pb-4">
        <div className="mx-auto max-w-sm space-y-4">
          <div>
            <h1 className="text-2xl font-black text-white">{goods ? 'What do you sell?' : 'Check your prices'}</h1>
            <p className="text-sm text-zinc-400 mt-1">{goods ? 'Add a few things. You can add more later.' : 'Tap a price to change it.'}</p>
          </div>
          {items.map((p) => (
            <label key={p.id} className="flex items-center gap-3">
              <span className="flex-1 min-w-0 text-base font-bold text-white">{p.name}</span>
              <input className={`${box} w-28 text-right`} inputMode="numeric" aria-label={`Price of ${p.name}`}
                value={prices[p.id] ?? String(p.price)} onChange={(e) => setPrices((v) => ({ ...v, [p.id]: digits(e.target.value) }))} />
            </label>
          ))}
          {added.map((row, i) => (
            <div key={i} className="flex gap-2">
              <input className={`${box} flex-1`} placeholder="Item name" aria-label="Item name" value={row.name} onChange={(e) => change(i, 'name', e.target.value)} />
              <input className={`${box} w-24`} placeholder="Price" aria-label="Item price" inputMode="numeric" value={row.price} onChange={(e) => change(i, 'price', digits(e.target.value))} />
              {goods && <input className={`${box} w-16`} placeholder="Qty" aria-label="How many you have" inputMode="numeric" value={row.qty} onChange={(e) => change(i, 'qty', digits(e.target.value))} />}
            </div>
          ))}
          <button type="button" onClick={() => setAdded((rows) => [...rows, blank()])} className="flex items-center gap-2 h-11 text-sm font-bold text-gold-brand">
            <Plus className="w-4 h-4" /> Add another
          </button>
        </div>
      </div>
      <div className="border-t border-white/5 px-4 py-3">
        <div className="mx-auto max-w-sm">
          <InstallApp />
          {error && <p role="alert" className="text-sm text-rose-400 mb-2">{error}</p>}
          <button onClick={() => void save()} disabled={busy} className="w-full h-14 rounded-2xl bg-gold-brand text-black text-base font-black disabled:opacity-50">
            {busy ? 'Saving…' : 'Start selling'}
          </button>
          <button onClick={finish} disabled={busy} className="w-full h-10 text-sm text-zinc-500">Skip</button>
        </div>
      </div>
    </div>
  );
}
