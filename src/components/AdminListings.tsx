// Admin → Boss Buy: nothing a person posts shows until it is approved here.
import { useCallback, useEffect, useState } from 'react';
import AdminPostListing from './AdminPostListing';

interface Listing { id: string; name: string; price: number; place: string; seller: string; phone: string; details: string; photo: string; photos: number; category: string; condition: string; phone_ok: boolean; status: 'waiting' | 'approved' }

function MorePhotos({ id, token }: { id: string; token: string }) {
  const [photos, setPhotos] = useState<string[]>([]);
  useEffect(() => {
    fetch(`/api/admin/listings/${id}/photos`, { headers: { 'x-admin-token': token } })
      .then((res) => res.json()).then((d) => setPhotos(d.photos || []), () => setPhotos([]));
  }, [id, token]);
  return <div className="flex gap-2 mt-2 overflow-x-auto">{photos.map((p, i) => <a key={i} href={p} target="_blank" rel="noreferrer"><img src={p} alt={`Photo ${i + 1}`} className="h-28 rounded-lg" /></a>)}</div>;
}

export default function AdminListings({ token }: { token: string }) {
  const [data, setData] = useState<{ open: boolean; listings: Listing[] } | null>(null);
  const [error, setError] = useState('');
  const [proved, setProved] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/listings', { headers: { 'x-admin-token': token } });
      if (!res.ok) throw new Error('Could not load the items');
      setData(await res.json());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const decide = async (id: string, status: 'approved' | 'rejected') => {
    const res = await fetch(`/api/admin/listings/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ status, phoneOk: !!proved[id] }) }).catch(() => null);
    await load();
    if (!res?.ok) setError('Not saved. Try again.');
  };

  if (!data) return <p className="text-zinc-500 text-sm">{error || 'Loading…'}</p>;
  if (!data.open) return <p className="text-zinc-500 text-sm">BOSS Buy is switched off on this server.</p>;
  return (
    <div className="space-y-2">
      <AdminPostListing token={token} onPosted={() => void load()} />
      {error && <p className="text-rose-400 text-sm">{error}</p>}
      {data.listings.length === 0 && <p className="text-zinc-500 text-sm">Nothing posted yet.</p>}
      {data.listings.map((l) => (
        <div key={l.id} className="flex gap-3 bg-[#141414] border border-white/5 rounded-2xl p-3">
          <img src={l.photo} alt="" className="w-20 h-20 rounded-xl object-cover shrink-0" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-bold text-white break-words">{l.name} · USh {l.price.toLocaleString('en-US')}</p>
            <p className="text-zinc-400 break-words">{l.seller} · +{l.phone} · {l.place}</p>
            {l.details && <p className="text-zinc-500 break-words">{l.details}</p>}
            <p className="text-zinc-500 text-xs">{[l.category, l.condition].filter(Boolean).join(' · ')}</p>
            {l.status === 'waiting' && l.photos > 0 && <MorePhotos id={l.id} token={token} />}
            {l.status === 'waiting' && (
              <div className="mt-2 text-zinc-300">
                <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                  <input type="checkbox" className="w-5 h-5 shrink-0" checked={!!proved[l.id]} onChange={(e) => setProved({ ...proved, [l.id]: e.target.checked })} />
                  <span>A WhatsApp came from +{l.phone}, Ref {l.id}</span>
                </label>
                <a className="inline-flex items-center min-h-11 underline" target="_blank" rel="noreferrer" href={`https://wa.me/${l.phone}?text=${encodeURIComponent(`Hello ${l.seller}. Did you put "${l.name}" on BOSS Buy? Reply YES and we will put it up.`)}`}>No message? Write to them</a>
              </div>
            )}
            <div className="flex gap-2 mt-2">
              {l.status === 'waiting'
                ? <button type="button" disabled={!proved[l.id]} className="h-10 px-4 rounded-xl bg-gold-brand text-black text-xs font-black disabled:opacity-40" onClick={() => void decide(l.id, 'approved')}>Approve</button>
                : <span className="h-10 flex items-center text-xs font-black text-emerald-400">{l.phone_ok ? 'Showing' : 'Showing, number not checked'}</span>}
              <button type="button" className="h-10 px-4 rounded-xl border border-white/10 text-xs font-bold text-rose-300" onClick={() => void decide(l.id, 'rejected')}>{l.status === 'waiting' ? 'Reject' : 'Take down'}</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
