// The public shop page: what a buyer may see, and the owner's on/off switch.
// The address uses a name, never the shop id: the id also opens the lock screen.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { accountPhone } from './shops.js';

export const MAX_SHOWN = 200;
export const MAX_SERVICES = 20;
const SLUG = /^[a-z0-9-]{3,60}$/;

export function slugFor(name) {
  const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return base.length >= 3 ? base : 'shop';
}

/** Work a shop does for people: a name, a price if there is a fixed one, a photo. */
function readServices(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).flatMap((s) => {
    const id = String(s?.id || '');
    const name = String(s?.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!/^[a-z0-9]{6,20}$/.test(id) || !name || seen.has(id)) return [];
    seen.add(id);
    const price = Math.round(Number(s.price));
    return [{ id, name, price: price > 0 && price <= 1e10 ? price : 0, photo: /^\/uploads\/[\w-]+\.(jpe?g|png|webp)$/i.test(s.photo) ? s.photo : '' }];
  }).slice(0, MAX_SERVICES);
}

export function readPage(value) {
  let page = {};
  try { page = JSON.parse(value || '{}') || {}; } catch {}
  return {
    on: page.on === true,
    // The owner's own yes to being listed on BOSS Buy; a shop link alone is not that.
    buy: page.buy === true,
    slug: typeof page.slug === 'string' ? page.slug : '',
    phone: String(page.phone || ''),
    place: String(page.place || ''),
    call: page.call !== false,
    about: String(page.about || '').slice(0, 400),
    services: readServices(page.services),
    items: Array.isArray(page.items) ? page.items.map(String).slice(0, MAX_SHOWN) : [],
  };
}

/** Name, price and photo only: never stock, buying price or sales. */
export function publicProduct(row, slug) {
  let prices = [Number(row.price || 0)];
  try {
    const variants = JSON.parse(row.variants || '[]');
    const own = variants.map((v) => Number(v?.price || 0)).filter((n) => n > 0);
    if (own.length) prices = own;
  } catch {}
  return {
    name: row.name,
    category: row.category || '',
    price: Math.min(...prices),
    from: new Set(prices).size > 1,
    photo: row.imageurl ? `/api/public/shop/${slug}/photo/${encodeURIComponent(row.id)}` : '',
  };
}

/** A service's photo goes through the shop's address, like a product's. */
export const publicService = ({ id, name, price, photo }, slug) => ({ id, name, price, photo: photo ? `/api/public/shop/${slug}/photo/service-${id}` : '' });

/** Settings are stored as text, sometimes JSON-quoted. */
const text = (value) => {
  const raw = String(value || '');
  if (!raw.startsWith('"')) return raw;
  try { return String(JSON.parse(raw)); } catch { return raw; }
};
const clock = (value) => (/^\d{2}:\d{2}$/.test(text(value)) ? text(value) : '');

