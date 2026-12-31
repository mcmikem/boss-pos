// Sign-up, log in and the pay screen, for a server that holds many shops.
// A single-shop install passes straight through to the till.
import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { getAuthToken, setAuthToken, setStaffToken } from '../api';
import { MODE_KEY, PAYMENT_EVENT, accessUntil, rememberAccessUntil, rememberMainShop, saveShop, shopId } from '../utils/shopAccount';
import { clearShopData } from '../utils/shopData';
import { FRESH_KEY } from '../utils/freshSignIn';
import { askWelcome } from './Welcome';
import { savedLuganda, saveLuganda } from '../utils/signupLang';
import { signal } from '../utils/feedback';
import { pinProblem, serverMessage, phoneProblem } from '../utils/signupCheck';

const SITE = 'https://bosspos.imac.design';
const BUSINESSES = [
  ['chapati', '🫓', 'Chapati / rolex', 'Chapati / rolex'], ['eatery', '☕', 'Snacks / eatery', 'Emmere ey’amangu'],
  ['restaurant', '🍲', 'Restaurant', 'Ekirabo ky’emmere'], ['shop', '🛒', 'Shop', 'Edduuka'],
  ['wholesale', '📦', 'Wholesale / depot', 'Ebyamaguzi ku jjumla'], ['stationery', '🖨️', 'Stationery / print', 'Sitetsoneri'],
  ['tailor', '🧵', 'Tailor', 'Omutunzi w’engoye'], ['salon', '💈', 'Salon / barber', 'Saluuni'], ['repair', '🔧', 'Repairs', 'Okuddaabiriza'],
];

