// Admin → Boss Buy: nothing a person posts shows until it is approved here.
import { useCallback, useEffect, useState } from 'react';

interface Listing { id: string; name: string; price: number; place: string; seller: string; phone: string; details: string; photo: string; status: 'waiting' | 'approved' }

export default function AdminListings({ token }: { token: string }) {
  const [data, setData] = useState<{ open: boolean; listings: Listing[] } | null>(null);
  const [error, setError] = useState('');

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

  const decide = async (id: string, status: 'approved' | 'removed') => {
    const res = await fetch(`/api/admin/listings/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': token }, body: JSON.stringify({ status }) }).catch(() => null);
    if (!res?.ok) setError('Not saved. Try again.');
    await load();
  };

  if (!data) return <p className="text-zinc-500 text-sm">{error || 'Loading…'}</p>;
  if (!data.open) return <p className="text-zinc-500 text-sm">BOSS Buy is switched off on this server.</p>;
  return (
    <div className="space-y-2">
      {error && <p className="text-rose-400 text-sm">{error}</p>}
      {data.listings.length === 0 && <p className="text-zinc-500 text-sm">Nothing posted yet.</p>}
      {data.listings.map((l) => (
        <div key={l.id} className="flex gap-3 bg-[#141414] border border-white/5 rounded-2xl p-3">
          <img src={l.photo} alt="" className="w-20 h-20 rounded-xl object-cover shrink-0" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-bold text-white break-words">{l.name} · USh {l.price.toLocaleString('en-US')}</p>
            <p className="text-zinc-400 break-words">{l.seller} · +{l.phone} · {l.place}</p>
            {l.details && <p className="text-zinc-500 break-words">{l.details}</p>}
            <div className="flex gap-2 mt-2">
              {l.status === 'waiting'
                ? <button type="button" className="h-10 px-4 rounded-xl bg-gold-brand text-black text-xs font-black" onClick={() => void decide(l.id, 'approved')}>Approve</button>
                : <span className="h-10 flex items-center text-xs font-black text-emerald-400">Showing</span>}
              <button type="button" className="h-10 px-4 rounded-xl border border-white/10 text-xs font-bold text-rose-300" onClick={() => void decide(l.id, 'removed')}>{l.status === 'waiting' ? 'Reject' : 'Take down'}</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
