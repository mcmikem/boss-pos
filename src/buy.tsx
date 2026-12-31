// BOSS Buy: what shops show and what people post, in one place to look.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, BadgeCheck, House, MapPin, Phone, Plus, Search, Share2, ShoppingBag, Store, UserRound, X } from 'lucide-react';
import { shopWhatsApp } from './utils/shopPage';
import { areasIn, askLink, categoryOf, EVERYTHING, itemPath, look, mixed, posted, priceText, shopsIn, type BuyItem, type Lang, type Look, type Sort } from './market/items';
import { Card, CATEGORIES, Go, go, HELP, LangContext, LangSwitch, Logo, Picture, savedLang, useSay, WhatsAppIcon } from './market/ui';
import { MyItems, Sell } from './market/Sell';
import './market/market.css';
import { shareLink } from './utils/share';

const lookPath = (l: Look) => {
  const query = new URLSearchParams();
  if (l.q) query.set('q', l.q);
  if (l.cat) query.set('c', l.cat);
  if (l.kind !== 'all') query.set('from', l.kind);
  if (l.sort !== 'new') query.set('sort', l.sort);
  if (l.area) query.set('area', l.area);
  if (l.min) query.set('min', String(l.min));
  if (l.max) query.set('max', String(l.max));
  return `/buy/find?${query}`;
};
const lookFrom = (search: string): Look => {
  const query = new URLSearchParams(search);
  const kind = query.get('from');
  const sort = query.get('sort');
  const shillings = (key: string) => Number((query.get(key) || '').replace(/\D/g, ''));
  return { area: query.get('area') || '', min: shillings('min'), max: shillings('max'), q: query.get('q') || '', cat: query.get('c') || '', kind: kind === 'shop' || kind === 'person' ? kind : 'all', sort: sort === 'cheap' || sort === 'dear' ? sort : 'new' };
};

function SearchBox({ value, keep = EVERYTHING }: { value: string; keep?: Look }) {
  const say = useSay();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    go(lookPath({ ...keep, q: text.trim() }));
  };
  return (
    <form className="m-search" role="search" onSubmit={submit}>
      <Search aria-hidden="true" />
      <input type="search" enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={say('Fridge, sofa, Ntinda', 'Firiigi, entebe, Ntinda')} aria-label={say('Search BOSS Buy', 'Noonya ku BOSS Buy')} />
      <button>{say('Find it', 'Noonya')}</button>
    </form>
  );
}

/** Lowest and highest price, applied when the person leaves the box or presses Go. */
function PriceBox({ value, label, onSet }: { value: number; label: string; onSet: (n: number) => void }) {
  const [text, setText] = useState('');
  useEffect(() => setText(value ? value.toLocaleString('en-US') : ''), [value]);
  const typed = Number(text.replace(/\D/g, ''));
  const save = () => { if (typed !== value) onSet(typed); };
  return <input inputMode="numeric" enterKeyHint="go" aria-label={label} placeholder={label} value={text} onBlur={save}
    onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
    onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '').slice(0, 10)); setText(n ? n.toLocaleString('en-US') : ''); }} />;
}

function SellBand() {
  const say = useSay();
  return (
    <section className="m-band">
      <div>
        <h2>{say('Got something you don’t use?', 'Olina ekintu ky’otakozesa?')}</h2>
        <p>{say('Someone may be looking for it.', 'Waliwo ayinza okuba ng’akinoonya.')}</p>
        <ol>
          <li>{say('Take a photo', 'Kuba ekifaananyi')}</li>
          <li>{say('Put your price', 'Teekako ebbeeyi')}</li>
          <li>{say('Buyers write to you on WhatsApp', 'Abaguzi bakuwandiikira ku WhatsApp')}</li>
        </ol>
        <Go to="/buy/sell" className="m-btn">{say('Sell it now', 'Kitunde kati')}</Go>
      </div>
      <img src="/market/seller.jpg" alt="" loading="lazy" width="390" height="611" />
    </section>
  );
}

function Shelf({ title, all, items }: { title: string; all: string; items: BuyItem[] }) {
  const say = useSay();
  return (
    <section className="m-wrap">
      <header className="m-head"><h2>{title}</h2><Go to={all}>{say('See all', 'Laba byonna')}</Go></header>
      <div className="m-grid">{items.slice(0, 8).map((i) => <Card key={i.id} item={i} />)}</div>
    </section>
  );
}

