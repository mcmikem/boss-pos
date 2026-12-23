// Many shops on one deployment. Every shop gets a database of its own inside
// the same Postgres project, so no query can reach another shop's rows. The
// main database keeps only the list of accounts and the payments.
//
// All of it is off unless SIGNUP_ENABLED=1: a single-shop install never takes
// a path through here.
import { AsyncLocalStorage } from 'node:async_hooks';

export const signupEnabled = () => process.env.SIGNUP_ENABLED === '1';

const context = new AsyncLocalStorage();
export const currentShop = () => context.getStore() || '';
export const runInShop = (shopId, fn) => context.run(shopId, fn);

export const SHOP_ID = /^[a-f0-9]{16}$/;
export const TRIAL_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

// Same prices as landing/index.html and BILLING_PLAN_PRESETS in src/App.tsx.
export const PRICE = { month: 20000, year: 185000, foundingMonth: 12000 };
export const FOUNDING_SHOPS = 25;

export const BUSINESS_TRADES = {
  restaurant: ['kitchen', 'sell'],
  eatery: ['kitchen', 'sell'],
  chapati: ['kitchen'],
  shop: ['sell'],
  wholesale: ['sell'],
  stationery: ['sell', 'orders'],
  tailor: ['orders', 'sell'],
  salon: ['services', 'sell'],
  repair: ['services', 'sell'],
};

// What a new shop can sell in its first minute. Made-to-order things and jobs,
// so no stock to count; the prices are a starting point the owner changes.
const item = (name, category, price) => ({ name, category, price });
const FOOD = [item('Chapati', 'Eatery', 500), item('Rolex', 'Eatery', 2000), item('Samosa', 'Eatery', 500), item('Mandazi', 'Eatery', 500), item('African tea', 'Drinks', 1000)];
export const STARTER_ITEMS = {
  eatery: FOOD,
  restaurant: FOOD,
  chapati: FOOD,
  stationery: [item('Photocopy', 'Services', 100), item('Printing black and white', 'Services', 200), item('Printing colour', 'Services', 1000), item('Lamination', 'Services', 2000)],
  tailor: [item('Hemming', 'Services', 5000), item('Zip replacement', 'Services', 5000)],
  salon: [item('Haircut', 'Services', 5000), item('Shave', 'Services', 3000)],
};

// The job screens a business works from (Design, Tailoring, Bookings, Repairs).
export const BUSINESS_AREAS = { stationery: 'showDesign', tailor: 'showTailoring', salon: 'showBookings', repair: 'showRepairs' };

export const shopDatabaseName = (shopId) => `shop_${shopId}`;

export function shopDatabaseUrl(mainUrl, shopId) {
  if (!SHOP_ID.test(shopId)) throw new Error('Bad shop id');
  const url = new URL(mainUrl);
  url.pathname = `/${shopDatabaseName(shopId)}`;
  return url.toString();
}

/** A `sql` that follows the request: the shop's database when there is one. */
export function shopAwareSql(mainSql, connect) {
  const clients = new Map();
  const current = () => {
    const shop = currentShop();
    if (!shop) return mainSql;
    if (!clients.has(shop)) clients.set(shop, connect(shop));
    return clients.get(shop);
  };
  return new Proxy(function sql() {}, {
    apply: (_target, _self, args) => current()(...args),
    get: (_target, prop) => {
      const client = current();
      const value = client[prop];
      return typeof value === 'function' ? value.bind(client) : value;
    },
  });
}

/** 07XXXXXXXX, +2567XXXXXXXX and 2567XXXXXXXX are one account. */
export function accountPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  const local = digits.startsWith('256') ? digits.slice(3) : digits.replace(/^0/, '');
  return /^[2-9]\d{8}$/.test(local) ? `256${local}` : '';
}

const time = (value) => {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : 0;
};

export const accessUntil = (account) => Math.max(time(account?.trial_ends_at), time(account?.paid_until));

/** Days of service one payment buys. Anything under a month buys nothing. */
export function daysBought(amount, founding) {
  const money = Math.round(Number(amount) || 0);
  if (money >= PRICE.year) return Math.floor(money / PRICE.year) * 365;
  return Math.floor(money / (founding ? PRICE.foundingMonth : PRICE.month)) * 30;
}

export function extendedUntil(account, amount, now = Date.now()) {
  const days = daysBought(amount, !!account.founding);
  if (days <= 0) return null;
  return new Date(Math.max(now, accessUntil(account)) + days * DAY).toISOString();
}

// What a shop whose time has run out may still do: sign in, pay, and take a
// copy of its own records.
const OPEN_WHEN_LAPSED = /^\/api\/(version|auth\/|staff\/(unlock|verify)|billing\/|account\/|export|client-errors)/;
export const allowedWhenLapsed = (path) => OPEN_WHEN_LAPSED.test(path);