interface Status {
  shopName: string; accessUntil: string; month: number; year: number;
  payTo: { momoNumber: string; momoName: string; bank: string; notes: string };
  pending: { amount: number; reference: string } | null;
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/account/${path}`, body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : undefined);
  } catch {
    throw new Error('No internet. Connect and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data as T;
}

const ugx = (n: number) => `USh ${n.toLocaleString('en-UG')}`;
const field = 'w-full h-12 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 text-base text-white outline-none focus:border-gold-brand';
const primary = 'w-full h-12 rounded-xl bg-gold-brand text-black text-sm font-black uppercase tracking-wider disabled:opacity-50';
const quiet = 'w-full h-11 text-xs font-bold text-zinc-400 underline underline-offset-4';

function Page({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <main className="fixed inset-0 z-[200] overflow-y-auto bg-[#0A0A0A] px-4 py-8">
      <div className={`mx-auto w-full max-w-sm space-y-3 ${wide ? 'md:max-w-xl' : ''}`}>
        <p className="text-gold-brand text-xs font-black uppercase tracking-[0.3em] text-center">Boss POS</p>
        <img src="/icon.svg" alt="BOSS POS" className="w-16 h-16 mx-auto" />
        <h1 className="text-xl font-black text-white text-center">{title}</h1>
        {children}
      </div>
    </main>
  );
}

function SignIn({ month }: { month?: number }) {
  const [lg, setLg] = useState(savedLuganda);
  const say = (en: string, luganda: string) => (lg ? luganda : en);
  const toggle = (
    <button type="button" onClick={() => { saveLuganda(!lg); setLg(!lg); }} className="block mx-auto h-9 px-5 rounded-full border border-white/10 text-xs font-bold text-gold-brand">{lg ? 'English' : 'Luganda'}</button>
  );
  const [signingUp, setSigningUp] = useState(true);
  const [form, setForm] = useState({ phone: '', password: '', shopName: '', business: '', pin: '' });
  // Step 2 is the shop and its number, step 3 the two secrets.
  const [step, setStep] = useState<2 | 3>(2);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => { setError(''); setForm((f) => ({ ...f, [key]: value })); };

  const fail = (message: string) => { signal('error'); setError(message); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const phoneWrong = phoneProblem(form.phone, lg);
    if ((!signingUp || step === 2) && phoneWrong) return fail(phoneWrong);
    if (signingUp && step === 2) {
      if (form.shopName.trim().length < 2) return fail(say('Type the name of your business.', 'Wandiika erinnya lya bizinensi yo.'));
      signal('key');
      setStep(3);
      return;
    }
    if (signingUp) {
      if (form.password.length < 6) return fail(say('The password needs 6 or more letters or numbers.', 'Ekigambo eky’ekyama kyetaaga ennukuta oba namba 6 oba okusingawo.'));
      const pinWrong = pinProblem(form.pin, lg);
      if (pinWrong) return fail(pinWrong);
    }
    setBusy(true);
    try {
      const session = await call<{ shop: string; token: string; accessUntil: string }>(signingUp ? 'signup' : 'login', { ...form, lang: lg ? 'luganda' : 'english' });
      await clearShopData();
      // After the wipe, or the first setup screen comes up in English.
      saveLuganda(lg);
      saveShop(session.shop);
      setAuthToken(session.token);
      rememberAccessUntil(session.accessUntil);
      if (signingUp) {
        // They chose this PIN a moment ago: do not ask for it again.
        await keepSignedIn(form.pin);
        askWelcome();
        // A stand sells a few things fast: start it in one-tap mode (Settings turns it off).
        if (form.business === 'chapati') localStorage.setItem('boss_pos_simple_till', '1');
      }
      window.location.replace('/');
    } catch (err) {
      const message = (err as Error).message;
      fail(serverMessage(message, lg));
      // The number is on the step before, so go back to it.
      if (signingUp && /phone number/i.test(message)) setStep(2);
      setBusy(false);
    }
  };

  if (signingUp && !form.business) {
    return (
      <Page wide title={say('What is your business?', 'Okola mulimu ki?')}>
        <Steps at={1} label={say('Step 1 of 3', 'Omutendera 1 ku 3')} />
        {toggle}
        <p className="text-sm text-zinc-400 text-center">
          {say('Free for 7 days', 'Bwereere ennaku 7')}
          {month ? say(`, then ${ugx(month)} a month`, `, oluvannyuma ${ugx(month)} buli mwezi`) : ''}
          {month && month < 20000 ? say(' (price for the first 25 shops)', ' (bbeeyi y’amaduuka 25 agasooka)') : ''}
        </p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {BUSINESSES.map(([value, icon, en, luganda]) => (
            <button key={value} onClick={() => { signal('key'); set('business')(value); setStep(2); }}
              className="h-24 last:col-span-2 md:last:col-span-1 rounded-2xl border border-white/10 bg-[#111] flex flex-col items-center justify-center gap-1 active:border-gold-brand">
              <span aria-hidden="true" className="text-3xl">{icon}</span>
              <span className="text-sm font-bold text-white text-center">{say(en, luganda)}</span>
            </button>
          ))}
        </div>
        <button className={quiet} onClick={() => { setError(''); setSigningUp(false); }}>{say('I already have an account', 'Nnina akawunti')}</button>
      </Page>
    );
  }

  const label = 'block text-sm font-bold text-zinc-200 mb-1';
  const help = 'block text-sm text-zinc-400 mb-1.5';
  const first = !signingUp || step === 2;
  const secrets = !signingUp || step === 3;
  return (
    <Page title={!signingUp ? say('Log in', 'Yingira') : step === 2 ? say('Your business', 'Bizinensi yo') : say('Lock your shop', 'Kuuma edduuka lyo')}>
      {signingUp && <Steps at={step} label={say(`Step ${step} of 3`, `Omutendera ${step} ku 3`)} />}
      {toggle}
      {/* Our own messages speak the language on the screen; the browser's do not. */}
      <form key={`${signingUp}-${step}`} noValidate onSubmit={submit} className="space-y-4">
        {signingUp && first && (
          <label className="block"><span className={label}>{say('Business name', 'Erinnya lya bizinensi')}</span>
            <input className={field} aria-label="Business name" autoFocus value={form.shopName} onChange={(e) => set('shopName')(e.target.value)} maxLength={60} />
          </label>
        )}
        {first && (
          <label className="block"><span className={label}>{say('Phone number', 'Ennamba y’essimu')}</span>
            <input className={field} aria-label="Phone number" placeholder="07…" type="tel" autoComplete="username" value={form.phone} onChange={(e) => set('phone')(e.target.value)} />
          </label>
        )}
        {secrets && signingUp && (
          <label className="block"><span className={label}>{say('Choose a PIN (4 numbers)', 'Londa PIN (namba 4)')}</span>
            <span className={help}>{say('You type it every day to open the app.', 'Ogiwandiika buli lunaku okuggulawo app.')}</span>
            <input className={`${field} text-center text-2xl tracking-[0.5em]`} aria-label="4-digit till PIN" autoFocus inputMode="numeric" autoComplete="off" maxLength={4} value={form.pin} onChange={(e) => set('pin')(e.target.value.replace(/\D/g, ''))} />
          </label>
        )}
        {secrets && (
          <label className="block"><span className={label}>{signingUp ? say('Choose a password', 'Londa ekigambo eky’ekyama') : say('Password', 'Ekigambo eky’ekyama')}</span>
            {signingUp && <span className={help}>{say('Only for logging in on another phone. 6 or more letters or numbers.', 'Kya kuyingirira ku ssimu endala yokka. Ennukuta oba namba 6 oba okusingawo.')}</span>}
            <span className="flex gap-2">
              <input className={field} aria-label="Password" type={show ? 'text' : 'password'} autoComplete={signingUp ? 'new-password' : 'current-password'} value={form.password} onChange={(e) => set('password')(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} className="h-12 px-3 rounded-xl border border-white/10 text-xs font-bold text-zinc-300">{show ? say('Hide', 'Kweka') : say('Show', 'Laba')}</button>
            </span>
          </label>
        )}
        {error && <p role="alert" className="text-sm font-bold text-rose-400">{error}</p>}
        {signingUp && step === 3 && (
          <p className="text-sm text-zinc-400 text-center">
            {say('By starting you agree to our ', 'Bw’otandika, okkiriza ')}
            <a className="underline text-white" href={`${SITE}/terms`} target="_blank" rel="noopener noreferrer">{say('terms', 'amateeka gaffe')}</a>
            {say(' and ', ' n’')}
            <a className="underline text-white" href={`${SITE}/privacy`} target="_blank" rel="noopener noreferrer">{say('privacy policy', 'enkola y’ebyama')}</a>.
          </p>
        )}
        <button className={primary} disabled={busy}>
          {busy ? (signingUp ? say('Opening your shop…', 'Tuggulawo edduuka lyo…') : say('Please wait…', 'Lindako…'))
            : !signingUp ? say('Log in', 'Yingira') : step === 2 ? say('Next', 'Weeyongereyo') : say('Start free', 'Tandika ku bwereere')}
        </button>
      </form>
      {!signingUp && (
        <a className={`${quiet} flex items-center justify-center`} href="https://wa.me/256727790003?text=I%20forgot%20my%20Boss%20POS%20password" target="_blank" rel="noopener noreferrer">
          {say('Forgot password? WhatsApp us', 'Weerabidde? Tuwandiikire ku WhatsApp')}
        </a>
      )}
      <button className={quiet} disabled={busy} onClick={() => { setError(''); if (!signingUp) { setStep(2); setSigningUp(true); } else if (step === 3) setStep(2); else set('business')(''); }}>
        {signingUp ? say('Back', 'Ddayo') : say('New here? Start free', 'Oli mupya? Tandika')}
      </button>
      {signingUp && step === 2 && (
        <button className={quiet} onClick={() => { setError(''); setSigningUp(false); }}>{say('I already have an account', 'Nnina akawunti')}</button>
      )}
    </Page>
  );
}

function Steps({ at, label }: { at: number; label: string }) {
  return (
    <div>
      <p className="text-xs font-bold text-zinc-400 text-center mb-2">{label}</p>
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= at ? 'bg-gold-brand' : 'bg-white/10'}`} />)}
      </div>
    </div>
  );
}