function Home({ items }: { items: BuyItem[] }) {
  const say = useSay();
  const people = items.filter((i) => i.kind === 'person');
  const fromShops = mixed(items.filter((i) => i.kind === 'shop'));
  const shops = useMemo(() => shopsIn(items), [items]);
  return (
    <>
      <section className="m-hero">
        <div>
          <h1>{say('What are you looking for?', 'Onoonya ki?')}</h1>
          <p>{say('Used things from people. Goods from local shops.', 'Ebikozeseddwako okuva mu bantu. Ebyamaguzi okuva mu maduuka.')}</p>
          <SearchBox value="" />
          <p className="m-sure"><BadgeCheck aria-hidden="true" />{say('We check everything people post.', 'Tukebera byonna abantu bye bateekako.')}</p>
        </div>
        <picture><source media="(max-width: 639px)" srcSet="/market/hero-phone.jpg" /><img src="/market/hero.jpg" alt="" width="497" height="452" /></picture>
      </section>

      <nav className="m-cats" aria-label={say('Kinds of things', 'Ebika by’ebintu')}>
        {CATEGORIES.map(({ id, en, lu, Icon }) => <Go key={id} to={lookPath({ ...EVERYTHING, cat: id })}><span><Icon aria-hidden="true" /></span>{say(en, lu)}</Go>)}
      </nav>

      {items.length > 0 ? (
        <>
          {people.length > 0 && <Shelf title={say('People are selling', 'Abantu bye batunda')} all={lookPath({ ...EVERYTHING, kind: 'person' })} items={people} />}
          {fromShops.length > 0 && <Shelf title={say('Shops are selling', 'Amaduuka bye gatunda')} all={lookPath({ ...EVERYTHING, kind: 'shop' })} items={fromShops} />}
        </>
      ) : (
        <section className="m-wrap m-first">
          <h2>{say('Be the first to sell here.', 'Beera asooka okutunda wano.')}</h2>
          <p>{say('BOSS Buy has just opened, so buyers will see your item at the top.', 'BOSS Buy yaakaggulawo, ekintu kyo abaguzi kye banaasooka okulaba.')}</p>
          <Go to="/buy/sell" className="m-btn dark">{say('Sell something', 'Tunda ekintu')}</Go>
        </section>
      )}

      {shops.length > 0 && (
        <section className="m-wrap">
          <header className="m-head"><h2>{say('Shops you can visit', 'Amaduuka g’osobola okukyalira')}</h2></header>
          <div className="m-shops">{shops.map((s) => (
            <a key={s.link} href={s.link}>
              {s.items.some((i) => i.photo)
                ? <span className="m-trio">{s.items.filter((i) => i.photo).slice(0, 3).map((i) => <span key={i.id}><Picture item={i} /></span>)}</span>
                : <span className="m-sign"><Store aria-hidden="true" />{s.items.slice(0, 3).map((i) => i.name).join(', ')}</span>}
              <b>{s.name}</b>
              <small>{[s.place, say(`${s.items.length} ${s.items.length === 1 ? 'thing' : 'things'} to see`, `ebintu ${s.items.length}`)].filter(Boolean).join(' · ')}</small>
            </a>
          ))}</div>
        </section>
      )}

      <SellBand />

      <section className="m-wrap m-safe">
        <h2>{say('Don’t get cheated.', 'Tebakubba.')}</h2>
        <ul>
          <li><b>{say('We check what people post.', 'Tukebera abantu bye bateekako.')}</b>{say('We look at the photos and the seller’s WhatsApp number first.', 'Tusooka kukebera ebifaananyi ne nnamba y’omutunzi eya WhatsApp.')}</li>
          <li><b>{say('Never send money first.', 'Tosooka kuweereza ssente.')}</b>{say('Pay when the item is in your hands.', 'Sasula ng’ekintu kiri mu mikono gyo.')}</li>
          <li><b>{say('Meet where people are.', 'Musisinkane awali abantu.')}</b>{say('A shop, a stage or a petrol station in daytime.', 'Ku dduuka, ku siteegi oba ku ssundiro emisana.')}</li>
          <li><b>{say('Test it before you pay.', 'Kigezese nga tonnasasula.')}</b>{say('Plug it in, switch it on, try it on.', 'Kisseeko amasannyalaze, kikoleeze, kyambale.')}</li>
        </ul>
      </section>

      <section className="m-owner">
        <div className="m-wrap">
          <h2>{say('Do you own a shop or do a trade?', 'Olina edduuka oba omulimu?')}</h2>
          <p>{say('With BOSS POS you get your own page here, with your products and the work you do.', 'BOSS POS ekuwa omuko gwo wano, n’ebintu byo n’emirimu gy’okola.')}</p>
          <a className="m-btn dark" href="https://bosspos.imac.design">{say('See BOSS POS', 'Laba BOSS POS')}</a>
        </div>
      </section>
    </>
  );
}

