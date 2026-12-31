// The whole of onboarding: the owner checks their prices and starts selling.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { productApi } from '../api';
import type { Product } from '../types';
import { savedLuganda } from '../utils/signupLang';
import { signal } from '../utils/feedback';

const FLAG = 'boss_pos_welcome';
export const needsWelcome = () => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } };
export const askWelcome = () => { try { localStorage.setItem(FLAG, '1'); } catch {} };

const box = 'h-12 rounded-xl bg-[#0A0A0A] border px-3 text-base text-white outline-none focus:border-gold-brand min-w-0';
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 9);
// The id is made with the row, so trying again after a lost connection saves
// the same item and not a second one.
const blank = () => ({ id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, name: '', price: '', qty: '' });

export default function Welcome({ onDone }: { onDone: (added: boolean) => void }) {
  const [items, setItems] = useState<Product[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [added, setAdded] = useState([blank()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The row that still needs something, so it can be outlined.
  const [wrong, setWrong] = useState('');
  const [removed, setRemoved] = useState<string[]>([]);
  const saved = useRef(new Set<string>());
  const say = (en: string, luganda: string) => (savedLuganda() ? luganda : en);

  const load = useCallback(() => {
    setOffline(false);
    productApi.list().then(setItems).catch(() => setOffline(true));
  }, []);
  useEffect(load, [load]);

  const finish = (withItems: boolean) => {
    try { localStorage.removeItem(FLAG); } catch {}
    onDone(withItems);
  };

  if (!items) {
    return (
      <div className="fixed inset-0 z-[150] bg-[#0A0A0A] flex flex-col items-center justify-center gap-4 p-6 text-center">
        {offline ? (
          <>
            <p role="alert" className="text-base font-bold text-white">{say('No internet. Connect and try again.', 'Tewali yintaneeti. Yungako ogezeeko nate.')}</p>
            <button onClick={load} className="h-12 px-6 rounded-xl bg-gold-brand text-black text-base font-black">{say('Try again', 'Gezaako nate')}</button>
            <button onClick={() => finish(false)} className="h-11 text-sm text-zinc-400">{say('Skip', 'Buuka')}</button>
          </>
        ) : <p className="text-sm text-zinc-400">{say('Opening…', 'Tuggulawo…')}</p>}
      </div>
    );
  }
  // A shop with nothing yet sells goods it has to count; the others start
  // with made-to-order things, which have no stock.
  const goods = items.length === 0;
  const kept = items.filter((p) => !removed.includes(p.id));

  const fail = (id: string, message: string) => { signal('error'); setWrong(id); setError(message); };

  const save = async () => {
    setError('');
    setWrong('');
    // Never drop a half-typed item without saying so.
    const rows = added.filter((r) => r.name.trim() || r.price || r.qty);
    for (const row of rows) {
      if (!row.name.trim()) return fail(row.id, say('Type the name of the item.', 'Wandiika erinnya ly’ekintu.'));
      if (!(Number(row.price) > 0)) return fail(row.id, say(`Type the price of ${row.name.trim()}.`, `Wandiika bbeeyi ya ${row.name.trim()}.`));
    }
    for (const p of kept) {
      if (prices[p.id] !== undefined && !(Number(prices[p.id]) > 0)) return fail(p.id, say(`Type the price of ${p.name}, or tap ✕.`, `Wandiika bbeeyi ya ${p.name}, oba koona ✕.`));
    }
    if (!rows.length && !kept.length) return fail(added[0].id, say('Add one thing you sell first.', 'Sooka ogatteko ekintu kimu ky’otunda.'));
    setBusy(true);
    try {
      const once = async (id: string, work: () => Promise<unknown>) => {
        if (saved.current.has(id)) return;
        await work();
        saved.current.add(id);
      };
      for (const id of removed) await once(`x-${id}`, () => productApi.remove(id));
      for (const p of kept) {
        const price = Number(prices[p.id] ?? p.price);
        if (price !== p.price) await once(`${p.id}-${price}`, () => productApi.update({ ...p, price }));
      }
      for (const row of rows) {
        await once(row.id, () => productApi.create({
          id: row.id,
          name: row.name.trim(), category: items[0]?.category || 'General', price: Number(row.price), cost: 0,
          stockQty: goods ? Number(row.qty) || 0 : 0, lowStockThreshold: goods ? 3 : 0, isService: !goods,
        }));
      }
      signal('good');
      finish(true);
    } catch {
      fail('', say('Not saved. Check your internet and try again.', 'Tebiterekeddwa. Kebera yintaneeti ogezeeko nate.'));
      setBusy(false);
    }
  };

  const change = (id: string, key: 'name' | 'price' | 'qty', value: string) => {
    setError('');
    setWrong('');
    setAdded((rows) => rows.map((r) => (r.id === id ? { ...r, [key]: value } : r)));
  };
  const edge = (id: string) => (wrong === id ? 'border-rose-500' : 'border-white/10');
  const name = 'block text-sm font-bold text-zinc-300 mb-1';

  return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-[#0A0A0A]">
      <div className="flex-1 overflow-y-auto px-4 pt-6 pb-4">
        <div className="mx-auto max-w-sm space-y-4">
          <div>
            <h1 className="text-2xl font-black text-white">{goods ? say('What do you sell?', 'Otunda ki?') : say('Check your prices', 'Kebera emiwendo gyo')}</h1>
            <p className="text-sm text-zinc-400 mt-1">{goods
              ? say('Start with one or two things. Add the rest later.', 'Tandika n’ekintu kimu oba bibiri. Ebirala obigattako oluvannyuma.')
              : say('Tap a price to change it. Tap ✕ to remove.', 'Koona ku muwendo okugukyusa. Koona ✕ okuggyawo.')}</p>
          </div>
          {kept.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <span className="flex-1 min-w-0 text-base font-bold text-white">{p.name}</span>
              <input className={`${box} ${edge(p.id)} w-28 text-right`} inputMode="numeric" aria-label={`Price of ${p.name}`} onFocus={(e) => e.target.select()}
                value={prices[p.id] ?? String(p.price)} onChange={(e) => { setError(''); setWrong(''); setPrices((v) => ({ ...v, [p.id]: digits(e.target.value) })); }} />
              <button type="button" onClick={() => { signal('key'); setRemoved((ids) => [...ids, p.id]); }} aria-label={`Remove ${p.name}`}
                className="h-12 w-11 shrink-0 flex items-center justify-center text-zinc-400">
                <X className="w-5 h-5" />
              </button>
            </div>
          ))}
          {added.map((row) => (
            <div key={row.id} className="rounded-2xl border border-white/10 bg-[#141414] p-3 space-y-3">
              <label className="block"><span className={name}>{say('Item name', 'Erinnya ly’ekintu')}</span>
                <input className={`${box} ${edge(row.id)} w-full`} placeholder={goods ? say('Sugar 1kg', 'Ssukaali 1kg') : ''} aria-label="Item name" value={row.name} onChange={(e) => change(row.id, 'name', e.target.value)} />
              </label>
              <div className="flex gap-3">
                <label className="block flex-1 min-w-0"><span className={name}>{say('Price (USh)', 'Bbeeyi (USh)')}</span>
                  <input className={`${box} ${edge(row.id)} w-full`} aria-label="Item price" inputMode="numeric" value={row.price} onChange={(e) => change(row.id, 'price', digits(e.target.value))} />
                </label>
                {goods && <label className="block flex-1 min-w-0"><span className={name}>{say('How many now?', 'Olina bimeka?')}</span>
                  <input className={`${box} border-white/10 w-full`} aria-label="How many you have" inputMode="numeric" value={row.qty} onChange={(e) => change(row.id, 'qty', digits(e.target.value))} />
                </label>}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => { signal('key'); setAdded((rows) => [...rows, blank()]); }} className="flex items-center gap-2 h-11 text-base font-bold text-gold-brand">
            <Plus className="w-5 h-5" /> {say('Add another', 'Gattako ekirala')}
          </button>
        </div>
      </div>
      <div className="border-t border-white/5 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-sm">
          {error && <p role="alert" className="text-sm font-bold text-rose-400 mb-2">{error}</p>}
          <button onClick={() => void save()} disabled={busy} className="w-full h-14 rounded-2xl bg-gold-brand text-black text-base font-black disabled:opacity-50">
            {busy ? say('Saving…', 'Kitereka…') : say('Start selling', 'Tandika okutunda')}
          </button>
          <button onClick={() => finish(false)} disabled={busy} className="w-full h-11 text-sm text-zinc-400">{say('Skip', 'Buuka')}</button>
        </div>
      </div>
    </div>
  );
}