/** Signs the new owner in with the PIN they just chose. Failing only means the lock screen asks for it. */
async function keepSignedIn(pin: string): Promise<void> {
  try {
    const res = await fetch('/api/staff/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
    const person = await res.json();
    if (res.ok && person.token) sessionStorage.setItem(FRESH_KEY, JSON.stringify({ id: person.id, name: person.name, role: person.role, token: person.token }));
  } catch {}
}

function Pay({ status, lapsed, onClose, onChecked }: { status: Status | null; lapsed: boolean; onClose: () => void; onChecked: () => Promise<void> }) {
  const [plan, setPlan] = useState<'month' | 'year'>('month');
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try { await work(); } catch (err) { setMessage((err as Error).message); }
    setBusy(false);
  };
  const logOut = () => run(async () => {
    if (!(await logOutOfShop())) setMessage('Some sales have not been sent yet. Pay and connect to the internet first, so they are not lost.');
  });

  return (
    <Page title={lapsed ? 'Your time has ended' : 'Pay for Boss POS'}>
      <p className="text-sm text-zinc-400 text-center">
        {lapsed ? 'Your records are safe. Pay to open the till again.' : 'Time you pay for is added after the days you still have.'}
      </p>
      {!status ? (
        <p className="text-sm text-zinc-400 text-center">Connect to the internet to see how to pay.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Plan">
            {(['month', 'year'] as const).map((key) => (
              <button key={key} aria-pressed={plan === key} onClick={() => setPlan(key)}
                className={`rounded-xl border p-3 text-center ${plan === key ? 'border-gold-brand bg-gold-brand/10' : 'border-white/10'}`}>
                <span className="block text-base font-black text-white">{ugx(status[key])}</span>
                <span className="block text-xs text-zinc-400">per {key}</span>
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-white/10 p-3 text-sm text-zinc-300">
            {status.payTo.momoNumber ? (
              <p>Send <b className="text-white">{ugx(status[plan])}</b> by mobile money to <b className="text-white">{status.payTo.momoNumber}</b>{status.payTo.momoName && ` (${status.payTo.momoName})`}.</p>
            ) : (
              <p>Contact us on WhatsApp <a className="underline text-white" href="https://wa.me/256727790003">0727 790003</a> to pay.</p>
            )}
            {status.payTo.notes && <p className="mt-1 text-zinc-400">{status.payTo.notes}</p>}
          </div>
          {status.pending ? (
            <p className="text-sm text-amber-300 text-center">We are checking your payment {status.pending.reference}. The till opens when it is confirmed.</p>
          ) : (
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call('claim', { amount: status[plan], reference }); setReference(''); await onChecked(); }); }}>
              <input className={field} placeholder="Transaction ID from your message" aria-label="Transaction ID" value={reference} onChange={(e) => setReference(e.target.value)} required />
              <button className={primary} disabled={busy}>I have paid</button>
            </form>
          )}
          <button className={quiet} disabled={busy} onClick={() => void run(onChecked)}>Check again</button>
        </>
      )}
      {message && <p role="alert" className="text-sm text-rose-400 text-center">{message}</p>}
      {!lapsed && <button className={quiet} onClick={onClose}>Back to the till</button>}
      <button className={quiet} disabled={busy} onClick={() => void logOut()}>Log out of this shop</button>
    </Page>
  );
}