function Find({ items, look: now }: { items: BuyItem[]; look: Look }) {
  const say = useSay();
  const found = look(items, now);
  const change = (part: Partial<Look>) => go(lookPath({ ...now, ...part }));
  const cat = CATEGORIES.find((c) => c.id === now.cat);
  const areas = useMemo(() => areasIn(items), [items]);
  const narrowed = !!(now.area || now.min || now.max || now.kind !== 'all');
  const title = now.q ? `“${now.q}”` : cat ? say(cat.en, cat.lu) : say('Everything', 'Byonna');
  return (
    <section className="m-wrap m-find">
      <SearchBox value={now.q} keep={now} />
      <div className="m-chips">
        {CATEGORIES.map((c) => <button key={c.id} type="button" aria-pressed={now.cat === c.id} onClick={() => change({ cat: now.cat === c.id ? '' : c.id })}>{say(c.en, c.lu)}{now.cat === c.id && <X aria-hidden="true" />}</button>)}
      </div>
      <header className="m-head">
        <h1>{title} <small>{found.length}</small></h1>
        <div className="m-tools">
          <select aria-label={say('Area', 'Ekitundu')} value={now.area} onChange={(e) => change({ area: e.target.value })}>
            <option value="">{say('All areas', 'Ebitundu byonna')}</option>
            {now.area && !areas.some((a) => a.id === now.area) && <option value={now.area}>{now.area}</option>}
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.n})</option>)}
          </select>
          <select aria-label={say('Who is selling', 'Ani atunda')} value={now.kind} onChange={(e) => change({ kind: e.target.value as Look['kind'] })}>
            <option value="all">{say('Shops and people', 'Amaduuka n’abantu')}</option><option value="shop">{say('Shops', 'Amaduuka')}</option><option value="person">{say('People', 'Abantu')}</option>
          </select>
          <span className="m-range"><PriceBox value={now.min} label={say('From USh', 'Okuva USh')} onSet={(min) => change({ min })} />
            <PriceBox value={now.max} label={say('To USh', 'Okutuuka USh')} onSet={(max) => change({ max })} /></span>
          <select aria-label={say('Order', 'Ensengeka')} value={now.sort} onChange={(e) => change({ sort: e.target.value as Sort })}>
            <option value="new">{say('Newest', 'Ebipya')}</option><option value="cheap">{say('Cheapest', 'Ebya layisi')}</option><option value="dear">{say('Highest price', 'Eby’ebbeeyi')}</option>
          </select>
        </div>
      </header>
      {found.length > 0
        ? <div className="m-grid">{(now.sort === 'new' ? mixed(found) : found).map((i) => <Card key={i.id} item={i} />)}</div>
        : narrowed ? (
          <div className="m-empty">
            <h2>{say('Nothing fits that.', 'Tewali kituukiridde.')}</h2>
            <p>{say('Try another area or price.', 'Gezaako ekitundu oba ebbeeyi endala.')}</p>
            <button type="button" className="m-btn" onClick={() => change({ area: '', min: 0, max: 0, kind: 'all' })}>{say('Clear area and price', 'Ggyako ekitundu n’ebbeeyi')}</button>
          </div>
        ) : (
          <div className="m-empty">
            <h2>{say('Nobody is selling that yet.', 'Tewali akitunda.')}</h2>
            <p>{say('Do you have one? You would be the only seller.', 'Olina ekiri nga kyo? Ggwe wekka ajja okukitunda.')}</p>
            <Go to="/buy/sell" className="m-btn">{say('Sell yours', 'Tunda ekikyo')}</Go>
          </div>
        )}
    </section>
  );
}

