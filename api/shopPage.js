// The public shop page: what a buyer may see, and the owner's on/off switch.
// The address uses a name, never the shop id: the id also opens the lock screen.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { accountPhone } from './shops.js';

export const MAX_SHOWN = 200;
const SLUG = /^[a-z0-9-]{3,60}$/;

export function slugFor(name) {
  const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return base.length >= 3 ? base : 'shop';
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
        for (const row of products) {
          if (!shown.has(String(row.id))) continue;
          const item = publicProduct(row, slug);
          items.push({ kind: 'shop', id: `${slug}:${row.id}`, name: item.name, price: item.price, from: item.from, photo: item.photo, place: page.place, seller: shop, phone: page.phone, call: page.call, details: '', shop: `/s/${slug}` });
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
    const page = readPage(JSON.stringify({ ...before, on: body.on ?? before.on, buy: body.buy ?? before.buy, phone: body.phone ?? before.phone, place: body.place ?? before.place, call: body.call ?? before.call, items: body.items ?? before.items }));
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
// Many phones share one address on mobile data, so this is loose; the per-number limit is the tight one.
const PER_DAY = 20;
const PER_PHONE = 10;
const MAX_PHOTO = 4 * 1024 * 1024;

const hash = (value) => createHash('sha256').update(String(value)).digest('hex');
const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const since = (days) => new Date(Date.now() - days * 86400000).toISOString();

/** What a seller typed, checked. Returns { error } or { listing }. */
export function readListing(body = {}) {
  const listing = {
    name: clean(body.name, 80),
    price: Math.round(Number(body.price)),
    place: clean(body.place, 80),
    seller: clean(body.seller, 60),
    phone: accountPhone(body.phone),
    details: clean(body.details, 400),
  };
  if (listing.name.length < 3) return { error: 'Say what you are selling' };
  if (!Number.isFinite(listing.price) || listing.price < 100 || listing.price > 1e10) return { error: 'Enter the price in shillings' };
  if (!listing.place) return { error: 'Say where buyers can find it' };
  if (!listing.seller) return { error: 'Enter your name' };
  if (!listing.phone) return { error: 'Enter your WhatsApp number, like 0772 123456' };
  return { listing };
}

let ready;
const ensureTable = (mainSql) => (ready ||= mainSql`CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, price BIGINT NOT NULL, place TEXT NOT NULL,
  seller TEXT NOT NULL, phone TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
  photo BYTEA NOT NULL, status TEXT NOT NULL DEFAULT 'waiting',
  remove_hash TEXT NOT NULL, ip_hash TEXT NOT NULL, created_at TEXT NOT NULL
)`.catch((e) => { ready = undefined; throw e; }));

/** Buyers and sellers have no account, so these sit before the token check. */
export function registerBuyPublic(app, { mainSql, asHandler, clientIp, renderThumbnail, shopItems }) {
  const route = (serve) => asHandler(async (req, res) => {
    if (!buyEnabled()) return res.status(404).json({ error: 'BOSS Buy is not open yet' });
    await ensureTable(mainSql);
    await serve(req, res);
  });

  app.get('/api/public/buy', route(async (_req, res) => {
    const rows = await mainSql`SELECT id, name, price, place, seller, phone, details FROM listings
      WHERE status='approved' AND created_at > ${since(LISTING_DAYS)} ORDER BY created_at DESC LIMIT 200`;
    const people = rows.map((r) => ({
      kind: 'person', id: r.id, name: r.name, price: Number(r.price), from: false,
      photo: `/api/public/buy/${r.id}/photo`, place: r.place, seller: r.seller,
      phone: r.phone, call: true, details: r.details, shop: '',
    }));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: [...people, ...await shopItems()] });
  }));

  app.get('/api/public/buy/:id/photo', route(async (req, res) => {
    const [row] = await mainSql`SELECT photo FROM listings WHERE id=${String(req.params.id)} AND status='approved'`;
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(Buffer.from(row.photo));
  }));

  app.post('/api/public/buy', route(async (req, res) => {
    const { listing, error } = readListing(req.body);
    if (error) return res.status(400).json({ error });
    const data = String(req.body?.photo || '');
    const raw = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    if (!raw.length) return res.status(400).json({ error: 'Add a photo of what you are selling' });
    if (raw.length > MAX_PHOTO) return res.status(400).json({ error: 'That photo is too big. Try another one' });

    const ip = hash(clientIp(req)).slice(0, 24);
    const [today] = await mainSql`SELECT COUNT(*)::int AS n FROM listings WHERE ip_hash=${ip} AND created_at > ${since(1)}`;
    const [mine] = await mainSql`SELECT COUNT(*)::int AS n FROM listings WHERE phone=${listing.phone} AND status <> 'removed' AND created_at > ${since(LISTING_DAYS)}`;
    if (today.n >= PER_DAY || mine.n >= PER_PHONE) return res.status(429).json({ error: 'You have posted enough for now. Try again later' });

    const photo = await renderThumbnail(raw);
    if (!photo) return res.status(400).json({ error: 'That file is not a photo' });
    const id = randomBytes(8).toString('hex');
    const key = randomBytes(16).toString('hex');
    await mainSql`INSERT INTO listings (id, name, price, place, seller, phone, details, photo, remove_hash, ip_hash, created_at)
      VALUES (${id}, ${listing.name}, ${listing.price}, ${listing.place}, ${listing.seller}, ${listing.phone}, ${listing.details}, ${photo}, ${hash(key)}, ${ip}, ${new Date().toISOString()})`;
    res.status(201).json({ id, key });
  }));

  // The seller's own "it is sold" link.
  app.post('/api/public/buy/:id/remove', route(async (req, res) => {
    const [row] = await mainSql`SELECT remove_hash FROM listings WHERE id=${String(req.params.id)}`;
    const given = Buffer.from(hash(req.body?.key || ''));
    if (!row || !timingSafeEqual(given, Buffer.from(row.remove_hash))) return res.status(404).json({ error: 'That link does not match an item' });
    await mainSql`UPDATE listings SET status='removed' WHERE id=${String(req.params.id)}`;
    res.json({ removed: true });
  }));
}

/** Nothing a person posts is shown until the BOSS admin approves it here. */
export function registerBuyAdmin(app, { mainSql, asHandler, requireSuperAdmin }) {
  app.get('/api/admin/listings', requireSuperAdmin, asHandler(async (_req, res) => {
    if (!buyEnabled()) return res.json({ open: false, listings: [] });
    await ensureTable(mainSql);
    const rows = await mainSql`SELECT id, name, price, place, seller, phone, details, photo, status, created_at FROM listings
      WHERE status IN ('waiting','approved') AND created_at > ${since(LISTING_DAYS)}
      ORDER BY (status='waiting') DESC, created_at DESC LIMIT 100`;
    res.json({
      open: true,
      listings: rows.map(({ photo, ...r }) => ({ ...r, price: Number(r.price), photo: `data:image/jpeg;base64,${Buffer.from(photo).toString('base64')}` })),
    });
  }));

  app.post('/api/admin/listings/:id', requireSuperAdmin, asHandler(async (req, res) => {
    const status = req.body?.status;
    if (!buyEnabled() || !['approved', 'removed'].includes(status)) return res.status(400).json({ error: 'Choose approve or remove' });
    await ensureTable(mainSql);
    const done = await mainSql`UPDATE listings SET status=${status} WHERE id=${String(req.params.id)} AND status <> 'removed' RETURNING id`;
    if (!done.length) return res.status(404).json({ error: 'That item is gone' });
    res.json({ status });
  }));
}