export function registerShopPagePublic(app, { sql, mainSql, asHandler, openShop }) {
  // Runs `serve` inside the right shop, with its page, or answers 404.
  const withPage = (serve) => asHandler(async (req, res) => {
    const slug = String(req.params.slug || '');
    const missing = () => res.status(404).json({ error: 'This shop page is not available' });
    if (!SLUG.test(slug)) return missing();
    const [found] = await mainSql`SELECT shop_id FROM shop_pages WHERE slug=${slug}`;
    if (!found) return missing();
    await openShop(found.shop_id, async (open) => {
      if (!open) return missing();
      const rows = await sql`SELECT key, value FROM settings WHERE key IN ('shopPage','shopName','receiptLogoUrl','openTime','closeTime')`;
      const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      const page = readPage(settings.shopPage);
      if (!page.on || page.slug !== slug) return missing();
      await serve(req, res, page, settings, missing);
    });
  });

  // What shops have put on BOSS Buy, for its search page.
  const shopItems = async () => {
    const found = await mainSql`SELECT slug, shop_id FROM shop_pages ORDER BY created_at DESC LIMIT 100`;
    const items = [];
    for (const { slug, shop_id: shopId } of found) {
      await openShop(shopId, async (open) => {
        if (!open) return;
        const rows = await sql`SELECT key, value FROM settings WHERE key IN ('shopPage','shopName')`;
        const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
        const page = readPage(settings.shopPage);
        if (!page.on || !page.buy || page.slug !== slug) return;
        const products = await sql`SELECT id, name, category, price, variants, imageurl FROM products WHERE deleted = false ORDER BY name`;
        const shown = new Set(page.items);
        const shop = settings.shopName || 'Shop';
        const from = { kind: 'shop', place: page.place, seller: shop, phone: page.phone, call: page.call, details: '', shop: `/s/${slug}`, photos: [], condition: '', negotiable: false, posted: '', checked: false };
        for (const s of page.services) items.push({ ...from, ...publicService(s, slug), id: `${slug}:service-${s.id}`, from: false, category: 'services', group: '' });
        for (const row of products) {
          if (!shown.has(String(row.id))) continue;
          const item = publicProduct(row, slug);
          items.push({ ...from, id: `${slug}:${row.id}`, name: item.name, price: item.price, from: item.from, photo: item.photo, category: '', group: item.category });
        }
      });
    }
    return items;
  };

  app.get('/api/public/shop/:slug', withPage(async (req, res, page, settings) => {
    const rows = await sql`SELECT id, name, category, price, variants, imageurl FROM products WHERE deleted = false ORDER BY name`;
    const shown = new Set(page.items);
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      name: settings.shopName || 'Shop',
      phone: page.phone,
      call: page.call,
      place: page.place,
      about: page.about,
      services: page.services.map((s) => publicService(s, page.slug)),
      // The upload's own address holds the shop id, so the logo is passed through too.
      logo: text(settings.receiptLogoUrl).startsWith('/uploads/') ? `/api/public/shop/${page.slug}/logo` : '',
      opens: clock(settings.openTime),
      closes: clock(settings.closeTime),
      products: rows.filter((r) => shown.has(String(r.id))).map((r) => publicProduct(r, page.slug)),
    });
  }));

  const sendUpload = async (res, url, missing) => {
    const upload = String(url || '').match(/^\/uploads\/(.+?)\.(?:jpe?g|png|webp)$/i);
    const [file] = upload ? await sql`SELECT data, content_type FROM uploads WHERE id=${upload[1]}` : [];
    if (!file) return missing();
    res.setHeader('Content-Type', file.content_type || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(Buffer.from(file.data));
  };

  app.get('/api/public/shop/:slug/logo', withPage(async (_req, res, _page, settings, missing) => {
    await sendUpload(res, text(settings.receiptLogoUrl), missing);
  }));

  app.get('/api/public/shop/:slug/photo/:id', withPage(async (req, res, page, _settings, missing) => {
    const service = page.services.find((s) => `service-${s.id}` === String(req.params.id));
    if (service) return sendUpload(res, service.photo, missing);
    if (!page.items.includes(String(req.params.id))) return missing();
    const [product] = await sql`SELECT imageurl FROM products WHERE id=${String(req.params.id)} AND deleted = false`;
    await sendUpload(res, product?.imageurl, missing);
  }));

  return shopItems;
}