function Item({ item, items, lang }: { item: BuyItem; items: BuyItem[]; lang: Lang }) {
  const say = useSay();
  const pics = item.photos.length ? item.photos : item.photo ? [item.photo] : [];
  const [at, setAt] = useState(0);
  const number = shopWhatsApp(item.phone);
  const others = items.filter((i) => i.id !== item.id);
  const sameShop = (i: BuyItem) => !!i.shop && i.shop === item.shop;
  const like = [...others.filter(sameShop), ...others.filter((i) => !sameShop(i) && categoryOf(i) === categoryOf(item))].slice(0, 4);
  const link = `${window.location.origin}${itemPath(item)}`;
  const share = () => shareLink(`${item.name}, ${priceText(item.price, lang)}`, link);
  return (
    <>
      <article className="m-item">
        <div className="m-stage">
          {pics.length ? <img key={pics[at]} src={pics[at]} alt={item.name} /> : <Picture item={item} big />}
          {pics.length > 1 && <div className="m-thumbs">{pics.map((p, i) => <button key={p} type="button" aria-label={`${say('Photo', 'Ekifaananyi')} ${i + 1}`} aria-pressed={i === at} onClick={() => setAt(i)}><img src={p} alt="" /></button>)}</div>}
        </div>
        <div className="m-facts">
          <p className="m-big">{item.from && <small>{say('From', 'Okuva ku')} </small>}{priceText(item.price, lang)}</p>
          <h1>{item.name}</h1>
          <p className="m-bits">
            {item.condition && <span>{item.condition === 'new' ? say('New', 'Kipya') : say('Used', 'Kikozeseddwako')}</span>}
            {item.negotiable && <span>{say('You can bargain', 'Osobola okulamuza')}</span>}
            {item.posted && <span>{posted(item.posted, lang)}</span>}
          </p>
          {item.details && <p className="m-details">{item.details}</p>}
          <div className="m-seller">
            <span>{item.kind === 'shop' ? <Store aria-hidden="true" /> : <UserRound aria-hidden="true" />}</span>
            <div><b>{item.seller}</b><small><MapPin aria-hidden="true" />{item.place || (item.kind === 'shop' ? say('Shop', 'Dduuka') : '')}</small></div>
            {item.shop && <a href={item.shop}>{say('Open the shop', 'Ggulawo edduuka')}</a>}
          </div>
          {item.checked && <p className="m-sure"><BadgeCheck aria-hidden="true" />{say('We checked this post and the seller’s number.', 'Twakebera ekintu kino ne nnamba y’omutunzi.')}</p>}
          {number && (
            <div className="m-act">
              <a className="m-btn green" target="_blank" rel="noreferrer" href={askLink(number, item, lang, window.location.origin)}><WhatsAppIcon />{say('Ask on WhatsApp', 'Mubuuze ku WhatsApp')}</a>
              {item.call && <a className="m-btn line" href={`tel:+${number}`} aria-label={say('Call', 'Muyite')}><Phone aria-hidden="true" /></a>}
            </div>
          )}
          <p className="m-warn">{say('Never send money before you see the item.', 'Toweereza ssente nga tonnalaba kintu.')}</p>
          <p className="m-small"><button type="button" onClick={share}><Share2 aria-hidden="true" />{say('Share', 'Gabana')}</button>
            <a target="_blank" rel="noreferrer" href={`https://wa.me/${HELP}?text=${encodeURIComponent(`I want to report this on BOSS Buy: ${item.name}\n${link}`)}`}>{say('Something wrong? Tell us', 'Waliwo ekikyamu? Tubuulire')}</a></p>
        </div>
      </article>
      {like.length > 0 && <section className="m-wrap"><header className="m-head"><h2>{say('You may also like', 'Laba na bino')}</h2></header><div className="m-grid">{like.map((i) => <Card key={i.id} item={i} />)}</div></section>}
    </>
  );
}

