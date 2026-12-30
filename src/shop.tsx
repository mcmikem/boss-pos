// The buyer's page. A separate entry, so a buyer never downloads the till.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Package, MapPin, Search, Phone, Clock } from 'lucide-react';
import { shopWhatsApp, orderLink, type PublicShop } from './utils/shopPage';
import { BuyPage } from './buy';
import './index.css';

// WhatsApp only, the number on imac.design.
const REPORT = '256727790003';

export function ShopPage({ slug }: { slug: string }) {
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetch(`/api/public/shop/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 404 ? 'This shop page is not available.' : 'Could not open the shop. Try again.');
        const data = (await res.json()) as PublicShop;
        document.title = `${data.name} · BOSS`;
        setShop(data);
      })
      .catch((e: Error) => setError(e.message || 'Could not open the shop. Check your internet.'));
  }, [slug]);

  if (error) return <p className="p-8 text-center text-zinc-300">{error}</p>;
  if (!shop) return <p className="p-8 text-center text-zinc-500">Opening the shop…</p>;

  const number = shopWhatsApp(shop.phone);
  const found = shop.products.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <main className="mx-auto max-w-2xl lg:max-w-5xl p-4 space-y-4 text-white">
      <header className="space-y-3">
        <div className="flex items-center gap-3">
          {shop.logo && <img src={shop.logo} alt="" className="w-14 h-14 rounded-2xl object-cover shrink-0" />}
          <div className="min-w-0">
            <h1 className="text-2xl font-black">{shop.name}</h1>
            {shop.place && <p className="text-sm text-zinc-400 flex items-center gap-1"><MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />{shop.place}</p>}
            {shop.opens && shop.closes && <p className="text-sm text-zinc-400 flex items-center gap-1"><Clock className="w-4 h-4 shrink-0" aria-hidden="true" />Open {shop.opens} to {shop.closes}</p>}
          </div>
        </div>
        {shop.call && number && (
          <a href={`tel:+${number}`} className="h-11 rounded-xl border border-white/15 text-sm font-bold flex items-center justify-center gap-2"><Phone className="w-4 h-4" aria-hidden="true" />Call the shop</a>
        )}
      </header>
      {shop.products.length > 6 && (
        <label className="flex items-center gap-2 h-12 px-3 rounded-xl bg-[#171717]">
          <Search className="w-4 h-4 text-zinc-500" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search this shop" aria-label="Search this shop" className="flex-1 min-w-0 bg-transparent outline-none text-base" />
        </label>
      )}
      {found.length === 0 && <p className="py-8 text-center text-zinc-500">{shop.products.length ? 'Nothing by that name.' : 'No products yet.'}</p>}
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {found.map((p, i) => (
          <li key={`${p.name}-${i}`} className="rounded-2xl bg-[#171717] p-2 flex flex-col gap-1">
            {p.photo
              ? <img src={p.photo} alt="" loading="lazy" className="w-full aspect-square object-cover rounded-xl" />
              : <div className="w-full aspect-square rounded-xl bg-[#262626] flex items-center justify-center"><Package className="w-8 h-8 text-zinc-600" aria-hidden="true" /></div>}
            <span className="text-sm font-bold">{p.name}</span>
            <span className="text-sm font-black text-gold-brand">{p.from ? 'From ' : ''}USh {p.price.toLocaleString('en-US')}</span>
            {number && (
              <a href={orderLink(number, shop.name, p)} target="_blank" rel="noreferrer" className="mt-auto h-10 rounded-xl bg-emerald-500 text-black text-xs font-black flex items-center justify-center">Order on WhatsApp</a>
            )}
          </li>
        ))}
      </ul>
      <footer className="pt-4 pb-8 text-center text-xs text-zinc-500 space-y-2">
        <p><a className="text-gold-brand font-bold" href="https://bosspos.imac.design">Get your own shop page with BOSS</a></p>
        <p>You pay the shop directly. Check the goods before you pay.</p>
        <p><a className="underline" target="_blank" rel="noreferrer" href={`https://wa.me/${REPORT}?text=${encodeURIComponent(`I want to report the BOSS shop page: ${slug}`)}`}>Report this shop</a></p>
      </footer>
    </main>
  );
}

const root = document.getElementById('root');
const path = window.location.pathname;
if (root) createRoot(root).render(path.startsWith('/buy') ? <BuyPage /> : <ShopPage slug={decodeURIComponent(path.split('/')[2] || '')} />);