export function registerShopPageOwner(app, { sql, mainSql, asHandler, requireManager, currentShop, audit }) {
  const load = async () => {
    const rows = await sql`SELECT key, value FROM settings WHERE key IN ('shopPage','shopName','shopPhone','ownerPhone','shopLocation')`;
    const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const page = readPage(s.shopPage);
    return { page: { ...page, phone: page.phone || s.shopPhone || s.ownerPhone || '', place: page.place || s.shopLocation || '' }, shopName: s.shopName || '' };
  };

  app.get('/api/shop-page', requireManager, asHandler(async (req, res) => {
    res.json({ ...(await load()).page, buyOpen: buyEnabled() });
  }));

  app.put('/api/shop-page', requireManager, asHandler(async (req, res) => {
    const { page: before, shopName } = await load();
    const body = req.body || {};
    const page = readPage(JSON.stringify({ ...before, on: body.on ?? before.on, buy: body.buy ?? before.buy, phone: body.phone ?? before.phone, place: body.place ?? before.place, call: body.call ?? before.call, items: body.items ?? before.items, about: body.about ?? before.about, services: body.services ?? before.services }));
    page.about = page.about.trim();
    page.place = page.place.trim().slice(0, 80);
    page.phone = page.phone.trim().slice(0, 20);
    if (page.on && !accountPhone(page.phone)) return res.status(400).json({ error: 'Enter the WhatsApp number buyers should use, like 0772 123456' });
    if (page.on && !page.slug) {
      const shop = currentShop();
      const [own] = await mainSql`SELECT slug FROM shop_pages WHERE shop_id=${shop}`;
      let slug = own?.slug || slugFor(shopName);
      for (let tries = 0; !own; tries += 1) {
        const made = await mainSql`INSERT INTO shop_pages (slug, shop_id, created_at) VALUES (${slug}, ${shop}, ${new Date().toISOString()}) ON CONFLICT DO NOTHING RETURNING slug`;
        if (made.length) break;
        if (tries > 4) return res.status(409).json({ error: 'Could not make a shop address. Try again.' });
        slug = `${slugFor(shopName)}-${randomBytes(2).toString('hex')}`;
      }
      page.slug = slug;
    }
    const value = JSON.stringify(page);
    await sql`INSERT INTO settings (key, value) VALUES ('shopPage', ${value}) ON CONFLICT (key) DO UPDATE SET value=${value}`;
    if (page.on !== before.on) await audit('shop.page', page.on ? 'Shop page switched on' : 'Shop page switched off');
    res.json({ ...page, buyOpen: buyEnabled() });
  }));
}

// === BOSS Buy ===
// Things people post for sale, searched together with what shops show.
// Kept in this file because Vercel's free plan allows 12 server files. A trial:
// nothing here runs unless BUY_ENABLED=1.
export const buyEnabled = () => process.env.BUY_ENABLED === '1';
export const LISTING_DAYS = 30;
export const CATEGORIES = ['phones', 'electronics', 'furniture', 'home', 'clothes', 'food', 'cars', 'school', 'services', 'other'];
const MAX_PHOTOS = 4;
// Many phones share one address on mobile data, so this is loose; the per-number limit is the tight one.
const PER_DAY = 20;
const PER_PHONE = 10;
const MAX_PHOTO = 4 * 1024 * 1024;

const hash = (value) => createHash('sha256').update(String(value)).digest('hex');
const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const since = (days) => new Date(Date.now() - days * 86400000).toISOString();
const dataUrl = (bytes) => `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`;
const html = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A price in whole shillings, or 0 if it is not one we accept. */
export function readPrice(value) {
  const price = Math.round(Number(value));
  return Number.isFinite(price) && price >= 100 && price <= 1e10 ? price : 0;
}

/** What a seller typed, checked. Returns { error, field } or { listing }. */
export function readListing(body = {}) {
  const listing = {
    name: clean(body.name, 80),
    price: readPrice(body.price),
    place: clean(body.place, 80),
    seller: clean(body.seller, 60),
    phone: accountPhone(body.phone),
    details: clean(body.details, 600),
    category: CATEGORIES.includes(body.category) ? body.category : 'other',
    condition: ['new', 'used'].includes(body.condition) ? body.condition : '',
    negotiable: body.negotiable === true,
  };
  if (listing.name.length < 3) return { field: 'name', error: 'Say what you are selling' };
  if (!listing.price) return { field: 'price', error: 'Enter the price in shillings' };
  if (!listing.place) return { field: 'place', error: 'Say where buyers can find it' };
  if (!listing.seller) return { field: 'seller', error: 'Enter your name' };
  if (!listing.phone) return { field: 'phone', error: 'Enter your WhatsApp number, like 0772 123456' };
  return { listing };
}

