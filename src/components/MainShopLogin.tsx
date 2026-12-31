// The shop that was on this server before sign-ups has a PIN but no phone and
// password. This gives it one, so a new or wiped phone can get back in.
import { FormEvent, useEffect, useState } from 'react';
import { getAuthHeader } from '../api';

const field = 'w-full h-11 rounded-xl bg-[#111] border border-white/10 px-3 text-sm text-white outline-none focus:border-gold-brand';

export default function MainShopLogin() {
  // null: not offered here (no sign-ups on this server, or not a manager).
  const [saved, setSaved] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/account/main', { headers: { Authorization: getAuthHeader() } })
      .then(async (res) => { if (res.ok) setSaved((await res.json()).phone); })
      .catch(() => {});
  }, []);
  if (saved === null) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/account/main', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: getAuthHeader() },
        body: JSON.stringify({ phone, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setSaved(data.phone); setPassword(''); setMessage('Saved. Keep the password somewhere safe.'); }
      else setMessage(data.error || 'Could not save. Try again.');
    } catch {
      setMessage('No internet. Connect and try again.');
    }
    setBusy(false);
  };

  return (
    <form noValidate onSubmit={save} className="rounded-xl border border-white/5 bg-[#0A0A0A] p-3 space-y-2">
      <p className="text-xs font-black uppercase tracking-wider text-gold-brand">Log in on another phone</p>
      <p className="text-xs text-zinc-400">
        {saved ? `Phone number: 0${saved.slice(3)}. Type a new password to change it.` : 'Set a phone number and password. Without them a new phone cannot open this shop.'}
      </p>
      <input className={field} type="tel" aria-label="Log in phone number" placeholder="07…" autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <input className={field} type="password" aria-label="Log in password" placeholder="Password (6 or more)" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {message && <p role="status" className="text-xs font-bold text-zinc-200">{message}</p>}
      <button disabled={busy} className="w-full h-10 rounded-xl bg-gold-brand text-black text-xs font-black uppercase tracking-wider disabled:opacity-50">
        {saved ? 'Change' : 'Save'}
      </button>
    </form>
  );
}
