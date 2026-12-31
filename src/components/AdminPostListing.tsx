// Admin → Buy: put up an item for a seller who sent it on WhatsApp or was visited.
import { useState, type FormEvent } from 'react';
import { shrink } from '../market/photo';
import { buySite } from '../utils/shopPage';

const KINDS: [string, string][] = [['phones', 'Phones'], ['electronics', 'TV, fridge'], ['furniture', 'Furniture'], ['home', 'For home'], ['clothes', 'Clothes'], ['food', 'Food'], ['cars', 'Car, boda'], ['school', 'School'], ['services', 'Services'], ['other', 'Others']];
const BLANK = { name: '', price: '', category: 'other', condition: 'used', negotiable: false, details: '', place: '', seller: '', phone: '' };
const box = 'w-full h-12 rounded-xl bg-black border border-white/15 px-3 text-base text-white';
const amount = (text: string) => Number(text.replace(/\D/g, ''));

export default function AdminPostListing({ token, onPosted }: { token: string; onPosted: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [photos, setPhotos] = useState<string[]>([]);
  const [talked, setTalked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ name: string; seller: string; phone: string; link: string } | null>(null);
  const set = (change: Partial<typeof BLANK>) => { setForm((f) => ({ ...f, ...change })); setError(''); };

  const add = async (files: File[]) => {
    for (const file of files.slice(0, 4 - photos.length)) {
      try { const small = await shrink(file); setPhotos((p) => [...p, small].slice(0, 4)); setError(''); } catch { setError('That file is not a photo.'); }
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/listings', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ ...form, price: amount(form.price), photos, phoneOk: talked }) });
      const made = await res.json();
      if (!res.ok) throw new Error(made.error);
      const site = `${buySite()}/buy`;
      const text = `Hello ${form.seller.trim()}. Your ${form.name.trim()} is on BOSS Buy.\nShare it: ${site}/item/${made.id}\n\nOnly for you, to change the price or say it is sold:\n${site}/mine#${made.id}.${made.key}`;
      setDone({ name: form.name.trim(), seller: form.seller.trim(), phone: made.phone, link: `https://wa.me/${made.phone}?text=${encodeURIComponent(text)}` });
      // A shop has many things: keep who and where, clear what.
      setForm({ ...BLANK, condition: form.condition, category: form.category, place: form.place, seller: form.seller, phone: form.phone });
      setPhotos([]);
      onPosted();
    } catch (err) {
      setError((err as Error).message || 'Not posted. Try again.');
    } finally { setBusy(false); }
  };
  const field = (key: 'name' | 'place' | 'seller' | 'phone', label: string, extra: Record<string, string | number> = {}) => (
    <label className="block text-sm text-zinc-300"><span className="block mb-1 font-bold">{label}</span>
      <input className={box} value={form[key]} onChange={(e) => { set({ [key]: e.target.value }); if (key === 'phone') setTalked(false); }} {...extra} /></label>
  );

  if (!open) return <button type="button" className="h-12 px-5 rounded-xl bg-gold-brand text-black text-sm font-black" onClick={() => setOpen(true)}>Post for a seller</button>;
  return (
    <form onSubmit={submit} noValidate className="bg-[#141414] border border-white/10 rounded-2xl p-4 space-y-4 max-w-xl">
      <div className="flex items-center justify-between"><h2 className="text-lg font-black text-white">Post for a seller</h2>
        <button type="button" className="h-11 px-3 text-sm text-zinc-300 underline" onClick={() => { setOpen(false); setDone(null); }}>Close</button></div>
      {done && (
        <div className="rounded-xl bg-emerald-950 border border-emerald-700 p-3 text-sm text-white space-y-2" role="status">
          <p><b>{done.name}</b> is up. Now send {done.seller} the link, so they can share it, change the price or say it is sold.</p>
          <a className="inline-flex items-center h-11 px-4 rounded-xl bg-[#25d366] text-black font-black" target="_blank" rel="noreferrer" href={done.link}>Send it on WhatsApp</a>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {photos.map((p, i) => <button key={i} type="button" aria-label={`Remove photo ${i + 1}`} className="relative w-20 h-20" onClick={() => setPhotos(photos.filter((_, n) => n !== i))}><img src={p} alt="" className="w-20 h-20 rounded-xl object-cover" /><span className="absolute -right-1 -top-1 w-6 h-6 rounded-full bg-white text-black font-black leading-6">×</span></button>)}
        {photos.length < 4 && <label className="w-20 h-20 rounded-xl border border-dashed border-white/40 grid place-items-center text-sm font-bold text-white cursor-pointer focus-within:outline focus-within:outline-2">+ Photo
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ''; void add(files); }} /></label>}
      </div>
      {field('name', 'Item', { maxLength: 80, placeholder: 'Samsung fridge, 2 doors' })}
      <label className="block text-sm text-zinc-300"><span className="block mb-1 font-bold">Price (USh)</span>
        <input className={box} inputMode="numeric" value={form.price ? amount(form.price).toLocaleString('en-US') : ''} onChange={(e) => set({ price: e.target.value.replace(/\D/g, '').slice(0, 10) })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm text-zinc-300"><span className="block mb-1 font-bold">Kind</span>
          <select className={box} value={form.category} onChange={(e) => set({ category: e.target.value })}>{KINDS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="block text-sm text-zinc-300"><span className="block mb-1 font-bold">New or used</span>
          <select className={box} value={form.condition} onChange={(e) => set({ condition: e.target.value })}><option value="used">Used</option><option value="new">New</option><option value="">Does not apply</option></select></label>
      </div>
      <label className="flex items-center gap-2 min-h-11 text-sm text-zinc-300"><input type="checkbox" className="w-5 h-5" checked={form.negotiable} onChange={(e) => set({ negotiable: e.target.checked })} />Buyers can bargain</label>
      <label className="block text-sm text-zinc-300"><span className="block mb-1 font-bold">More about it</span>
        <textarea className={`${box} h-20 py-2`} maxLength={600} value={form.details} onChange={(e) => set({ details: e.target.value })} /></label>
      {field('place', 'Area', { maxLength: 80, placeholder: 'Kalerwe, Kampala' })}
      {field('seller', 'Seller or shop name', { maxLength: 60 })}
      {field('phone', 'Their WhatsApp number', { inputMode: 'tel', placeholder: '0772 123456' })}
      <label className="flex items-center gap-2 min-h-11 text-sm text-white"><input type="checkbox" className="w-5 h-5 shrink-0" checked={talked} onChange={(e) => { setTalked(e.target.checked); setError(''); }} />I talked to them on this number and they agreed to post it</label>
      {error && <p className="text-rose-400 text-sm font-bold" role="alert">{error}</p>}
      <button disabled={busy || !talked} className="w-full h-12 rounded-xl bg-gold-brand text-black font-black disabled:opacity-40">{busy ? 'Posting…' : 'Put it on BOSS Buy'}</button>
    </form>
  );
}