/** What WhatsApp and Facebook read to draw a link's picture and title. */
export function previewPage({ title, text, image, url }) {
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>${html(title)}</title>
<meta name="description" content="${html(text)}"><meta property="og:type" content="website"><meta property="og:site_name" content="BOSS Buy">
<meta property="og:title" content="${html(title)}"><meta property="og:description" content="${html(text)}">
<meta property="og:image" content="${html(image)}"><meta property="og:url" content="${html(url)}"><meta name="twitter:card" content="summary_large_image">
</head><body><h1>${html(title)}</h1><p>${html(text)}</p></body></html>`;
}

let ready;
const ensureTable = (mainSql) => (ready ||= (async () => {
  await mainSql`CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, price BIGINT NOT NULL, place TEXT NOT NULL,
    seller TEXT NOT NULL, phone TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
    photo BYTEA NOT NULL, status TEXT NOT NULL DEFAULT 'waiting',
    remove_hash TEXT NOT NULL, ip_hash TEXT NOT NULL, created_at TEXT NOT NULL
  )`;
  await mainSql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'other'`;
  await mainSql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS condition TEXT NOT NULL DEFAULT ''`;
  await mainSql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS negotiable BOOLEAN NOT NULL DEFAULT false`;
  await mainSql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS photos INTEGER NOT NULL DEFAULT 0`;
  // The admin has seen a WhatsApp message come from this item's own number.
  await mainSql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS phone_ok BOOLEAN NOT NULL DEFAULT false`;
  // listings.photo is the small one for the grid; these are the big ones.
  await mainSql`CREATE TABLE IF NOT EXISTS listing_photos (
    listing_id TEXT NOT NULL, n INTEGER NOT NULL, data BYTEA NOT NULL, PRIMARY KEY (listing_id, n)
  )`;
})().catch((e) => { ready = undefined; throw e; }));