/** Forgets the shop on this phone. Refuses while sales are still waiting to be sent. */
export async function logOutOfShop(): Promise<boolean> {
  const { outboxCountAsync } = await import('../api');
  if (await outboxCountAsync()) return false;
  await clearShopData();
  saveShop('');
  setAuthToken(null);
  setStaffToken(null);
  window.location.replace('/');
  return true;
}

export default function AccountGate({ children }: { children: ReactNode }) {
  // A till that is already signed in on a single-shop install never waits.
  // A phone that has never signed in asks the server again each time, so it
  // is offered sign-up once that is switched on.
  const known = () => {
    if (getAuthToken()) rememberMainShop();
    return shopId() || getAuthToken() || localStorage.getItem(MODE_KEY) === 'off' ? 'app' : 'checking';
  };
  const [mode, setMode] = useState<'checking' | 'app' | 'auth'>(known);
  const [status, setStatus] = useState<Status | null>(null);
  const [until, setUntil] = useState(accessUntil);
  const [paying, setPaying] = useState(false);
  const [month, setMonth] = useState<number>();

  // Set while the shop waits on a payment, so only that wait closes the screen:
  // someone paying early keeps it open.
  const waiting = useRef(false);

  const refresh = useCallback(async () => {
    const next = await call<Status>('status');
    setStatus(next);
    rememberAccessUntil(next.accessUntil);
    setUntil(Date.parse(next.accessUntil));
    const blocked = Date.parse(next.accessUntil) <= Date.now() || !!next.pending;
    if (waiting.current && !blocked) setPaying(false);
    waiting.current = blocked;
  }, []);

  useEffect(() => {
    if (mode !== 'checking') return;
    call<{ enabled: boolean; month?: number }>('config')
      .then(({ enabled, month }) => {
        setMonth(month);
        setMode(enabled ? 'auth' : 'app');
      })
      .catch(() => setMode('app'));
  }, [mode]);

  useEffect(() => {
    if (!shopId()) return;
    const open = () => { setPaying(true); void refresh().catch(() => {}); };
    const check = () => { void refresh().catch(() => {}); };
    check();
    window.addEventListener(PAYMENT_EVENT, open);
    window.addEventListener('focus', check);
    const timer = window.setInterval(check, 5 * 60_000);
    return () => {
      window.removeEventListener(PAYMENT_EVENT, open);
      window.removeEventListener('focus', check);
      window.clearInterval(timer);
    };
  }, [refresh]);

  // The admin console and the marketer page have their own secrets, not a shop
  // log in, so neither the sign-up screen nor the pay screen may cover them.
  if (window.location.hash === '#admin' || window.location.hash.startsWith('#marketer-')) return <>{children}</>;
  if (mode === 'checking') return <Page title="Opening…">{null}</Page>;
  if (mode === 'auth') return <SignIn month={month} />;
  // Checked against the saved date too, so switching off the internet does not
  // keep an ended shop selling.
  const lapsed = !!shopId() && until > 0 && Date.now() > until;
  if (lapsed || paying) return <Pay status={status} lapsed={lapsed} onClose={() => setPaying(false)} onChecked={refresh} />;
  return <>{children}</>;
}
