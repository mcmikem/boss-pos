// One shop's own page. A separate entry, so a buyer never downloads the till.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Clock, MapPin, Phone, Search, Share2 } from 'lucide-react';
import { shopWhatsApp, orderLink, type PublicShop } from './utils/shopPage';
import { priceText, type Lang } from './market/items';
import { HELP, LangContext, LangSwitch, Logo, Picture, savedLang, WhatsAppIcon } from './market/ui';
import './market/market.css';
import { shareLink } from './utils/share';

export function ShopPage({ slug }: { slug: string }) {
  const [lang, keep] = useState<Lang>(savedLang);
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [error, setError] = useState<'' | 'gone' | 'offline'>('');
  const [query, setQuery] = useState('');
  const setLang = (next: Lang) => { keep(next); try { localStorage.setItem('boss_buy_lang', next); } catch { /* private window */ } };
  const say = (en: string, lu: string) => (lang === 'lu' ? lu : en);

  useEffect(() => {
    fetch(`/api/public/shop/${encodeURIComponent(slug)}`).then(async (res) => {
      if (!res.ok) return setError(res.status === 404 ? 'gone' : 'offline');
      const data = (await res.json()) as PublicShop;
      document.title = `${data.name} · BOSS`;
      setShop(data);
    }).catch(() => setError('offline'));
  }, [slug]);

  const number = shop ? shopWhatsApp(shop.phone) : '';
  const services = shop?.services || [];
  const found = (shop?.products || []).filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const link = window.location.href.split('?')[0];
  const share = () => shareLink(shop?.name || 'BOSS Buy', link);

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <div className="m-app v-shop">
        <header className="m-top"><div><a href="/buy" className="m-logo" aria-label="BOSS Buy"><Logo /></a><LangSwitch /></div></header>
        <main>
          {error && <div className="m-empty"><h2>{error === 'gone' ? say('This shop page is closed.', 'Edduuka lino liggaddwa ku yintaneeti.') : say('No internet?', 'Tewali yintaneeti?')}</h2></div>}
          {!shop && !error && <div className="m-wrap m-grid m-ghosts">{Array.from({ length: 8 }, (_, i) => <span key={i} />)}</div>}
          {shop && (
            <>
              <section className="m-front"><div className="m-wrap">
                {shop.logo && <img src={shop.logo} alt="" />}
                <div>
                  <h1>{shop.name}</h1>
                  <p>{shop.place && <span><MapPin aria-hidden="true" />{shop.place}</span>}{shop.opens && shop.closes && <span><Clock aria-hidden="true" />{shop.opens} – {shop.closes}</span>}</p>
                </div>
                <div className="m-frontact">
                  {number && <a className="m-btn green" target="_blank" rel="noreferrer" href={`https://wa.me/${number}`}><WhatsAppIcon />WhatsApp</a>}
                  {shop.call && number && <a className="m-btn line" href={`tel:+${number}`}><Phone aria-hidden="true" />{say('Call', 'Kuba essimu')}</a>}
                  <button type="button" className="m-btn line" onClick={share} aria-label={say('Share', 'Gabana')}><Share2 aria-hidden="true" /></button>
                </div>
              </div></section>
              {(shop.about || services.length > 0) && <section className="m-wrap m-about">
                {shop.about && <p>{shop.about}</p>}
                {services.length > 0 && <>
                  <h2>{say('What we do', 'Bye tukola')}</h2>
                  <ul>{services.map((s) => (
                    <li key={s.id}>
                      <span className="m-pic"><Picture item={{ name: s.name, photo: s.photo, photos: [], category: 'services' }} /></span>
                      <div><b>{s.name}</b><small>{priceText(s.price, lang)}</small></div>
                      {number && <a className="m-btn green small" target="_blank" rel="noreferrer" href={orderLink(number, shop.name, s)}><WhatsAppIcon />{say('Ask', 'Buuza')}</a>}
                    </li>
                  ))}</ul>
                </>}
              </section>}
              {(shop.products.length > 0 || services.length === 0) && <section className="m-wrap">
                {services.length > 0 && <header className="m-head"><h2>{say('What we sell', 'Bye tutunda')}</h2></header>}
                {shop.products.length > 6 && <label className="m-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={say('Search this shop', 'Noonya mu dduuka lino')} aria-label={say('Search this shop', 'Noonya mu dduuka lino')} /></label>}
                {found.length === 0 && <div className="m-empty"><p>{shop.products.length ? say('Nothing by that name.', 'Tewali kiyitibwa bwe kityo.') : say('No products yet.', 'Tewannabaawo bintu.')}</p></div>}
                <div className="m-grid">{found.map((p, i) => (
                  <div className="m-card" key={`${p.name}-${i}`}>
                    <span className="m-pic"><Picture item={{ name: p.name, photo: p.photo, photos: [], category: '', group: p.category }} /></span>
                    <span className="m-price">{p.from && <small>{say('From', 'Okuva ku')} </small>}{priceText(p.price, lang)}</span>
                    {p.photo && <span className="m-name">{p.name}</span>}
                    {number && <a className="m-btn green small" href={orderLink(number, shop.name, p)} target="_blank" rel="noreferrer"><WhatsAppIcon />{say('Order', 'Lagiriza')}</a>}
                  </div>
                ))}</div>
              </section>}
            </>
          )}
        </main>
        <footer className="m-foot"><Logo />
          <p>{say('You pay the shop directly. Look at the goods before you pay.', 'Sasula dduuka lyennyini. Sooka olabe ebintu.')}</p>
          <p><a href="https://bosspos.imac.design">{say('Get a page for your shop', 'Funa omuko gw’edduuka lyo')}</a> <a target="_blank" rel="noreferrer" href={`https://wa.me/${HELP}?text=${encodeURIComponent(`I want to report the BOSS shop page: ${slug}`)}`}>{say('Report this shop', 'Loopa edduuka lino')}</a></p>
        </footer>
      </div>
    </LangContext.Provider>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<ShopPage slug={decodeURIComponent(window.location.pathname.split('/')[2] || '')} />);