/** Checks and keeps one item. `checked` is an item the admin posts for a seller: it goes straight up. */
async function saveListing(mainSql, renderPhoto, body, { ip, checked = false, allowed = async () => true }) {
  const no = (status, error, field) => ({ status, body: field ? { field, error } : { error } });
  const { listing, error, field } = readListing(body);
  const sent = (Array.isArray(body?.photos) ? body.photos : []).slice(0, MAX_PHOTOS).map(String);
  if (!sent.length) return no(400, 'Add a photo of what you are selling', 'photos');
  if (error) return no(400, error, field);
  const raw = sent.map((data) => Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
  if (raw.some((r) => r.length > MAX_PHOTO)) return no(400, 'That photo is too big. Try another one', 'photos');
  if (!await allowed(listing.phone)) return no(429, 'You have posted enough for now. Try again later');

  const small = await renderPhoto(raw[0], { edge: 480, quality: 76, square: true });
  const big = [];
  for (const r of raw) big.push(await renderPhoto(r, { edge: 1200, quality: 78 }));
  if (!small || big.some((b) => !b)) return no(400, 'That file is not a photo', 'photos');
  const id = randomBytes(8).toString('hex');
  const key = randomBytes(16).toString('hex');
  for (const [n, data] of big.entries()) await mainSql`INSERT INTO listing_photos (listing_id, n, data) VALUES (${id}, ${n}, ${data})`;
  await mainSql`INSERT INTO listings (id, name, price, place, seller, phone, details, category, condition, negotiable, photos, photo, remove_hash, ip_hash, status, phone_ok, created_at)
    VALUES (${id}, ${listing.name}, ${listing.price}, ${listing.place}, ${listing.seller}, ${listing.phone}, ${listing.details}, ${listing.category}, ${listing.condition}, ${listing.negotiable}, ${big.length}, ${small}, ${hash(key)}, ${ip}, ${checked ? 'approved' : 'waiting'}, ${checked}, ${new Date().toISOString()})`;
  return { status: 201, body: { id, key, phone: listing.phone } };
}

/** Buyers and sellers have no account, so these sit before the token check. */
export function registerBuyPublic(app, { mainSql, asHandler, clientIp, renderPhoto, shopItems }) {
  const route = (serve) => asHandler(async (req, res) => {
    if (!buyEnabled()) return res.status(404).json({ error: 'BOSS Buy is not open yet' });
    await ensureTable(mainSql);
    await serve(req, res);
  });
  const jpeg = (res, bytes) => {
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(Buffer.from(bytes));
  };

  app.get('/api/public/buy', route(async (_req, res) => {
    const rows = await mainSql`SELECT id, name, price, place, seller, phone, details, category, condition, negotiable, photos, phone_ok, created_at FROM listings
      WHERE status='approved' AND created_at > ${since(LISTING_DAYS)} ORDER BY created_at DESC LIMIT 200`;
    const people = rows.map((r) => ({
      kind: 'person', id: r.id, name: r.name, price: Number(r.price), from: false,
      photo: `/api/public/buy/${r.id}/photo`,
      photos: Array.from({ length: r.photos }, (_, n) => `/api/public/buy/${r.id}/photo/${n}`),
      place: r.place, seller: r.seller, phone: r.phone, call: true, details: r.details, shop: '',
      category: r.category, condition: r.condition, negotiable: r.negotiable, posted: r.created_at, checked: r.phone_ok,
    }));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: [...people, ...await shopItems()] });
  }));

  app.get('/api/public/buy/:id/photo', route(async (req, res) => {
    const [row] = await mainSql`SELECT photo FROM listings WHERE id=${String(req.params.id)} AND status='approved'`;
    if (!row) return res.status(404).json({ error: 'Not found' });
    jpeg(res, row.photo);
  }));

  app.get('/api/public/buy/:id/photo/:n', route(async (req, res) => {
    const n = Number(req.params.n);
    const [row] = Number.isInteger(n) && n >= 0 && n < MAX_PHOTOS
      ? await mainSql`SELECT p.data FROM listing_photos p JOIN listings l ON l.id=p.listing_id WHERE l.id=${String(req.params.id)} AND l.status='approved' AND p.n=${n}` : [];
    if (!row) return res.status(404).json({ error: 'Not found' });
    jpeg(res, row.data);
  }));

  app.post('/api/public/buy', route(async (req, res) => {
    const ip = hash(clientIp(req)).slice(0, 24);
    const made = await saveListing(mainSql, renderPhoto, req.body, { ip, allowed: async (phone) => {
      const [today] = await mainSql`SELECT COUNT(*)::int AS n FROM listings WHERE ip_hash=${ip} AND created_at > ${since(1)}`;
      const [mine] = await mainSql`SELECT COUNT(*)::int AS n FROM listings WHERE phone=${phone} AND status IN ('waiting','approved') AND created_at > ${since(LISTING_DAYS)}`;
      return today.n < PER_DAY && mine.n < PER_PHONE;
    } });
    res.status(made.status).json(made.body);
  }));

  const owns = async (id, key) => {
    const [row] = await mainSql`SELECT remove_hash, name, status, price, created_at FROM listings WHERE id=${String(id)}`;
    return row && timingSafeEqual(Buffer.from(hash(key || '')), Buffer.from(row.remove_hash)) ? row : null;
  };

  // The seller's own phone asks how its items are doing.
  app.post('/api/public/buy/mine', route(async (req, res) => {
    const asked = (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, 20);
    const statuses = {};
    const prices = {};
    const names = {};
    for (const { id, key } of asked) {
      const row = await owns(id, key);
      if (!row) continue;
      statuses[String(id)] = row.status === 'approved' && row.created_at < since(LISTING_DAYS) ? 'ended' : row.status;
      prices[String(id)] = Number(row.price);
      names[String(id)] = row.name;
    }
    res.json({ statuses, prices, names });
  }));

  // Only the price: new words or photos would need checking again.
  app.post('/api/public/buy/:id/price', route(async (req, res) => {
    const id = String(req.params.id);
    const price = readPrice(req.body?.price);
    if (!price) return res.status(400).json({ field: 'price', error: 'Enter the price in shillings' });
    if (!await owns(id, req.body?.key)) return res.status(404).json({ error: 'That link does not match an item' });
    const done = await mainSql`UPDATE listings SET price=${price} WHERE id=${id} AND status IN ('waiting','approved') RETURNING id`;
    if (!done.length) return res.status(409).json({ error: 'This item is no longer up' });
    res.json({ price });
  }));

  app.post('/api/public/buy/:id/remove', route(async (req, res) => {
    const id = String(req.params.id);
    if (!await owns(id, req.body?.key)) return res.status(404).json({ error: 'That link does not match an item' });
    await mainSql`UPDATE listings SET status='removed' WHERE id=${id}`;
    res.json({ removed: true });
  }));

  // Only link-preview robots are sent here (vercel.json); people get the app.
  app.get('/buy/item/:id', route(async (req, res) => {
    const base = `https://${req.get('host')}`;
    const id = String(req.params.id);
    const [mine] = await mainSql`SELECT name, price, place, photos FROM listings WHERE id=${id} AND status='approved' AND created_at > ${since(LISTING_DAYS)}`;
    const item = mine ? { ...mine, photo: `/api/public/buy/${id}/photo${mine.photos ? '/0' : ''}` } : id.includes(':') ? (await shopItems()).find((i) => i.id === id) : null;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(previewPage(item ? {
      title: Number(item.price) > 0 ? `${item.name}, USh ${Number(item.price).toLocaleString('en-US')}` : item.name,
      text: `${item.place ? `${item.place}. ` : ''}See it on BOSS Buy and talk to the seller on WhatsApp.`,
      image: `${base}${item.photo || '/market/share.jpg'}`, url: `${base}/buy/item/${encodeURIComponent(id)}`,
    } : { title: 'BOSS Buy', text: 'Buy and sell with shops and people in Uganda.', image: `${base}/market/share.jpg`, url: `${base}/buy` }));
  }));
}

