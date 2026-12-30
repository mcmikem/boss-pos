// BOSS Buy: things people post for sale, and the one page that searches them
// together with what shops show. A trial: nothing here runs unless BUY_ENABLED=1.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { accountPhone } from './shops.js';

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
