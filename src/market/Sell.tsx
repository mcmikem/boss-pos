// Selling on BOSS Buy: one short form with the buyer's view beside it.
import { useEffect, useState, type FormEvent } from 'react';
import { Camera, X, Check, Clock3 } from 'lucide-react';
import { CATEGORIES, Card, go, HELP, useSay, WhatsAppIcon } from './ui';
import { itemPath, money, type BuyItem } from './items';

interface Mine { id: string; key: string; name: string; price: number; phone?: string }
const MINE = 'boss_buy_mine';
const DRAFT = 'boss_buy_draft';
const read = <T,>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) || '') as T; } catch { return fallback; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window */ } };

/** A phone photo is several megabytes; buyers on data need far less. */
async function shrink(file: File): Promise<string> {
  const original = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(new Error());
    reader.readAsDataURL(file);
  });
  const image = new Image();
  await new Promise<void>((done, fail) => { image.onload = () => done(); image.onerror = () => fail(new Error()); image.src = original; });
  const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

async function send<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Object.assign(new Error(data?.error || ''), { field: data?.field || '' });
  return data as T;
}

const BLANK = { name: '', price: '', category: '', condition: '', negotiable: false, place: '', details: '', seller: '', phone: '' };
/** Sent from the seller's own WhatsApp, so it proves the number is theirs. */
const proveLink = (m: Mine) => `https://wa.me/${HELP}?text=${encodeURIComponent(`I put ${m.name} (${money(m.price)}) on BOSS Buy. This is my number. Ref ${m.id}`)}`;
const amount = (text: string) => Number(text.replace(/\D/g, ''));

