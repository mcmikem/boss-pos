// Settings → Online shop: one switch, a link to share, and what buyers may see.
import { useEffect, useState } from 'react';
import type { Product } from '../types';
import { getShopPage, saveShopPage } from '../api';
import type { ShopPageState } from '../utils/shopPage';

const field = 'w-full h-12 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 text-base text-white outline-none focus:border-gold-brand';
const MAX = 200;

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick}
      className={`w-12 h-7 rounded-full shrink-0 relative ${on ? 'bg-gold-brand' : 'bg-zinc-700'}`}>
      <span className={`absolute top-1 w-5 h-5 rounded-full bg-black ${on ? 'right-1' : 'left-1'}`} />
    </button>
  );
}

export default function ShopOnline({ products, formatCurrency, notify }: {
  products: Product[];
  formatCurrency: (n: number) => string;
  notify: (message: string, type: 'success' | 'error' | 'info') => void;
}) {
  const [page, setPage] = useState<ShopPageState | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { getShopPage().then(setPage).catch(() => setFailed(true)); }, []);

  if (failed) return <p className="text-sm text-zinc-400">Connect to the internet to set up your online shop.</p>;
  if (!page) return <p className="text-sm text-zinc-500">Loading…</p>;

  const save = async (change: Partial<ShopPageState>) => {
    const before = page;
    setPage({ ...page, ...change });
    try {
      setPage(await saveShopPage({ ...page, ...change }));
    } catch (e) {
      setPage({ ...before, ...change, on: before.on, items: before.items });
      notify((e as Error).message || 'Not saved. Check your internet.', 'error');
    }
  };
  const link = page.slug ? `${window.location.origin}/s/${page.slug}` : '';
  const shown = new Set(page.items.filter((id) => products.some((p) => p.id === id)));
  const flip = (id: string) => {
    const next = new Set(shown);
    if (next.has(id)) next.delete(id);
    else if (next.size >= MAX) return notify(`A shop page holds ${MAX} products`, 'info');
    else next.add(id);
    void save({ items: [...next] });
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm text-zinc-400">WhatsApp number buyers use
        <input className={field} inputMode="tel" value={page.phone} onChange={(e) => setPage({ ...page, phone: e.target.value })} onBlur={() => void save({})} />
      </label>
      <label className="block text-sm text-zinc-400">Where is the shop?
        <input className={field} value={page.place} placeholder="Kyebando, Kampala" onChange={(e) => setPage({ ...page, place: e.target.value })} onBlur={() => void save({})} />
      </label>
      <div className="flex items-center gap-3">
        <span className="flex-1 text-base font-bold text-white">Shop page is {page.on ? 'on' : 'off'}
          <span className="block text-xs font-normal text-zinc-500">{page.on ? 'Anyone with the link can see it' : 'Nobody can see it'}</span>
        </span>
        <Toggle on={page.on} label="Shop page" onClick={() => void save({ on: !page.on })} />
      </div>
      {page.on && link && (
        <>
          <a href={link} target="_blank" rel="noreferrer" className="block text-sm text-gold-brand underline break-all">{link}</a>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="h-11 rounded-xl border border-white/10 text-sm font-bold text-zinc-200"
              onClick={() => { navigator.clipboard?.writeText(link).then(() => notify('Link copied', 'success'), () => notify('Press and hold the link to copy it', 'info')); }}>Copy link</button>
            <a className="h-11 rounded-xl bg-emerald-500 text-black text-sm font-black flex items-center justify-center" target="_blank" rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`See what we sell: ${link}`)}`}>Share</a>
          </div>
        </>
      )}
      <p className="text-sm font-bold text-zinc-300 pt-2">Show these products ({shown.size} of {products.length})</p>
      {products.length === 0 && <p className="text-sm text-zinc-500">Add products in Stock first.</p>}
      <ul className="space-y-2">
        {products.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl bg-[#0A0A0A] px-3 py-2">
            <span className="flex-1 min-w-0 text-sm text-white truncate">{p.name}<span className="block text-xs text-zinc-500">{formatCurrency(p.price)}</span></span>
            <Toggle on={shown.has(p.id)} label={`Show ${p.name}`} onClick={() => flip(p.id)} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-zinc-500">Buyers never see your stock numbers, buying prices or sales.</p>
    </div>
  );
}
