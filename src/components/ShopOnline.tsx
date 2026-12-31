// Settings → Online shop: one switch, a link to share, and what buyers may see.
import { useEffect, useState } from 'react';
import type { Product } from '../types';
import { getShopPage, saveShopPage, uploadImage } from '../api';
import { buySite, type ShopPageState, type ShopService } from '../utils/shopPage';

const field = 'w-full h-12 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 text-base text-white outline-none focus:border-gold-brand';
const MAX = 200;
const MAX_SERVICES = 20;
const amount = (text: string) => Number(text.replace(/\D/g, '').slice(0, 10));
const shillings = (n: number) => (n ? n.toLocaleString('en-US') : '');

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick}
      className={`w-12 h-7 rounded-full shrink-0 relative ${on ? 'bg-gold-brand' : 'bg-zinc-700'}`}>
      <span className={`absolute top-1 w-5 h-5 rounded-full bg-black ${on ? 'right-1' : 'left-1'}`} />
    </button>
  );
}

function PhotoButton({ label, busy, onFile }: { label: string; busy: boolean; onFile: (file: File) => void }) {
  return (
    <label className="shrink-0 h-10 px-3 rounded-xl border border-white/15 text-xs font-bold text-zinc-200 flex items-center cursor-pointer focus-within:border-gold-brand">
      {busy ? 'Uploading…' : label}
      <input type="file" accept="image/*" className="sr-only" disabled={busy}
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onFile(file); }} />
    </label>
  );
}

