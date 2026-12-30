// BOSS Buy (trial): one search over what people post and what shops show.
import { FormEvent, useEffect, useState } from 'react';
import { MapPin, Search, Phone, ArrowLeft, Plus, Store, User } from 'lucide-react';
import { shopWhatsApp, orderLink } from './utils/shopPage';

// WhatsApp only, the number on imac.design.
const REPORT = '256727790003';
const field = 'w-full h-12 rounded-xl bg-[#171717] border border-white/10 px-3 text-base text-white outline-none focus:border-gold-brand';
const primary = 'w-full h-12 rounded-xl bg-gold-brand text-black font-black flex items-center justify-center gap-2 disabled:opacity-50';

export interface BuyItem {
  kind: 'shop' | 'person'; id: string; name: string; price: number; from: boolean; photo: string;
  place: string; seller: string; phone: string; call: boolean; details: string; shop: string;
}

export function searchItems(items: BuyItem[], query: string, kind: 'all' | BuyItem['kind']) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) => (kind === 'all' || item.kind === kind)
    && words.every((w) => `${item.name} ${item.details} ${item.place} ${item.seller}`.toLowerCase().includes(w)));
}

/** A phone photo is several megabytes; the server only keeps a small square. */
async function shrink(file: File): Promise<string> {
  const read = (blob: Blob) => new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(new Error('Could not read that photo'));
    reader.readAsDataURL(blob);
  });
  const original = await read(file);
  const image = new Image();
  const loaded = await new Promise<boolean>((done) => { image.onload = () => done(true); image.onerror = () => done(false); image.src = original; });
  if (!loaded) return original;
  const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

async function send<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || 'Not sent. Check your internet and try again.');
  return data as T;
}

function Card({ item }: { item: BuyItem }) {
  const number = shopWhatsApp(item.phone);
  return (
    <li className="rounded-2xl bg-[#171717] p-2 flex flex-col gap-1">
      {item.photo
        ? <img src={item.photo} alt="" loading="lazy" className="w-full aspect-square object-cover rounded-xl" />
        : <div className="w-full aspect-square rounded-xl bg-[#262626] flex items-center justify-center text-xs text-zinc-500">No photo</div>}
      <span className="text-sm font-bold break-words">{item.name}</span>
      <span className="text-sm font-black text-gold-brand">{item.from ? 'From ' : ''}USh {item.price.toLocaleString('en-US')}</span>
      {item.details && <span className="text-xs text-zinc-400 line-clamp-3 break-words">{item.details}</span>}
      <span className="text-xs text-zinc-500 flex items-center gap-1">
        {item.kind === 'shop' ? <Store className="w-3 h-3 shrink-0" aria-hidden="true" /> : <User className="w-3 h-3 shrink-0" aria-hidden="true" />}
        {item.shop ? <a className="underline truncate" href={item.shop}>{item.seller}</a> : <span className="truncate">{item.seller}</span>}
      </span>
      {item.place && <span className="text-xs text-zinc-500 flex items-center gap-1"><MapPin className="w-3 h-3 shrink-0" aria-hidden="true" /><span className="truncate">{item.place}</span></span>}
      {number && (
        <div className="mt-auto flex gap-1">
          <a href={orderLink(number, item.seller, item)} target="_blank" rel="noreferrer" className="flex-1 h-10 rounded-xl bg-emerald-500 text-black text-xs font-black flex items-center justify-center">WhatsApp</a>
          {item.call && <a href={`tel:+${number}`} aria-label={`Call ${item.seller}`} className="w-10 h-10 rounded-xl border border-white/15 flex items-center justify-center"><Phone className="w-4 h-4" aria-hidden="true" /></a>}
        </div>
      )}
      <a className="text-[11px] text-zinc-600 underline self-center" target="_blank" rel="noreferrer"
        href={`https://wa.me/${REPORT}?text=${encodeURIComponent(`I want to report a BOSS Buy item: ${item.name} (${item.id})`)}`}>Report</a>
    </li>
  );
}