function App() {
  const [lang, keep] = useState<Lang>(savedLang);
  const [, moved] = useState(0);
  const [items, setItems] = useState<BuyItem[] | null>(null);
  const [error, setError] = useState<'' | 'closed' | 'offline'>('');
  const setLang = (next: Lang) => { keep(next); try { localStorage.setItem('boss_buy_lang', next); } catch { /* private window */ } };
  const say = (en: string, lu: string) => (lang === 'lu' ? lu : en);

  const load = () => {
    setError('');
    fetch('/api/public/buy').then(async (res) => {
      if (!res.ok) return setError(res.status === 404 ? 'closed' : 'offline');
      setItems(((await res.json()) as { items: BuyItem[] }).items);
    }).catch(() => setError('offline'));
  };
  useEffect(() => {
    load();
    const move = () => moved((n) => n + 1);
    window.addEventListener('popstate', move);
    return () => window.removeEventListener('popstate', move);
  }, []);
  useEffect(() => { document.documentElement.lang = lang === 'lu' ? 'lg' : 'en'; }, [lang]);

  const path = window.location.pathname.replace(/\/$/, '');
  const view = new URLSearchParams(window.location.search).get('remove') ? 'mine' : path.split('/')[2] || 'home';
  const id = view === 'item' ? decodeURIComponent(path.split('/')[3] || '') : '';
  const item = items?.find((i) => i.id === id);
  useEffect(() => { document.title = item ? `${item.name}, ${priceText(item.price, lang)} · BOSS Buy` : 'BOSS Buy: buy and sell in Uganda'; }, [item, lang]);

  const waiting = !items && !error && view !== 'sell' && view !== 'mine';
  const body = () => {
    if (view === 'sell') return <Sell />;
    if (view === 'mine') return <MyItems />;
    if (error) return (
      <div className="m-empty"><h2>{error === 'closed' ? say('BOSS Buy is closed for now.', 'BOSS Buy ekyaggaddwa.') : say('No internet?', 'Tewali yintaneeti?')}</h2>
        <button type="button" className="m-btn" onClick={load}>{say('Try again', 'Ddamu ogezeeko')}</button></div>
    );
    if (waiting) return <div className="m-wrap m-grid m-ghosts" aria-label={say('Loading', 'Birindirire')}>{Array.from({ length: 8 }, (_, i) => <span key={i} />)}</div>;
    if (view === 'item') return item ? <Item key={item.id} item={item} items={items || []} lang={lang} />
      : <div className="m-empty"><h2>{say('This item is gone.', 'Ekintu kino tekikyaliwo.')}</h2><p>{say('It was sold or its time ended.', 'Kyaguziddwa oba ekiseera kyakyo kyaggwaako.')}</p><Go to="/buy" className="m-btn">{say('See other things', 'Laba ebirala')}</Go></div>;
    if (view === 'find') return <Find items={items || []} look={lookFrom(window.location.search)} />;
    return <Home items={items || []} />;
  };

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <div className={`m-app v-${view}`}>
        <header className="m-top"><div>
          {view !== 'home' && <button type="button" className="m-back" aria-label={say('Back', 'Emabega')} onClick={() => (window.history.length > 1 ? window.history.back() : go('/buy'))}><ArrowLeft aria-hidden="true" /></button>}
          <Go to="/buy" className="m-logo" label="BOSS Buy"><Logo /></Go>
          <LangSwitch />
          <Go to="/buy/mine" className="m-toplink">{say('My items', 'Ebyange')}</Go>
          <Go to="/buy/sell" className="m-btn m-topsell">{say('Sell something', 'Tunda ekintu')}</Go>
        </div></header>
        <main>{body()}</main>
        {view !== 'sell' && <footer className="m-foot"><Logo /><p>{say('By IMAC Technologies, Kyebando, Kampala', 'Ya IMAC Technologies, Kyebando, Kampala')}</p>
          <p><a href={`https://wa.me/${HELP}`} target="_blank" rel="noreferrer">WhatsApp 0727 790 003</a> <a href="https://bosspos.imac.design/privacy.html">{say('Privacy', 'Ebyekyama')}</a></p></footer>}
        {view !== 'sell' && view !== 'item' && <nav className="m-tabs" aria-label="BOSS Buy">
          <Go to="/buy" className={view === 'home' ? 'on' : ''}><House aria-hidden="true" />{say('Home', 'Awaka')}</Go>
          <Go to="/buy/sell" className="sell"><span><Plus aria-hidden="true" /></span>{say('Sell', 'Tunda')}</Go>
          <Go to="/buy/mine" className={view === 'mine' ? 'on' : ''}><ShoppingBag aria-hidden="true" />{say('My items', 'Ebyange')}</Go>
        </nav>}
      </div>
    </LangContext.Provider>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