export default function ShopOnline({ products, formatCurrency, notify, logo, opens, closes, onShopDetails, onPhoto }: {
  logo?: string;
  opens?: string;
  closes?: string;
  onShopDetails: (change: { receiptLogoUrl?: string; openTime?: string; closeTime?: string }) => void;
  onPhoto: (product: Product, url: string) => Promise<boolean>;
  products: Product[];
  formatCurrency: (n: number) => string;
  notify: (message: string, type: 'success' | 'error' | 'info') => void;
}) {
  const [page, setPage] = useState<ShopPageState | null>(null);
  const [failed, setFailed] = useState(false);
  const [uploading, setUploading] = useState('');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState({ name: '', price: '' });

  useEffect(() => { getShopPage().then(setPage).catch(() => setFailed(true)); }, []);

  if (failed) return <p className="text-sm text-zinc-400">Connect to the internet to set up your online shop.</p>;
  if (!page) return <p className="text-sm text-zinc-500">Loading…</p>;

  const save = async (change: Partial<ShopPageState>) => {
    const before = page;
    setPage({ ...page, ...change });
    try {
      setPage(await saveShopPage({ ...page, ...change }));
    } catch (e) {
      setPage({ ...before, ...change, on: before.on, items: before.items, services: before.services });
      notify((e as Error).message || 'Not saved. Check your internet.', 'error');
    }
  };
  const upload = async (key: string, file: File, use: (url: string) => unknown) => {
    setUploading(key);
    try {
      await use(await uploadImage(file));
    } catch (e) {
      notify((e as Error).message || 'Photo not saved. Check your internet.', 'error');
    } finally {
      setUploading('');
    }
  };
  const link = page.slug ? `${buySite()}/s/${page.slug}` : '';
  const shown = new Set(page.items.filter((id) => products.some((p) => p.id === id)));
  const unphotographed = products.filter((p) => shown.has(p.id) && !p.imageUrl).length;
  const listed = products.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const services = page.services || [];
  const setService = (id: string, change: Partial<ShopService>) => services.map((s) => (s.id === id ? { ...s, ...change } : s));
  const addService = () => {
    const name = draft.name.trim();
    if (!name) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    setDraft({ name: '', price: '' });
    void save({ services: [...services, { id, name, price: amount(draft.price), photo: '' }] });
  };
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
      <label className="block text-sm text-zinc-400">About your business
        <textarea className={`${field} h-24 py-2`} maxLength={400} value={page.about || ''} placeholder="We sew school uniforms and gomesi. Ready in 3 days." onChange={(e) => setPage({ ...page, about: e.target.value })} onBlur={() => void save({})} />
      </label>
      <div className="flex items-center gap-3">
        <span className="flex-1 text-sm text-zinc-300">Buyers can also call this number</span>
        <Toggle on={page.call} label="Buyers can call" onClick={() => void save({ call: !page.call })} />
      </div>
      <div className="flex items-center gap-3">
        {logo ? <img src={logo} alt="Shop logo" className="w-10 h-10 rounded-xl object-cover" /> : null}
        <span className="flex-1 text-sm text-zinc-300">Shop logo</span>
        <PhotoButton label={logo ? 'Change' : 'Add logo'} busy={uploading === 'logo'} onFile={(file) => void upload('logo', file, (url) => onShopDetails({ receiptLogoUrl: url }))} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm text-zinc-400">Opens
          <input type="time" className={field} value={opens || ''} onChange={(e) => onShopDetails({ openTime: e.target.value })} />
        </label>
        <label className="block text-sm text-zinc-400">Closes
          <input type="time" className={field} value={closes || ''} onChange={(e) => onShopDetails({ closeTime: e.target.value })} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <span className="flex-1 text-base font-bold text-white">Shop page is {page.on ? 'on' : 'off'}
          <span className="block text-xs font-normal text-zinc-500">{page.on ? 'Anyone with the link can see it' : 'Nobody can see it'}</span>
        </span>
        <Toggle on={page.on} label="Shop page" onClick={() => void save({ on: !page.on })} />
      </div>
      {page.on && page.buyOpen && (
        <div className="flex items-center gap-3">
          <span className="flex-1 text-base font-bold text-white">Also show on BOSS Buy
            <span className="block text-xs font-normal text-zinc-500">{page.buy ? <a className="underline" href="/buy" target="_blank" rel="noreferrer">People searching can find your products and work</a> : 'Only people with your link see your page'}</span>
          </span>
          <Toggle on={!!page.buy} label="Show on BOSS Buy" onClick={() => void save({ buy: !page.buy })} />
        </div>
      )}
      {page.on && link && (
        <>
          <a href={link} target="_blank" rel="noreferrer" className="block text-sm text-gold-brand underline break-all">{link}</a>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="h-11 rounded-xl border border-white/10 text-sm font-bold text-zinc-200"
              onClick={() => { navigator.clipboard?.writeText(link).then(() => notify('Link copied', 'success'), () => notify('Press and hold the link to copy it', 'info')); }}>Copy link</button>
            <a className="h-11 rounded-xl bg-emerald-500 text-black text-sm font-black flex items-center justify-center" target="_blank" rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`See what we do and sell: ${link}`)}`}>Share</a>
          </div>
        </>
      )}
      <h3 className="text-base font-bold text-white pt-3">Work you do for people</h3>
      <p className="text-xs text-zinc-500">Like sewing, repairs, printing or hair. Leave the price empty if it depends on the work.</p>
      <ul className="space-y-2">
        {services.map((s) => (
          <li key={s.id} className="rounded-xl bg-[#0A0A0A] p-3 space-y-2">
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <input aria-label="Name of the work" className={field} maxLength={60} value={s.name} onChange={(e) => setPage({ ...page, services: setService(s.id, { name: e.target.value }) })} onBlur={() => { if (s.name.trim()) void save({}); }} />
              <input aria-label={`Price of ${s.name}`} className={`${field} sm:max-w-32`} inputMode="numeric" placeholder="Ask the price" value={shillings(s.price)} onChange={(e) => setPage({ ...page, services: setService(s.id, { price: amount(e.target.value) }) })} onBlur={() => { if (s.name.trim()) void save({}); }} />
            </div>
            <div className="flex items-center gap-3">
              {s.photo && <img src={s.photo} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />}
              <PhotoButton label={s.photo ? 'Change photo' : 'Add photo'} busy={uploading === s.id} onFile={(file) => void upload(s.id, file, (url) => save({ services: setService(s.id, { photo: url }) }))} />
              <button type="button" className="h-10 px-3 ml-auto text-xs font-bold text-rose-300" onClick={() => void save({ services: services.filter((x) => x.id !== s.id) })}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      {services.length < MAX_SERVICES && (
        <form className="flex flex-wrap sm:flex-nowrap gap-2" onSubmit={(e) => { e.preventDefault(); addService(); }}>
          <input aria-label="New work" className={field} maxLength={60} placeholder="Sew a uniform" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input aria-label="Price of the new work" className={`${field} flex-1 min-w-0 basis-0 sm:max-w-32`} inputMode="numeric" placeholder="Price" value={draft.price} onChange={(e) => setDraft({ ...draft, price: shillings(amount(e.target.value)) })} />
          <button className="h-12 px-4 rounded-xl bg-gold-brand text-black text-sm font-black shrink-0 disabled:opacity-40" disabled={!draft.name.trim()}>Add</button>
        </form>
      )}
      <h3 className="text-base font-bold text-white pt-3">{page.buyOpen ? 'Products to show on your page and BOSS Buy' : 'Products to show'}</h3>
      <div className="flex items-center gap-2">
        <p className="flex-1 text-sm text-zinc-400">{shown.size} of {products.length} chosen</p>
        <button type="button" className="h-10 px-3 rounded-xl border border-white/15 text-xs font-bold text-zinc-200" onClick={() => void save({ items: products.filter((p) => p.imageUrl || shown.has(p.id)).slice(0, MAX).map((p) => p.id) })}>All with a photo</button>
        <button type="button" className="h-10 px-3 rounded-xl border border-white/15 text-xs font-bold text-zinc-200" onClick={() => void save({ items: [] })}>None</button>
      </div>
      {products.length > 8 && <input type="search" aria-label="Find a product" className={field} placeholder="Find a product" value={query} onChange={(e) => setQuery(e.target.value)} />}
      {unphotographed > 0 && <p className="text-xs text-amber-300">{unphotographed} shown {unphotographed === 1 ? 'product has' : 'products have'} no photo. Buyers trust a photo.</p>}
      {products.length === 0 && <p className="text-sm text-zinc-500">Add products in Stock first.</p>}
      <ul className="space-y-2">
        {listed.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl bg-[#0A0A0A] px-3 py-2">
            {p.imageUrl ? <img src={p.imageUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" /> : null}
            <span className="flex-1 min-w-0 text-sm text-white truncate">{p.name}<span className="block text-xs text-zinc-500">{formatCurrency(p.price)}</span></span>
            {!p.imageUrl && <PhotoButton label="Add photo" busy={uploading === p.id} onFile={(file) => void upload(p.id, file, (url) => onPhoto(p, url))} />}
            <Toggle on={shown.has(p.id)} label={`Show ${p.name}`} onClick={() => flip(p.id)} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-zinc-500">Buyers never see your stock numbers, buying prices or sales.</p>
    </div>
  );
}