/** Nothing a person posts is shown until the BOSS admin approves it here. */
export function registerBuyAdmin(app, { mainSql, asHandler, requireSuperAdmin, renderPhoto }) {
  // For sellers who send us a photo on WhatsApp instead of filling the form.
  app.post('/api/admin/listings', requireSuperAdmin, asHandler(async (req, res) => {
    if (!buyEnabled()) return res.status(404).json({ error: 'BOSS Buy is not open yet' });
    if (req.body?.phoneOk !== true) return res.status(400).json({ field: 'phoneOk', error: 'Talk to the seller on this number first' });
    await ensureTable(mainSql);
    const made = await saveListing(mainSql, renderPhoto, req.body, { ip: 'admin', checked: true });
    res.status(made.status).json(made.body);
  }));

  app.get('/api/admin/listings', requireSuperAdmin, asHandler(async (_req, res) => {
    if (!buyEnabled()) return res.json({ open: false, listings: [] });
    await ensureTable(mainSql);
    const rows = await mainSql`SELECT id, name, price, place, seller, phone, details, category, condition, negotiable, photos, photo, phone_ok, status, created_at FROM listings
      WHERE status IN ('waiting','approved') AND created_at > ${since(LISTING_DAYS)}
      ORDER BY (status='waiting') DESC, created_at DESC LIMIT 50`;
    res.json({ open: true, listings: rows.map(({ photo, ...r }) => ({ ...r, price: Number(r.price), photo: dataUrl(photo) })) });
  }));

  // Every photo has to be seen before a yes, not just the first.
  app.get('/api/admin/listings/:id/photos', requireSuperAdmin, asHandler(async (req, res) => {
    if (!buyEnabled()) return res.json({ photos: [] });
    await ensureTable(mainSql);
    const rows = await mainSql`SELECT data FROM listing_photos WHERE listing_id=${String(req.params.id)} ORDER BY n`;
    res.json({ photos: rows.map((r) => dataUrl(r.data)) });
  }));

  app.post('/api/admin/listings/:id', requireSuperAdmin, asHandler(async (req, res) => {
    const status = req.body?.status;
    if (!buyEnabled() || !['approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Choose approve or reject' });
    await ensureTable(mainSql);
    const id = String(req.params.id);
    // Buyers are told the number was checked, so nothing goes up without it.
    if (status === 'approved' && req.body?.phoneOk !== true) return res.status(400).json({ error: 'Check the seller’s WhatsApp number first' });
    const done = status === 'approved'
      ? await mainSql`UPDATE listings SET status='approved', phone_ok=true WHERE id=${id} AND status IN ('waiting','approved') RETURNING id`
      : await mainSql`UPDATE listings SET status='rejected' WHERE id=${id} AND status IN ('waiting','approved') RETURNING id`;
    if (!done.length) return res.status(404).json({ error: 'That item is gone' });
    res.json({ status });
  }));
}