export function Sell() {
  const say = useSay();
  const [form, setForm] = useState(() => ({ ...BLANK, ...read(DRAFT, {}) }));
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: string; text: string } | null>(null);
  const [done, setDone] = useState<Mine | null>(null);

  useEffect(() => { write(DRAFT, form); }, [form]);
  const set = (change: Partial<typeof form>) => { setForm((f) => ({ ...f, ...change })); setProblem(null); };

  const add = async (files: FileList | null) => {
    for (const file of Array.from(files || []).slice(0, 4 - photos.length)) {
      try {
        const small = await shrink(file);
        setPhotos((p) => [...p, small].slice(0, 4));
        setProblem(null);
      } catch {
        setProblem({ field: 'photos', text: say('That file is not a photo. Try another one.', 'Ekyo si kifaananyi. Gezaako ekirala.') });
      }
    }
  };

  const missing = (): { field: string; text: string } | null => {
    if (!photos.length) return { field: 'photos', text: say('Add a photo first.', 'Sooka oteekeko ekifaananyi.') };
    if (form.name.trim().length < 3) return { field: 'name', text: say('Say what you are selling.', 'Wandiika ky’otunda.') };
    if (amount(form.price) < 100) return { field: 'price', text: say('Put the price in shillings.', 'Teekako ebbeeyi mu siringi.') };
    if (!form.place.trim()) return { field: 'place', text: say('Say where the item is.', 'Wandiika ekintu gye kiri.') };
    if (!form.seller.trim()) return { field: 'seller', text: say('Write your name.', 'Wandiika erinnya lyo.') };
    if (form.phone.replace(/\D/g, '').length < 9) return { field: 'phone', text: say('Write your WhatsApp number, like 0772 123456.', 'Wandiika nnamba yo eya WhatsApp, nga 0772 123456.') };
    return null;
  };
  const show = (p: { field: string; text: string }) => {
    setProblem(p);
    document.getElementById(`sell-${p.field}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const gap = missing();
    if (gap) return show(gap);
    setBusy(true);
    try {
      const made = await send<{ id: string; key: string }>('/api/public/buy', { ...form, price: amount(form.price), photos });
      const mine = { ...made, name: form.name.trim(), price: amount(form.price), phone: form.phone.trim() };
      write(MINE, [mine, ...read<Mine[]>(MINE, [])].slice(0, 20));
      // The next item is new, but the seller is the same person.
      setForm({ ...BLANK, place: form.place, seller: form.seller, phone: form.phone });
      setPhotos([]);
      setDone(mine);
      window.scrollTo(0, 0);
    } catch (err) {
      const { message, field } = err as Error & { field?: string };
      show({ field: field || 'send', text: message || say('Not sent. Check your internet and try again.', 'Tekigenze. Kebera yintaneeti ogezeeko nate.') });
    } finally {
      setBusy(false);
    }
  };

  if (done) return (
    <section className="m-done">
      <span className="m-tick"><Check aria-hidden="true" /></span>
      <h1>{say('One step left.', 'Ekisigaddeyo kimu.')}</h1>
      <p>{say(`Send us a WhatsApp from the number you wrote, ${done.phone}. It shows the number is yours. Then we check your ${done.name} and put it up.`, `Tuweereze obubaka ku WhatsApp ng’okozesa nnamba gye wawandiise, ${done.phone}. Bulaga nti nnamba yiyo. Olwo tukebere ${done.name} tukiteekeko.`)}</p>
      <a className="m-btn green" target="_blank" rel="noreferrer" href={proveLink(done)}><WhatsAppIcon />{say('Send the WhatsApp', 'Weereza ku WhatsApp')}</a>
      <button type="button" className="m-btn line" onClick={() => setDone(null)}>{say('Sell another thing', 'Tunda ekirala')}</button>
      <button type="button" className="m-link" onClick={() => go('/buy/mine')}>{say('See my items', 'Laba ebintu byange')}</button>
    </section>
  );

  const error = (field: string) => (problem?.field === field ? <span className="m-error" role="alert">{problem.text}</span> : null);
  const text = (field: 'name' | 'place' | 'seller' | 'phone', label: string, extra: Record<string, string | number> = {}) => (
    <label className="m-field" id={`sell-${field}`}><b>{label}</b>
      <input value={form[field]} onChange={(e) => set({ [field]: e.target.value })} aria-invalid={problem?.field === field} {...extra} />
      {error(field)}
    </label>
  );
  const preview: BuyItem = {
    kind: 'person', id: 'preview', name: form.name || say('What you are selling', 'Ky’otunda'), price: amount(form.price), from: false, photo: photos[0] || '', photos, place: form.place || say('Your place', 'Gy’oli'),
    seller: form.seller, phone: '', call: false, details: '', shop: '', category: form.category || 'other', condition: form.condition, negotiable: form.negotiable, posted: new Date().toISOString(),
  };

  return (
    <div className="m-sell">
      <form onSubmit={submit} noValidate>
        <h1>{say('What are you selling?', 'Otunda ki?')}</h1>
        <p className="m-sub">{say('It takes about a minute. You pay nothing to post.', 'Kitwala nga ddakiika emu. Tosasula kuteekako.')}</p>

        <div className="m-photos" id="sell-photos">
          {photos.map((p, i) => (
            <span key={p.slice(-40)} className="m-shot"><img src={p} alt={`${i + 1}`} />
              <button type="button" aria-label={say('Remove photo', 'Ggyako ekifaananyi')} onClick={() => setPhotos(photos.filter((x) => x !== p))}><X aria-hidden="true" /></button></span>
          ))}
          {photos.length < 4 && (
            <label className={photos.length ? 'm-addshot small' : 'm-addshot'}>
              <Camera aria-hidden="true" />
              <b>{photos.length ? say('Add', 'Yongerako') : say('Take a photo', 'Kuba ekifaananyi')}</b>
              {!photos.length && <small>{say('Up to 4. Good light sells faster.', 'Okutuusa ku 4. Kikubire awali ekitangaala.')}</small>}
              <input type="file" accept="image/*" multiple onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
            </label>
          )}
        </div>
        {error('photos')}

        {text('name', say('Name of the item', 'Erinnya ly’ekintu'), { placeholder: say('Samsung fridge, 2 doors', 'Firiigi ya Samsung, enzigi 2'), maxLength: 80 })}
        <label className="m-field" id="sell-price"><b>{say('Price', 'Ebbeeyi')}</b>
          <span className="m-money"><i>USh</i><input inputMode="numeric" placeholder="350,000" aria-invalid={problem?.field === 'price'}
            value={form.price ? amount(form.price).toLocaleString('en-US') : ''} onChange={(e) => set({ price: e.target.value.replace(/\D/g, '').slice(0, 10) })} /></span>
          {error('price')}
        </label>
        <label className="m-check"><input type="checkbox" checked={form.negotiable} onChange={(e) => set({ negotiable: e.target.checked })} /><span>{say('Buyers can bargain', 'Omuguzi asobola okulamuza')}</span></label>

        <fieldset className="m-field"><legend>{say('What kind of thing?', 'Kintu kya ngeri ki?')}</legend>
          <div className="m-picks">{CATEGORIES.map(({ id, en, lu, Icon }) => (
            <button key={id} type="button" aria-pressed={form.category === id} onClick={() => set(id === 'food' || id === 'services' ? { category: id, condition: '' } : { category: id })}><Icon aria-hidden="true" />{say(en, lu)}</button>
          ))}</div>
        </fieldset>
        {form.category !== 'food' && form.category !== 'services' && (
          <fieldset className="m-field"><legend>{say('New or used?', 'Kipya oba kikozeseddwako?')}</legend>
            <div className="m-picks">
              <button type="button" aria-pressed={form.condition === 'new'} onClick={() => set({ condition: 'new' })}>{say('New', 'Kipya')}</button>
              <button type="button" aria-pressed={form.condition === 'used'} onClick={() => set({ condition: 'used' })}>{say('Used', 'Kikozeseddwako')}</button>
            </div>
          </fieldset>
        )}
        <label className="m-field"><b>{say('Tell buyers more', 'Bagambe ebisingawo')}</b>
          <textarea rows={3} maxLength={600} value={form.details} onChange={(e) => set({ details: e.target.value })} placeholder={say('How old is it? Does anything not work?', 'Kimaze bbanga ki? Waliwo ekitakola?')} /></label>
        {text('place', say('Where is it?', 'Kiri wa?'), { placeholder: 'Kyebando, Kampala', maxLength: 80 })}
        {text('seller', say('Your name', 'Erinnya lyo'), { autoComplete: 'name', maxLength: 60 })}
        {text('phone', say('Your WhatsApp number', 'Nnamba yo eya WhatsApp'), { inputMode: 'tel', autoComplete: 'tel', placeholder: '0772 123456' })}
        <p className="m-note">{say('Buyers will see your name, number and place. The item stays up for 30 days.', 'Abaguzi bajja kulaba erinnya lyo, nnamba yo n’ekifo. Ekintu kimalako ennaku 30.')}</p>
        <div id="sell-send">{error('send')}</div>
        <button className="m-btn dark" disabled={busy}>{busy ? say('Sending…', 'Kigenda…') : say('Put it up for sale', 'Kiteeke ku katale')}</button>
      </form>
      <aside aria-hidden="true"><p>{say('What buyers will see', 'Abaguzi kye banaalaba')}</p><Card item={preview} onOpen={() => {}} /></aside>
    </div>
  );
}

export function MyItems() {
  const say = useSay();
  const [mine, setMine] = useState<Mine[]>(() => {
    const list = read<Mine[]>(MINE, []);
    // A take-down link sent to another phone brings the item with it.
    const [id, key] = (new URLSearchParams(window.location.search).get('remove') || '').split('.');
    return id && key && !list.some((m) => m.id === id) ? [{ id, key, name: '', price: 0 }, ...list] : list;
  });
  const [status, setStatus] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState(false);
  const [sure, setSure] = useState('');
  const [edit, setEdit] = useState<{ id: string; price: string; bad: string } | null>(null);

  useEffect(() => {
    if (!mine.length) return;
    send<{ statuses: Record<string, string>; prices: Record<string, number> }>('/api/public/buy/mine', { items: mine.map(({ id, key }) => ({ id, key })) })
      .then((r) => { setStatus(r.statuses); setPrices(r.prices || {}); setFailed(false); }, () => setFailed(true));
  }, [mine]);

  const reprice = async (e: FormEvent, item: Mine) => {
    e.preventDefault();
    if (!edit) return;
    const price = amount(edit.price);
    if (price < 100) return setEdit({ ...edit, bad: say('Put the price in shillings.', 'Teekako ebbeeyi mu siringi.') });
    try {
      await send(`/api/public/buy/${encodeURIComponent(item.id)}/price`, { key: item.key, price });
      const next = mine.map((m) => (m.id === item.id ? { ...m, price } : m));
      write(MINE, next);
      setMine(next);
      setEdit(null);
    } catch { setEdit({ ...edit, bad: say('Not saved. Check your internet and try again.', 'Tekiterekeddwa. Kebera yintaneeti ogezeeko nate.') }); }
  };

  const sold = async (item: Mine) => {
    try {
      await send(`/api/public/buy/${encodeURIComponent(item.id)}/remove`, { key: item.key });
      const rest = mine.filter((m) => m.id !== item.id);
      write(MINE, rest);
      setMine(rest);
    } catch { setFailed(true); }
  };
  const words: Record<string, string> = {
    waiting: say('Waiting for your WhatsApp and our check', 'Tulinda WhatsApp yo n’okukebera'), approved: say('Buyers can see it', 'Abaguzi bakiraba'),
    rejected: say('We did not put this one up', 'Kino tetukitaddeko'), ended: say('30 days are over', 'Ennaku 30 ziweddeko'), removed: say('Taken down', 'Kiggyiddwako'),
  };

  return (
    <section className="m-mine">
      <h1>{say('My items', 'Ebintu byange')}</h1>
      {failed && <p className="m-error" role="alert">{say('Could not reach BOSS Buy. Check your internet.', 'BOSS Buy tefunise. Kebera yintaneeti.')}</p>}
      {mine.length === 0 && (
        <div className="m-empty"><p>{say('What you sell from this phone shows here.', 'By’otunda ng’okozesa essimu eno birabikira wano.')}</p>
          <button type="button" className="m-btn" onClick={() => go('/buy/sell')}>{say('Sell something', 'Tunda ekintu')}</button></div>
      )}
      <ul>{mine.map((saved) => {
        const m = { ...saved, price: prices[saved.id] || saved.price };
        const up = status[m.id] === 'approved' || status[m.id] === 'waiting';
        const link = `${window.location.origin}${itemPath(m)}`;
        return (
          <li key={m.id}>
            <b>{m.name || say('Your item', 'Ekintu kyo')}</b>
            {m.price > 0 && <span>{money(m.price)}</span>}
            <em data-s={status[m.id]}><Clock3 aria-hidden="true" />{words[status[m.id]] || '…'}</em>
            {edit?.id === m.id && (
              <form className="m-reprice" onSubmit={(e) => void reprice(e, saved)} noValidate>
                <label className="m-field"><b>{say('New price', 'Ebbeeyi empya')}</b>
                  <span className="m-money"><i>USh</i><input autoFocus inputMode="numeric" aria-invalid={!!edit.bad} value={edit.price ? amount(edit.price).toLocaleString('en-US') : ''}
                    onChange={(e) => setEdit({ id: m.id, price: e.target.value.replace(/\D/g, '').slice(0, 10), bad: '' })} /></span>
                  {edit.bad && <span className="m-error" role="alert">{edit.bad}</span>}</label>
                <div><button className="m-btn dark">{say('Save price', 'Tereka ebbeeyi')}</button><button type="button" className="m-btn line" onClick={() => setEdit(null)}>{say('Cancel', 'Sazaamu')}</button></div>
              </form>
            )}
            {edit?.id !== m.id && <div>
              {status[m.id] === 'waiting' && <a className="m-btn green" target="_blank" rel="noreferrer" href={proveLink(m)}><WhatsAppIcon />{say('Send the WhatsApp', 'Weereza ku WhatsApp')}</a>}
              {up && <button type="button" className="m-btn line" onClick={() => setEdit({ id: m.id, price: String(m.price || ''), bad: '' })}>{say('Change price', 'Kyusa ebbeeyi')}</button>}
              {status[m.id] === 'approved' && <a className="m-btn green" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${m.name}, ${money(m.price)}\n${link}`)}`}><WhatsAppIcon />{say('Share it', 'Kigabane')}</a>}
              <button type="button" className="m-btn line" onClick={() => (sure === m.id ? void sold(m) : setSure(m.id))}>{sure === m.id ? say('Yes, take it down', 'Ye, kiggyeko') : status[m.id] === 'approved' ? say('It is sold', 'Kiguziddwa') : say('Remove', 'Kiggyeko')}</button>
            </div>}
          </li>
        );
      })}</ul>
    </section>
  );
}