function SellForm({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ name: '', price: '', place: '', seller: '', phone: '', details: '' });
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [posted, setPosted] = useState('');

  const input = (key: keyof typeof form, label: string, extra: Record<string, string> = {}) => (
    <label className="block text-sm text-zinc-400">{label}
      <input className={field} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...extra} />
    </label>
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const made = await send<{ id: string; key: string }>('/api/public/buy', { ...form, price: Number(form.price.replace(/[,\s]/g, '')), photo });
      setPosted(`${window.location.origin}/buy?remove=${made.id}.${made.key}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (posted) return (
    <div className="space-y-3">
      <h2 className="text-xl font-black">Sent. We check it first</h2>
      <p className="text-sm text-zinc-300">Buyers see it after we approve it. It stays up for 30 days.</p>
      <p className="text-sm text-zinc-300">Keep this link. Open it when the item is sold, to take it down.</p>
      <p className="text-xs break-all rounded-xl bg-[#171717] p-3 select-all">{posted}</p>
      <a className={primary} target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Remove my BOSS Buy item when sold: ${posted}`)}`}>Save the link on WhatsApp</a>
      <button type="button" className="w-full h-12 rounded-xl border border-white/15 font-bold" onClick={onDone}>Back to BOSS Buy</button>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-3 max-w-md mx-auto">
      <h2 className="text-xl font-black">Sell something</h2>
      <label className="block rounded-xl border border-dashed border-white/20 p-3 text-center cursor-pointer focus-within:border-gold-brand">
        {photo ? <img src={photo} alt="Your photo" className="mx-auto max-h-48 rounded-lg" /> : <span className="text-sm font-bold">Add a photo</span>}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) shrink(file).then(setPhoto, (err: Error) => setError(err.message));
        }} />
      </label>
      {input('name', 'What are you selling?', { maxLength: '80' })}
      {input('price', 'Price in shillings', { inputMode: 'numeric' })}
      {input('place', 'Where can buyers find it?', { placeholder: 'Kyebando, Kampala', maxLength: '80' })}
      {input('details', 'Anything else? (optional)', { maxLength: '400' })}
      {input('seller', 'Your name', { autoComplete: 'name' })}
      {input('phone', 'Your WhatsApp number', { inputMode: 'tel', autoComplete: 'tel' })}
      <p className="text-xs text-zinc-500">Everyone can see your name, number and place.</p>
      {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
      <button className={primary} disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
    </form>
  );
}

function RemoveMine({ code, onDone }: { code: string; onDone: () => void }) {
  const [state, setState] = useState('');
  const [id, key] = code.split('.');
  const remove = () => send(`/api/public/buy/${encodeURIComponent(id)}/remove`, { key })
    .then(() => setState('Your item is taken down.'), (e: Error) => setState(e.message));
  return (
    <div className="space-y-3 max-w-md mx-auto">
      <h2 className="text-xl font-black">Take your item down?</h2>
      {state ? <p className="text-sm text-zinc-300">{state}</p> : <button type="button" className={primary} onClick={() => void remove()}>Yes, it is sold</button>}
      <button type="button" className="w-full h-12 rounded-xl border border-white/15 font-bold" onClick={onDone}>Back to BOSS Buy</button>
    </div>
  );
}

export function BuyPage() {
  const [view, setView] = useState<'browse' | 'sell' | 'remove'>(() => (new URLSearchParams(window.location.search).get('remove') ? 'remove' : 'browse'));
  const [code] = useState(() => new URLSearchParams(window.location.search).get('remove') || '');
  const [items, setItems] = useState<BuyItem[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | BuyItem['kind']>('all');

  useEffect(() => {
    document.title = 'BOSS Buy';
    if (view !== 'browse') return;
    fetch('/api/public/buy')
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 404 ? 'BOSS Buy is not open yet.' : 'Could not load. Try again.');
        setItems(((await res.json()) as { items: BuyItem[] }).items);
        setError('');
      })
      .catch((e: Error) => setError(e.message || 'Could not load. Check your internet.'));
  }, [view]);

  const home = () => { window.history.replaceState(null, '', '/buy'); setView('browse'); };
  const found = searchItems(items || [], query, kind);

  return (
    <main className="mx-auto max-w-2xl lg:max-w-5xl p-4 space-y-4 text-white">
      <header className="flex items-center gap-3">
        {view !== 'browse' && <button type="button" aria-label="Back" className="w-10 h-10 rounded-xl border border-white/15 flex items-center justify-center" onClick={home}><ArrowLeft className="w-4 h-4" aria-hidden="true" /></button>}
        <h1 className="text-2xl font-black flex-1">BOSS <span className="text-gold-brand">Buy</span></h1>
        {view === 'browse' && <button type="button" onClick={() => setView('sell')} className="h-10 px-3 rounded-xl bg-gold-brand text-black text-sm font-black flex items-center gap-1"><Plus className="w-4 h-4" aria-hidden="true" />Sell something</button>}
      </header>
      {view === 'sell' && <SellForm onDone={home} />}
      {view === 'remove' && <RemoveMine code={code} onDone={home} />}
      {view === 'browse' && (
        <>
          <label className="flex items-center gap-2 h-12 px-3 rounded-xl bg-[#171717]">
            <Search className="w-4 h-4 text-zinc-500" aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: fridge, Ntinda…" aria-label="Search BOSS Buy" className="flex-1 min-w-0 bg-transparent outline-none text-base" />
          </label>
          <div className="flex gap-2" role="group" aria-label="Who is selling">
            {([['all', 'All'], ['shop', 'Shops'], ['person', 'People']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}
                className={`h-9 px-4 rounded-full text-sm font-bold border ${kind === value ? 'bg-white text-black border-white' : 'border-white/15 text-zinc-300'}`}>{label}</button>
            ))}
          </div>
          {error && <p className="py-8 text-center text-zinc-400">{error}</p>}
          {!error && !items && <p className="py-8 text-center text-zinc-500">Loading…</p>}
          {!error && items && found.length === 0 && <p className="py-8 text-center text-zinc-500">{items.length ? 'Nothing matches that.' : 'Nothing for sale yet.'}</p>}
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{found.map((item) => <Card key={`${item.kind}-${item.id}`} item={item} />)}</ul>
          <p className="pt-4 pb-8 text-center text-xs text-zinc-500">You pay the seller directly. See the item before you pay. Never send money first.</p>
        </>
      )}
    </main>
  );
}
